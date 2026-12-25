import { useShallow } from "zustand/react/shallow";
import { useSensorStore } from "@/store/sensorStore";
import { StatusPill, type PillTone } from "@/components/dashboard/StatusPill";
import { Button } from "@/components/ui/button";
import { isWebSerialSupported } from "@/services/serial/serialTransport";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function useAge(time: number | null, active: boolean) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, [active]);
  return time === null ? null : Date.now() - time;
}

/* Animated signal strength bars */
function SignalBars({ active }: { active: boolean }) {
  return (
    <div className="flex items-end gap-[3px] h-5" aria-hidden>
      {[3, 5, 7, 9].map((h, i) => (
        <span
          key={i}
          style={{ height: `${h * 2}px`, transitionDelay: `${i * 60}ms` }}
          className={cn(
            "w-1.5 rounded-sm transition-all duration-500",
            active ? "bg-status-ok" : i === 0 ? "bg-muted-foreground/40" : "bg-muted-foreground/15",
          )}
        />
      ))}
    </div>
  );
}

export function ConnectionBar() {
  const state = useSensorStore(
    useShallow((s) => ({
      connectionState: s.connectionState,
      dataState: s.dataState,
      lastPacketTime: s.lastPacketTime,
      connectedAt: s.connectedAt,
      bytesReceived: s.bytesReceived,
      packetsReceived: s.packetsReceived,
      packetsProcessed: s.packetsProcessed,
      paused: s.paused,
      setPaused: s.setPaused,
      wakeSerial: s.wakeSerial,
      lastRawLine: s.rawLog[0]?.raw ?? null,
      settings: s.settings,
      setSettings: s.setSettings,
      connect: s.connect,
      disconnect: s.disconnect,
      lastError: s.lastError,
      connectionDetail: s.connectionDetail,
      deviceName: s.deviceName,
      transportType: s.transportType,
    })),
  );
  const age = useAge(state.lastPacketTime, state.connectionState === "CONNECTED");
  const connectedMs = useAge(state.connectedAt, state.connectionState === "CONNECTED" && state.packetsReceived === 0);
  const [supported, setSupported] = useState(true);

  useEffect(() => setSupported(isWebSerialSupported()), []);

  const connected = state.connectionState === "CONNECTED";
  const receiving = connected && state.dataState === "RECEIVING" && (age ?? 9999) < 2000;

  const linkTone: PillTone =
    state.connectionState === "CONNECTED"
      ? "ok"
      : state.connectionState === "ERROR"
        ? "error"
        : "idle";

  const dataTone: PillTone = receiving ? "ok" : connected ? "warn" : "idle";

  return (
    <section
      aria-label="Connection status"
      className={cn(
        "rounded-2xl border p-5 transition-all duration-300",
        "bg-card hover:shadow-lg",
        connected && receiving && "border-status-ok/30 shadow-status-ok/10",
        !connected && "border-border",
      )}
      style={{
        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 4px 18px rgba(0, 0, 0, 0.04)",
      }}
    >
      {/* Top row: status + connect button */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Left: signal bars + status pills + connection metadata */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {/* Signal indicator */}
          <div className="flex items-center gap-3">
            <SignalBars active={receiving} />
            <div>
              <p className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase mb-1">
                ESP32 Link
              </p>
              <StatusPill tone={linkTone}>{state.connectionState}</StatusPill>
            </div>
          </div>

          {/* Data stream */}
          <div>
            <p className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase mb-1">
              Sensor Data
            </p>
            <StatusPill tone={dataTone}>
              {state.connectionState !== "CONNECTED"
                ? "NOT RECEIVING"
                : receiving
                  ? "RECEIVING DATA"
                  : "NO DATA"}
            </StatusPill>
          </div>

          {/* Compact stats grid */}
          <dl className="grid grid-cols-2 gap-x-5 gap-y-1.5 sm:grid-cols-4 font-mono text-xs">
            {[
              [
                "Transport",
                state.settings.transportType === "serial" ? "USB Serial" : "Wi-Fi WS",
              ],
              ["Baud", state.settings.baudRate.toLocaleString()],
              ["Packets", state.packetsReceived.toLocaleString()],
              ["Last pkt", age === null ? "never" : `${age} ms ago`],
            ].map(([dt, dd]) => (
              <div key={String(dt)}>
                <dt className="text-muted-foreground text-[10px] tracking-wide uppercase">{dt}</dt>
                <dd className="text-foreground font-medium mt-0.5">{dd}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Connect / Disconnect button */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {!connected && (
            <Select
              value={state.settings.transportType}
              onValueChange={(val) =>
                state.setSettings({ transportType: val as "serial" | "websocket" })
              }
            >
              <SelectTrigger
                aria-label="Transport Type"
                className="h-9 w-[132px] rounded-xl border-input-border bg-input-bg text-xs sm:text-sm font-medium text-foreground shadow-none hover:border-ring focus:ring-2 focus:ring-ring/30"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="serial">USB Serial</SelectItem>
                <SelectItem value="websocket">Wi-Fi WS</SelectItem>
              </SelectContent>
            </Select>
          )}
          {connected ? (
            <Button
              variant="destructive"
              className="rounded-xl font-semibold shadow-sm hover:shadow-md transition-all"
              onClick={() => void state.disconnect()}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="mr-2 h-4 w-4"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M18.364 18.364A9 9 0 0 0 5.636 5.636m12.728 12.728A9 9 0 0 1 5.636 5.636m12.728 12.728L5.636 5.636"
                />
              </svg>
              Disconnect
            </Button>
          ) : (
            <Button
              onClick={() => void state.connect()}
              disabled={state.connectionState === "CONNECTING"}
              className="rounded-xl font-semibold shadow-sm hover:shadow-md transition-all hover:scale-105"
            >
              {state.connectionState === "CONNECTING" ? (
                <>
                  <svg
                    className="mr-2 h-4 w-4 animate-spin-slow"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path strokeLinecap="round" d="M12 3a9 9 0 1 0 9 9" />
                  </svg>
                  Connecting…
                </>
              ) : (
                <>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="mr-2 h-4 w-4"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244"
                    />
                  </svg>
                  Connect ESP32
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Alert banners */}
      {!supported && state.settings.transportType === "serial" && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/8 p-3.5 text-sm text-destructive"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="mt-0.5 h-4 w-4 flex-shrink-0"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
            />
          </svg>
          Web Serial is not supported by this browser. Please use Chrome or Edge on desktop.
        </div>
      )}

      {state.lastError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/8 p-3.5 font-mono text-xs text-destructive"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="mt-0.5 h-4 w-4 flex-shrink-0"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
            />
          </svg>
          {state.lastError}
        </div>
      )}

      {connected && state.packetsReceived > 0 && state.packetsProcessed === 0 && (
        <div
          role="status"
          className="mt-4 flex flex-col gap-1 rounded-xl border border-status-info-border bg-status-info-bg p-3.5 text-xs text-foreground"
        >
          <p className="font-semibold text-status-info">
            Receiving {state.packetsReceived.toLocaleString()} serial lines — 0 parsed yet
          </p>
          <p className="text-muted-foreground">
            Check the Diagnostics Raw Console or verify your ESP32 prints recognized labels (e.g.{" "}
            <code className="font-mono">ECG:…, IR_Signal:…, Red_Signal:…, BPM:…, SpO2:…</code>).
          </p>
          {state.lastRawLine && (
            <p className="mt-1 rounded bg-background/80 px-2 py-1 font-mono text-[11px] break-all border border-border">
              Last line: {state.lastRawLine}
            </p>
          )}
        </div>
      )}

      {connected && state.paused && (
        <div
          role="status"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-info-border bg-status-info-bg p-3.5 text-sm text-foreground"
        >
          <span className="text-xs sm:text-sm">
            Incoming stream is <strong>paused</strong> — live sensor packets are ignored until you resume.
          </span>
          <Button size="sm" variant="outline" onClick={() => state.setPaused(false)}>
            Resume Stream
          </Button>
        </div>
      )}

      {connected && !state.paused && state.packetsReceived === 0 && (connectedMs ?? 0) < 4000 && (
        <div
          role="status"
          className="mt-4 flex items-center gap-3 rounded-xl border border-status-info-border bg-status-info-bg p-3.5 text-xs sm:text-sm text-status-info"
        >
          <span className="h-2 w-2 rounded-full bg-status-info animate-pulse flex-shrink-0" />
          Connected — waiting for ESP32 boot and first telemetry packet (auto-waking USB serial if silent)...
        </div>
      )}

      {connected && !state.paused && state.packetsReceived === 0 && (connectedMs ?? 0) >= 4000 && (
        <div className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-status-warn/30 bg-status-warn/8 p-3.5 text-xs sm:text-sm text-status-warn">
          <div className="flex items-start gap-3">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="mt-0.5 h-4 w-4 flex-shrink-0"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
              />
            </svg>
            <div>
              {state.bytesReceived === 0 ? (
                <p>
                  ESP32 connected, <strong>0 bytes received</strong> yet. Close Arduino Serial Monitor
                  if open, check the COM port / USB cable, or click <strong>Wake Serial</strong> (for
                  USB-CDC ESP32-S3/C3 boards).
                </p>
              ) : (
                <p>
                  Receiving raw serial bytes (<strong>{state.bytesReceived.toLocaleString()} B</strong>)
                  but no complete sensor packets yet. Check baud rate (expected{" "}
                  <strong>{state.settings.baudRate}</strong>).
                </p>
              )}
            </div>
          </div>
          {state.settings.transportType === "serial" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void state.wakeSerial()}
              className="shrink-0"
            >
              Wake Serial
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
