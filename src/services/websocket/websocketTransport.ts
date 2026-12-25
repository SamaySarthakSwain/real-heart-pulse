import type { ConnectionState, Transport, TransportEvents } from "@/types/sensor";

const MAX_WS_BUFFER_CHARS = 8192;
const WS_CONNECT_TIMEOUT_MS = 10_000;

/**
 * Wi-Fi path: ESP32 -> Wi-Fi -> WebSocket -> browser.
 * Enforces bounded line framing, connect timeout, and stale-socket isolation.
 */
export class WebSocketTransport implements Transport {
  readonly type = "websocket" as const;

  private socket: WebSocket | null = null;
  private socketSeq = 0;
  private buffer = "";
  private connected = false;
  private closing = false;

  constructor(
    private events: TransportEvents,
    private url: string,
  ) {}

  isConnected() {
    return this.connected;
  }

  deviceName() {
    return this.connected ? this.url : null;
  }

  private setState(state: ConnectionState, detail?: string) {
    this.events.onConnectionChange(state, detail);
  }

  async connect(): Promise<void> {
    if (this.connected) return;
    if (!this.url) {
      this.events.onError(
        "No WebSocket URL configured for the ESP32 (Settings > Communication).",
        "SERIAL_CONNECTION_ERROR",
      );
      this.setState("ERROR", "missing url");
      return;
    }

    this.closing = false;
    this.buffer = "";
    const mySeq = ++this.socketSeq;
    this.setState("CONNECTING");

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      const timeoutId =
        typeof window !== "undefined"
          ? window.setTimeout(() => {
              if (mySeq !== this.socketSeq || this.connected) return;
              this.events.onError(
                `WebSocket connection timed out after ${WS_CONNECT_TIMEOUT_MS / 1000}s.`,
                "MONITORING_TIMEOUT",
              );
              this.setState("ERROR", "timeout");
              try {
                ws.close();
              } catch {
                /* ignore */
              }
              finish();
            }, WS_CONNECT_TIMEOUT_MS)
          : null;

      let ws: WebSocket;
      try {
        ws = new WebSocket(this.url);
        this.socket = ws;
      } catch (error) {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        this.events.onError(`WebSocket connection failed: ${String(error)}`, "SERIAL_CONNECTION_ERROR");
        this.setState("ERROR");
        finish();
        return;
      }

      ws.onopen = () => {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        if (mySeq !== this.socketSeq || this.closing) {
          ws.close();
          finish();
          return;
        }
        this.connected = true;
        this.setState("CONNECTED", this.url);
        finish();
      };

      ws.onmessage = (event) => {
        if (mySeq !== this.socketSeq || this.closing) return;
        const payload = typeof event.data === "string" ? event.data : "";
        if (payload === "") return;

        // WebSockets are message-framed (ESP32 webSocket.broadcastTXT emits 1 packet/frame without '\n').
        // If there's no newline and no partial buffered fragment, process the frame directly.
        if (!payload.includes("\n") && this.buffer === "") {
          if (payload.length > MAX_WS_BUFFER_CHARS) {
            this.events.onError(
              "WebSocket frame exceeded 8 KB limit; dropped.",
              "SERIAL_PARSE_ERROR",
            );
            return;
          }
          const trimmed = payload.trim();
          if (trimmed !== "") {
            try {
              this.events.onData(trimmed);
            } catch (error) {
              const msg = error instanceof Error ? error.message : String(error);
              this.events.onError(`Packet handler error: ${msg}`, "DATA_PROCESSING_ERROR");
            }
          }
          return;
        }

        this.buffer += payload;
        const lines = this.buffer.split(/\r?\n/);
        this.buffer = lines.pop() ?? "";
        if (this.buffer.length > MAX_WS_BUFFER_CHARS) {
          this.buffer = "";
          this.events.onError(
            "WebSocket line exceeded 8 KB without newline; buffer reset.",
            "SERIAL_PARSE_ERROR",
          );
        }
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed === "") continue;
          try {
            this.events.onData(trimmed);
          } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            this.events.onError(`Packet handler error: ${msg}`, "DATA_PROCESSING_ERROR");
          }
        }
      };

      ws.onerror = () => {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        if (mySeq !== this.socketSeq || this.closing) return;
        this.events.onError("WebSocket error while talking to the ESP32.", "SERIAL_CONNECTION_ERROR");
        this.setState("ERROR");
        finish();
      };

      ws.onclose = () => {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        if (mySeq !== this.socketSeq) {
          finish();
          return;
        }
        this.connected = false;
        this.socket = null;
        this.buffer = "";
        this.setState("DISCONNECTED", this.closing ? "Disconnected by user" : "WebSocket closed");
        finish();
      };
    });
  }

  async disconnect(): Promise<void> {
    this.closing = true;
    this.socketSeq += 1;
    const ws = this.socket;
    this.socket = null;
    this.connected = false;
    this.buffer = "";
    try {
      ws?.close();
    } catch {
      /* ignore */
    }
    this.setState("DISCONNECTED", "Disconnected by user");
  }
}
