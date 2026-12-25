import type { ConnectionState, Transport, TransportEvents } from "@/types/sensor";

export interface SerialOptions {
  baudRate: number;
}

const MAX_LINE_BUFFER_CHARS = 8192;

export function isWebSerialSupported(): boolean {
  return typeof navigator !== "undefined" && "serial" in navigator;
}

/**
 * Single-owner ESP32 -> USB -> browser transport.
 * Enforces one active reader per port, handles chunked reads, partial packets,
 * CR/LF, physical USB disconnect events, and deterministic reader/port cleanup.
 */
export class SerialTransport implements Transport {
  readonly type = "serial" as const;

  private port: SerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private readLoopPromise: Promise<void> | null = null;
  private connectPromise: Promise<void> | null = null;
  private disconnectHandler: ((event: Event) => void) | null = null;
  private buffer = "";
  private connected = false;
  private closing = false;
  private name: string | null = null;
  private bytesReceived = 0;
  private autoWakeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private events: TransportEvents,
    private options: SerialOptions,
  ) {}

  setOptions(options: SerialOptions) {
    this.options = options;
  }

  isConnected() {
    return this.connected;
  }

  deviceName() {
    return this.name;
  }

  private setState(state: ConnectionState, detail?: string) {
    this.events.onConnectionChange(state, detail);
  }

  async connect(): Promise<void> {
    if (this.connected) return;
    if (this.connectPromise) return this.connectPromise;

    this.connectPromise = this.performConnect().finally(() => {
      this.connectPromise = null;
    });
    return this.connectPromise;
  }

  private async performConnect(): Promise<void> {
    if (!isWebSerialSupported()) {
      this.setState("ERROR", "unsupported");
      this.events.onError(
        "Web Serial is not supported by this browser. Please use a supported Chromium-based browser such as Google Chrome or Microsoft Edge on desktop.",
        "SERIAL_CONNECTION_ERROR",
      );
      return;
    }

    // Ensure any prior port/reader is fully released before opening a new one
    if (this.port) {
      await this.disconnect();
    }

    this.setState("CONNECTING");
    let selectedPort: SerialPort;
    try {
      selectedPort = await navigator.serial.requestPort();
      await selectedPort.open({ baudRate: this.options.baudRate });
      // Release DTR/RTS so ESP32 DevKits (CP2102/CH340) are not held in reset on Windows
      try {
        await selectedPort.setSignals?.({ dataTerminalReady: false, requestToSend: false });
      } catch {
        /* driver may not support manual flow-control signals */
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.port = null;
      this.setState("ERROR", message);
      if (/No port selected/i.test(message)) {
        this.events.onError(
          "No serial port was selected. Click Connect ESP32 and pick the ESP32 COM port.",
          "SERIAL_CONNECTION_ERROR",
        );
      } else if (/denied|permission/i.test(message)) {
        this.events.onError(
          "Serial permission denied. Allow access to the ESP32 port and try again.",
          "SERIAL_CONNECTION_ERROR",
        );
      } else if (/open|busy|access/i.test(message)) {
        this.events.onError(
          `Could not open the serial port: ${message}. Close the Arduino Serial Monitor or any other program using the port.`,
          "SERIAL_CONNECTION_ERROR",
        );
      } else {
        this.events.onError(`Serial connection failed: ${message}`, "SERIAL_CONNECTION_ERROR");
      }
      return;
    }

    this.port = selectedPort;
    this.connected = true;
    this.closing = false;
    this.buffer = "";
    this.bytesReceived = 0;
    const info = this.port?.getInfo?.();
    this.name = info?.usbVendorId
      ? `USB device ${info.usbVendorId.toString(16)}:${(info.usbProductId ?? 0).toString(16)}`
      : "Serial device";

    this.attachDisconnectListener(selectedPort);
    this.setState("CONNECTED", this.name);
    this.readLoopPromise = this.readLoop();

    // Auto-wake native USB-CDC boards (ESP32-S3/C3) that suppress Serial TX while DTR=false
    if (this.autoWakeTimer) clearTimeout(this.autoWakeTimer);
    this.autoWakeTimer = setTimeout(() => {
      this.autoWakeTimer = null;
      if (this.connected && !this.closing && this.bytesReceived === 0) {
        void this.wake();
      }
    }, 2500);
  }

  /**
   * Toggle DTR/RTS to wake USB-CDC or CH340/CP2102 serial ports that remain silent
   * after initial open() (without holding the ESP32 EN pin in reset).
   */
  async wake(): Promise<void> {
    if (!this.port || !this.connected || this.closing) return;
    try {
      await this.port.setSignals?.({ dataTerminalReady: true, requestToSend: true });
    } catch {
      /* driver may not support manual flow-control signals */
    }
  }

  private attachDisconnectListener(targetPort: SerialPort) {
    this.detachDisconnectListener();
    if (typeof navigator === "undefined" || !("serial" in navigator)) return;
    this.disconnectHandler = (event: Event) => {
      const eventPort = (event as { target?: unknown }).target;
      if (eventPort && eventPort !== targetPort) return;
      if (!this.closing) {
        this.events.onError("ESP32 USB cable disconnected.", "SERIAL_DISCONNECTED");
        void this.disconnectInternal("ESP32 USB disconnected", "DISCONNECTED");
      }
    };
    navigator.serial.addEventListener("disconnect", this.disconnectHandler);
  }

  private detachDisconnectListener() {
    if (this.disconnectHandler && typeof navigator !== "undefined" && "serial" in navigator) {
      navigator.serial.removeEventListener("disconnect", this.disconnectHandler);
    }
    this.disconnectHandler = null;
  }

  private emitLineSafely(line: string) {
    // Strip stray NUL / control / UTF-8 replacement bytes produced when opening UART mid-frame
    const trimmed = line.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFD]+/g, "").trim();
    if (trimmed === "") return;
    try {
      this.events.onData(trimmed);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.events.onError(`Packet handler error: ${message}`, "DATA_PROCESSING_ERROR");
    }
  }

  private async readLoop() {
    const decoder = new TextDecoder();
    let consecutiveRecoveries = 0;
    try {
      while (this.port?.readable && !this.closing) {
        if (this.port.readable.locked) break;
        const reader = this.port.readable.getReader();
        this.reader = reader;
        let retryFreshReader = false;
        try {
          while (!this.closing) {
            const { value, done } = await reader.read();
            if (done) break;
            if (!value) continue;
            consecutiveRecoveries = 0;
            this.bytesReceived += value.byteLength;
            this.events.onBytes?.(value.byteLength);
            this.buffer += decoder.decode(value, { stream: true });
            // Split on CRLF, LF, or bare CR so no firmware line ending ever stalls in buffer
            const lines = this.buffer.split(/\r\n|\n|\r/);
            this.buffer = lines.pop() ?? "";
            if (this.buffer.length > MAX_LINE_BUFFER_CHARS) {
              this.buffer = "";
              this.events.onError(
                "Serial line exceeded 8 KB without newline; buffer reset.",
                "SERIAL_PARSE_ERROR",
              );
            }
            for (const line of lines) {
              this.emitLineSafely(line);
            }
          }
        } catch (error) {
          if (!this.closing) {
            const errName = error instanceof Error ? error.name : "";
            const message = error instanceof Error ? error.message : String(error);
            const isRecoverableUartError =
              ["BufferOverrunError", "FramingError", "ParityError", "BreakError"].includes(errName) ||
              /overrun|framing|parity|break/i.test(message);

            if (isRecoverableUartError && this.port?.readable && consecutiveRecoveries < 10) {
              consecutiveRecoveries += 1;
              this.events.onError(
                `Recovered from UART glitch (${errName || message})`,
                "SERIAL_PARSE_ERROR",
              );
              this.buffer = "";
              retryFreshReader = true;
            } else {
              this.events.onError(`Serial read error: ${message}`, "SERIAL_DISCONNECTED");
              this.setState("ERROR", message);
            }
          }
          if (!retryFreshReader) break;
        } finally {
          try {
            reader.releaseLock();
          } catch {
            /* already released */
          }
          if (this.reader === reader) {
            this.reader = null;
          }
        }
        if (retryFreshReader && !this.closing) {
          await new Promise((r) => setTimeout(r, 80));
          continue;
        }
        break;
      }

      const trailing = decoder.decode();
      if (trailing && !this.closing) {
        this.emitLineSafely(this.buffer + trailing);
      }
    } finally {
      this.buffer = "";
      if (!this.closing) {
        await this.teardown("ESP32 disconnected");
      }
    }
  }

  private async teardown(reason: string, finalState: ConnectionState = "DISCONNECTED") {
    this.connected = false;
    if (this.autoWakeTimer) {
      clearTimeout(this.autoWakeTimer);
      this.autoWakeTimer = null;
    }
    this.detachDisconnectListener();
    const portToClose = this.port;
    this.port = null;
    this.name = null;
    try {
      await portToClose?.close();
    } catch {
      /* port may already be closed or unplugged */
    }
    this.setState(finalState, reason);
  }

  private async disconnectInternal(reason: string, finalState: ConnectionState): Promise<void> {
    if (this.closing) return;
    this.closing = true;
    try {
      await this.reader?.cancel();
    } catch {
      /* ignore cancel errors on already-closed stream */
    }
    if (this.readLoopPromise) {
      try {
        await this.readLoopPromise;
      } catch {
        /* ignore */
      }
      this.readLoopPromise = null;
    }
    await this.teardown(reason, finalState);
  }

  async disconnect(): Promise<void> {
    await this.disconnectInternal("Disconnected by user", "DISCONNECTED");
  }
}
