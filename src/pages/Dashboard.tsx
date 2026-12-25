import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { buffers, sessionRows, useSensorStore } from "@/store/sensorStore";
import { ConnectionBar } from "@/components/dashboard/connection/ConnectionBar";
import { MetricCard } from "@/components/dashboard/metrics/MetricCard";
import { WaveformChart } from "@/components/dashboard/charts/WaveformChart";
import { ChartErrorBoundary } from "@/components/dashboard/charts/ChartErrorBoundary";
import { PipelineFlow } from "@/components/dashboard/diagnostics/PipelineFlow";
import { MedicalDisclaimer } from "@/components/dashboard/MedicalDisclaimer";
import { StatusPill, type PillTone } from "@/components/dashboard/StatusPill";
import { Button } from "@/components/ui/button";
import { downloadFile, toCSV, toJSON } from "@/services/export/exporters";
import { cn } from "@/lib/utils";
import { ClinicalReportModal } from "@/components/dashboard/reports/ClinicalReportModal";
import { AutoDiagnosticSessionCard } from "@/components/dashboard/diagnostics/AutoDiagnosticSessionCard";

function useNowTick(intervalMs = 400) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function isFresh(time: number | null, now: number, windowMs = 2000) {
  return time !== null && now - time < windowMs;
}

/* Section title with icon and optional trailing element */
function SectionTitle({
  icon,
  children,
  trail,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  trail?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <span className="text-base leading-none">{icon}</span>
        {children}
      </h2>
      {trail}
    </div>
  );
}

/* Thin gradient divider */
function Divider() {
  return (
    <div
      aria-hidden
      className="h-px w-full rounded-full"
      style={{
        background:
          "linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--primary) 32%, transparent) 50%, transparent 100%)",
      }}
    />
  );
}

export function Dashboard() {
  // Granular selector avoids re-rendering Dashboard on unrelated packets like rawLog/latencyMs
  const s = useSensorStore(
    useShallow((st) => ({
      connectionState: st.connectionState,
      lastEcgTime: st.lastEcgTime,
      lastPpgTime: st.lastPpgTime,
      lastBpmTime: st.lastBpmTime,
      lastSpo2Time: st.lastSpo2Time,
      lastTemperatureTime: st.lastTemperatureTime,
      lastImuTime: st.lastImuTime,
      ecgLeadOff: st.ecgLeadOff,
      fingerPresent: st.fingerPresent,
      bpm: st.bpm,
      spo2: st.spo2,
      ecgCurrent: st.ecgCurrent,
      ecgSampleRate: st.ecgSampleRate,
      ecgSamples: st.ecgSamples,
      ppgIRCurrent: st.ppgIRCurrent,
      ppgRedCurrent: st.ppgRedCurrent,
      ppgIRRaw: st.ppgIRRaw,
      ppgRedRaw: st.ppgRedRaw,
      ppgSampleRate: st.ppgSampleRate,
      ppgSamples: st.ppgSamples,
      temperature: st.temperature,
      motionMagnitude: st.motionMagnitude,
      accel: st.accel,
      gyro: st.gyro,
      imuUpdates: st.imuUpdates,
      bpmUpdates: st.bpmUpdates,
      spo2Updates: st.spo2Updates,
      paused: st.paused,
      setPaused: st.setPaused,
      clearWaveforms: st.clearWaveforms,
      enableAiVision: st.enableAiVision,
      toggleAiVision: st.toggleAiVision,
      sqiScore: st.sqiScore,
      gradcamAttribution: st.gradcamAttribution,
      timeWindowSeconds: st.settings.timeWindowSeconds,
      recording: st.recording,
      recordedRows: st.recordedRows,
      startSession: st.startSession,
      stopSession: st.stopSession,
    })),
  );
  const now = useNowTick(400);
  const [showRawPpg, setShowRawPpg] = useState(false);
  const live = s.connectionState === "CONNECTED";
  const ecgLive = isFresh(s.lastEcgTime, now, 5000) && live && !s.ecgLeadOff;
  const ppgLive = isFresh(s.lastPpgTime, now, 8000) && live && s.fingerPresent;
  const bpmFresh = isFresh(s.lastBpmTime, now, 10000) && live && s.fingerPresent;
  const spo2Fresh = isFresh(s.lastSpo2Time, now, 10000) && live && s.fingerPresent;
  const tempFresh = isFresh(s.lastTemperatureTime, now, 8000) && live;
  const imuFresh = isFresh(s.lastImuTime, now, 4000) && live;

  const signalTone = (fresh: boolean): PillTone => (fresh ? "ok" : live ? "warn" : "idle");
  const signalText = (fresh: boolean) => (fresh ? "LIVE" : live ? "WAITING" : "NO SIGNAL");

  return (
    <div className="space-y-5">
      {/* ── Connection status ──────────────────────────────────────────── */}
      <div className="animate-slide-in-up stagger-1">
        <ConnectionBar />
      </div>

      {/* ── Automated 1-Minute Diagnostic Session & Archiving ──────────── */}
      <div className="animate-slide-in-up stagger-2">
        <AutoDiagnosticSessionCard />
      </div>

      <Divider />

      {/* ── Primary vitals ─────────────────────────────────────────────── */}
      <section>
        <SectionTitle icon="💓">Primary Vitals</SectionTitle>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="animate-slide-in-up stagger-2">
            <MetricCard
              label="Heart Rate"
              value={s.fingerPresent && bpmFresh && s.bpm && s.bpm > 0 ? s.bpm : null}
              unit="BPM"
              waitingText={
                live
                  ? !s.fingerPresent
                    ? "Place finger on MAX30102"
                    : "Computing pulse rhythm..."
                  : "ESP32 disconnected"
              }
              statusText={
                s.fingerPresent && bpmFresh && s.bpm && s.bpm > 0
                  ? "LIVE"
                  : live
                    ? !s.fingerPresent
                      ? "NO FINGER"
                      : "WAITING"
                    : "NO DATA"
              }
              tone={signalTone(s.fingerPresent && bpmFresh && (s.bpm ?? 0) > 0)}
              accentClass="text-signal-ecg"
              footnote="Computed on the ESP32 firmware"
              icon="🫀"
            />
          </div>
          <div className="animate-slide-in-up stagger-3">
            <MetricCard
              label="Blood Oxygen"
              value={s.fingerPresent && spo2Fresh && s.spo2 && s.spo2 >= 50 ? s.spo2 : null}
              unit="%"
              waitingText={
                live
                  ? !s.fingerPresent
                    ? "Place finger on MAX30102"
                    : "Calibrating SpO₂ ratio..."
                  : "ESP32 disconnected"
              }
              statusText={
                s.fingerPresent && spo2Fresh && s.spo2 && s.spo2 >= 50
                  ? "LIVE"
                  : live
                    ? !s.fingerPresent
                      ? "NO FINGER"
                      : "WAITING"
                    : "NO DATA"
              }
              tone={signalTone(s.fingerPresent && spo2Fresh && (s.spo2 ?? 0) >= 50)}
              accentClass="text-signal-ir"
              footnote="MAX30102 ratio-of-ratios on ESP32"
              icon="🩸"
            />
          </div>

          {/* ECG inline card */}
          <div className="animate-slide-in-up stagger-4">
            <section
              className={cn(
                "relative rounded-2xl border bg-card p-5 overflow-hidden",
                "transition-all duration-300 hover:shadow-xl hover:-translate-y-0.5",
              )}
            >
              <div
                aria-hidden
                className="pointer-events-none absolute -top-8 -right-8 h-24 w-24 rounded-full opacity-10 blur-2xl bg-signal-ecg"
              />
              <header className="flex items-start justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  <span className="text-base">📈</span> ECG (AD8232)
                </h3>
                <StatusPill tone={!s.ecgLeadOff && ecgLive ? "ok" : live ? "warn" : "idle"}>
                  {!s.ecgLeadOff && ecgLive ? "LIVE" : live ? "LEADS OFF" : "NO SIGNAL"}
                </StatusPill>
              </header>
              <p className="mt-4 font-mono text-lg font-bold tabular-nums text-signal-ecg">
                {!s.ecgLeadOff && s.ecgCurrent !== null ? `${s.ecgCurrent} ADC` : "LEADS OFF"}
              </p>
              <p className="mt-3 font-mono text-xs text-muted-foreground/70">
                {!s.ecgLeadOff && ecgLive
                  ? `${s.ecgSampleRate} samples/s · ${s.ecgSamples.toLocaleString()} samples`
                  : "Attach AD8232 electrodes (RA, LA, RL)"}
              </p>
            </section>
          </div>

          {/* PPG inline card */}
          <div className="animate-slide-in-up stagger-5">
            <section
              className={cn(
                "relative rounded-2xl border bg-card p-5 overflow-hidden",
                "transition-all duration-300 hover:shadow-xl hover:-translate-y-0.5",
              )}
            >
              <div
                aria-hidden
                className="pointer-events-none absolute -top-8 -right-8 h-24 w-24 rounded-full opacity-10 blur-2xl bg-signal-ir"
              />
              <header className="flex items-start justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  <span className="text-base">🔴</span> PPG (MAX30102)
                </h3>
                <StatusPill tone={s.fingerPresent && ppgLive ? "ok" : live ? "warn" : "idle"}>
                  {s.fingerPresent && ppgLive ? "LIVE" : live ? "NO FINGER" : "NO SIGNAL"}
                </StatusPill>
              </header>
              <p className="mt-4 font-mono text-lg tabular-nums font-bold text-signal-ir">
                {s.fingerPresent && (s.ppgIRCurrent !== null || s.ppgRedCurrent !== null)
                  ? `IR ${s.ppgIRCurrent ?? "——"} · RED ${s.ppgRedCurrent ?? "——"}`
                  : "NO FINGER DETECTED"}
              </p>
              <p className="mt-3 font-mono text-xs text-muted-foreground/70">
                {s.fingerPresent && ppgLive
                  ? `${s.ppgSampleRate} samples/s · ${s.ppgSamples.toLocaleString()} samples`
                  : live && (s.ppgIRRaw !== null || s.ppgRedRaw !== null)
                    ? `Place finger firmly (raw IR ${s.ppgIRRaw ?? "—"} · RED ${s.ppgRedRaw ?? "—"})`
                    : "Place finger firmly on MAX30102 sensor"}
              </p>
            </section>
          </div>
        </div>
      </section>

      <Divider />

      {/* ── Secondary vitals ───────────────────────────────────────────── */}
      <section>
        <SectionTitle icon="🌡️">Environment &amp; Motion</SectionTitle>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="animate-slide-in-up stagger-2">
            <MetricCard
              label="Body Temperature"
              value={tempFresh ? s.temperature : null}
              unit="°C"
              decimals={1}
              waitingText={live ? "Waiting for Temperature data" : "ESP32 disconnected"}
              statusText={tempFresh ? "LIVE" : live ? "WAITING" : "NO DATA"}
              tone={signalTone(tempFresh)}
              accentClass="text-signal-red"
              footnote="Internal/Body temperature"
              icon="🌡️"
            />
          </div>
          <div className="animate-slide-in-up stagger-3">
            <MetricCard
              label="Motion Magnitude"
              value={imuFresh ? s.motionMagnitude : null}
              unit="g"
              decimals={2}
              waitingText={live ? "Waiting for BMI323 accelerometer data" : "ESP32 disconnected"}
              statusText={imuFresh ? "LIVE" : live ? "WAITING" : "NO DATA"}
              tone={signalTone(imuFresh)}
              footnote="Used to detect rest vs movement artefacts"
              icon="📱"
            />
          </div>

          {/* Accelerometer inline card */}
          <div className="animate-slide-in-up stagger-4">
            <section className="relative rounded-2xl border bg-card p-5 overflow-hidden transition-all duration-300 hover:shadow-xl hover:-translate-y-0.5">
              <div
                aria-hidden
                className="pointer-events-none absolute -top-8 -right-8 h-24 w-24 rounded-full opacity-10 blur-2xl bg-primary"
              />
              <header className="flex items-start justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  <span>🔧</span> Accelerometer (g)
                </h3>
                <StatusPill tone={signalTone(imuFresh)}>{signalText(imuFresh)}</StatusPill>
              </header>
              <p className="mt-4 font-mono text-lg tabular-nums font-semibold">
                <span className="text-muted-foreground text-xs">X </span>
                {imuFresh && s.accel ? s.accel.x.toFixed(2) : "——"}
                <span className="text-muted-foreground text-xs"> Y </span>
                {imuFresh && s.accel ? s.accel.y.toFixed(2) : "——"}
                <span className="text-muted-foreground text-xs"> Z </span>
                {imuFresh && s.accel ? s.accel.z.toFixed(2) : "——"}
              </p>
              <p className="mt-3 font-mono text-xs text-muted-foreground/70">
                {s.imuUpdates.toLocaleString()} IMU samples
              </p>
            </section>
          </div>

          {/* Gyroscope inline card */}
          <div className="animate-slide-in-up stagger-5">
            <section className="relative rounded-2xl border bg-card p-5 overflow-hidden transition-all duration-300 hover:shadow-xl hover:-translate-y-0.5">
              <div
                aria-hidden
                className="pointer-events-none absolute -top-8 -right-8 h-24 w-24 rounded-full opacity-10 blur-2xl bg-signal-ir"
              />
              <header className="flex items-start justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  <span>🌀</span> Gyroscope (°/s)
                </h3>
                <StatusPill tone={signalTone(imuFresh)}>{signalText(imuFresh)}</StatusPill>
              </header>
              <p className="mt-4 font-mono text-lg tabular-nums font-semibold">
                <span className="text-muted-foreground text-xs">X </span>
                {imuFresh && s.gyro ? s.gyro.x.toFixed(1) : "——"}
                <span className="text-muted-foreground text-xs"> Y </span>
                {imuFresh && s.gyro ? s.gyro.y.toFixed(1) : "——"}
                <span className="text-muted-foreground text-xs"> Z </span>
                {imuFresh && s.gyro ? s.gyro.z.toFixed(1) : "——"}
              </p>
              <p className="mt-3 font-mono text-xs text-muted-foreground/70">
                6-DoF BMI323 over I²C
              </p>
            </section>
          </div>
        </div>
      </section>

      <Divider />

      {/* ── ECG waveform ────────────────────────────────────────────────── */}
      <section className="rounded-2xl border bg-card p-5 transition-all duration-300 hover:shadow-lg">
        <SectionTitle
          icon="📉"
          trail={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                className="rounded-xl text-xs font-medium"
                onClick={() => s.setPaused(!s.paused)}
              >
                {s.paused ? "▶ Resume" : "⏸ Pause"}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="rounded-xl text-xs font-medium"
                onClick={s.clearWaveforms}
              >
                Clear
              </Button>
              <Button
                size="sm"
                variant={s.enableAiVision ? "default" : "secondary"}
                className={`rounded-xl text-xs font-medium transition-all ${
                  s.enableAiVision ? "bg-primary text-primary-foreground hover:bg-primary-hover shadow-sm" : ""
                }`}
                onClick={s.toggleAiVision}
                title="Toggle real-time 1D Grad-CAM glowing heatmap on anomalous ECG segments"
              >
                {s.enableAiVision ? "AI Vision: ON" : "AI Vision: OFF"}
              </Button>
              <ClinicalReportModal />
            </div>
          }
        >
          <div className="flex items-center gap-2">
            <span>ECG Waveform — {s.timeWindowSeconds}s window</span>
            {s.sqiScore !== null && (
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-semibold border ${
                s.sqiScore >= 0.7
                  ? "bg-status-ok-bg text-status-ok border-status-ok-border"
                  : "bg-status-warn-bg text-status-warn border-status-warn-border"
              }`}>
                SQI: {(s.sqiScore * 100).toFixed(0)}%
              </span>
            )}
          </div>
        </SectionTitle>
        <ChartErrorBoundary label="ECG">
          <WaveformChart
            buffer={buffers.ecg}
            color="--signal-ecg"
            label="ECG"
            hasData={!s.ecgLeadOff && ecgLive && s.ecgSamples > 0}
            paused={s.paused}
            windowSeconds={s.timeWindowSeconds}
            height={220}
            gradcamAttribution={s.gradcamAttribution}
            enableAiVision={s.enableAiVision}
            emptyMessage={
              live
                ? s.ecgLeadOff
                  ? "AD8232 Leads Off: Connect ECG electrode probes to skin"
                  : "Waiting for AD8232 ECG samples"
                : "ECG: no signal — ESP32 disconnected"
            }
          />
        </ChartErrorBoundary>
      </section>

      {/* ── PPG waveforms ────────────────────────────────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border bg-card p-5 transition-all duration-300 hover:shadow-lg">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-signal-ir">
              <span>🔵</span> PPG Infrared (IR)
              {showRawPpg && (
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-status-info-bg text-status-info border border-status-info-border">
                  RAW
                </span>
              )}
            </h2>
            <Button
              size="sm"
              variant={showRawPpg ? "default" : "outline"}
              className="h-7 rounded-lg text-[11px] px-2.5"
              onClick={() => setShowRawPpg((prev) => !prev)}
              title="Toggle between finger-gated PPG and unfiltered raw MAX30102 stream"
            >
              {showRawPpg ? "Auto-Gate" : "Show Raw"}
            </Button>
          </div>
          <ChartErrorBoundary label="PPG Infrared (IR)">
            <WaveformChart
              buffer={showRawPpg ? buffers.ppgIRRaw : buffers.ppgIR}
              color="--signal-ir"
              label="PPG IR"
              hasData={
                showRawPpg
                  ? live && buffers.ppgIRRaw.size > 1
                  : s.fingerPresent && (ppgLive || s.ppgIRCurrent !== null) && s.ppgSamples > 0
              }
              paused={s.paused}
              windowSeconds={s.timeWindowSeconds}
              emptyMessage={
                live
                  ? showRawPpg
                    ? "Waiting for raw IR samples from MAX30102..."
                    : s.ppgIRRaw !== null
                      ? `Place finger firmly on MAX30102 (raw IR: ${s.ppgIRRaw})`
                      : "Place finger firmly on MAX30102 sensor"
                  : "PPG IR: no signal"
              }
            />
          </ChartErrorBoundary>
        </section>
        <section className="rounded-2xl border bg-card p-5 transition-all duration-300 hover:shadow-lg">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-signal-red">
              <span>🔴</span> PPG Red
              {showRawPpg && (
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-status-info-bg text-status-info border border-status-info-border">
                  RAW
                </span>
              )}
            </h2>
            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
              {live && s.ppgRedRaw !== null ? `raw: ${s.ppgRedRaw}` : ""}
            </span>
          </div>
          <ChartErrorBoundary label="PPG Red">
            <WaveformChart
              buffer={showRawPpg ? buffers.ppgRedRaw : buffers.ppgRed}
              color="--signal-red"
              label="PPG RED"
              hasData={
                showRawPpg
                  ? live && buffers.ppgRedRaw.size > 1
                  : s.fingerPresent && (ppgLive || s.ppgRedCurrent !== null) && s.ppgSamples > 0
              }
              paused={s.paused}
              windowSeconds={s.timeWindowSeconds}
              emptyMessage={
                live
                  ? showRawPpg
                    ? "Waiting for raw RED samples from MAX30102..."
                    : s.ppgRedRaw !== null
                      ? `Place finger firmly on MAX30102 (raw RED: ${s.ppgRedRaw})`
                      : "Place finger firmly on MAX30102 sensor"
                  : "PPG RED: no signal"
              }
            />
          </ChartErrorBoundary>
        </section>
      </div>

      {/* ── Trend charts ─────────────────────────────────────────────────── */}
      <section>
        <SectionTitle icon="📊">Trend History</SectionTitle>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border bg-card p-5 transition-all duration-300 hover:shadow-lg">
            <h2 className="text-sm font-semibold">BPM Trend</h2>
            <ChartErrorBoundary label="BPM Trend">
              <WaveformChart
                buffer={buffers.bpm}
                color="--signal-ecg"
                label="BPM trend"
                hasData={s.fingerPresent && (s.bpm ?? 0) > 0 && s.bpmUpdates > 0}
                paused={s.paused}
                windowSeconds={120}
                height={140}
                emptyMessage={
                  live
                    ? !s.fingerPresent
                      ? "Place finger on MAX30102 to track BPM"
                      : "Waiting for BPM data"
                    : "BPM: no signal"
                }
                fillWidth={true}
              />
            </ChartErrorBoundary>
          </section>
          <section className="rounded-2xl border bg-card p-5 transition-all duration-300 hover:shadow-lg">
            <h2 className="text-sm font-semibold">SpO₂ Trend</h2>
            <ChartErrorBoundary label="SpO2 Trend">
              <WaveformChart
                buffer={buffers.spo2}
                color="--signal-ir"
                label="SpO2 trend"
                hasData={s.fingerPresent && (s.spo2 ?? 0) >= 50 && s.spo2Updates > 0}
                paused={s.paused}
                windowSeconds={120}
                height={140}
                emptyMessage={
                  live
                    ? !s.fingerPresent
                      ? "Place finger on MAX30102 to track SpO₂"
                      : "Waiting for SpO₂ data"
                    : "SpO2: no signal"
                }
                fillWidth={true}
              />
            </ChartErrorBoundary>
          </section>
        </div>
      </section>

      {/* ── Pipeline flow ─────────────────────────────────────────────────── */}
      <PipelineFlow />

      {/* ── Session recording ─────────────────────────────────────────────── */}
      <section
        className={cn(
          "rounded-2xl border p-5 transition-all duration-300",
          "bg-card hover:shadow-lg",
          s.recording && "border-destructive/30 bg-destructive/5",
        )}
      >
        <SectionTitle
          icon={s.recording ? "🔴" : "⏺"}
          trail={
            <div className="flex flex-wrap gap-2">
              {s.recording ? (
                <Button
                  size="sm"
                  variant="destructive"
                  className="rounded-xl font-medium"
                  onClick={s.stopSession}
                >
                  ⏹ Stop Session
                </Button>
              ) : (
                <Button size="sm" className="rounded-xl font-medium" onClick={s.startSession}>
                  ▶ Start Session
                </Button>
              )}
              <Button
                size="sm"
                variant="secondary"
                className="rounded-xl font-medium"
                disabled={s.recordedRows === 0}
                onClick={() =>
                  downloadFile(`esp32-session-${Date.now()}.csv`, toCSV(sessionRows), "text/csv")
                }
              >
                ↓ CSV
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="rounded-xl font-medium"
                disabled={s.recordedRows === 0}
                onClick={() =>
                  downloadFile(
                    `esp32-session-${Date.now()}.json`,
                    toJSON(sessionRows),
                    "application/json",
                  )
                }
              >
                ↓ JSON
              </Button>
              <ClinicalReportModal />
            </div>
          }
        >
          Session Recording
        </SectionTitle>
        <p className="mt-3 font-mono text-xs text-muted-foreground">
          <span
            className={cn(
              "font-semibold",
              s.recording ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {s.recording ? "● RECORDING" : "○ IDLE"}
          </span>
          {" · "}
          {s.recordedRows.toLocaleString()} real sensor rows captured
        </p>
      </section>

      {/* ── Medical disclaimer ────────────────────────────────────────────── */}
      <MedicalDisclaimer />
    </div>
  );
}
