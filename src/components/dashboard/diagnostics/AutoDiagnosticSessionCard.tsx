import { useState, useEffect, useRef, useMemo } from "react";
import { useSensorStore, buffers } from "@/store/sensorStore";
import { usePatientStore } from "@/store/patientStore";
import {
  evaluateAndArchiveSession,
  formatSessionDuration,
  type DiagnosticSessionSnapshot,
  type DiagnosticConclusion,
} from "@/services/diagnostics/diagnosticSessionManager";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  Activity,
  Heart,
  Droplets,
  Thermometer,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  Play,
  Square,
  FileCheck2,
} from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate } from "@tanstack/react-router";

export function AutoDiagnosticSessionCard() {
  const fingerPresent = useSensorStore((s) => s.fingerPresent);
  const bpm = useSensorStore((s) => s.bpm);
  const spo2 = useSensorStore((s) => s.spo2);
  const temperature = useSensorStore((s) => s.temperature);
  const sqiScore = useSensorStore((s) => s.sqiScore);
  const connectionState = useSensorStore((s) => s.connectionState);

  const currentPatient = usePatientStore((s) => s.getCurrentPatient());
  const navigate = useNavigate();

  // Session state
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulationSpeed, setSimulationSpeed] = useState<"normal" | "fast">("normal");
  const [reacquiringContact, setReacquiringContact] = useState(false);
  const [lastNotice, setLastNotice] = useState<string | null>(null);

  // Collected readings during the active session
  const snapshotRef = useRef<DiagnosticSessionSnapshot>({
    startTime: 0,
    endTime: null,
    durationSeconds: 0,
    bpmReadings: [],
    spo2Readings: [],
    tempReadings: [],
    sqiReadings: [],
    ecgSamples: [],
    ecgTimestamps: [],
  });

  // Modal for displaying final conclusion
  const [conclusionModalOpen, setConclusionModalOpen] = useState(false);
  const [lastConclusion, setLastConclusion] = useState<DiagnosticConclusion | null>(null);

  // Grace timer ref to avoid false stops when finger shifts momentarily
  const graceTimerRef = useRef<number | null>(null);
  const lastSampledEcgTimeRef = useRef<number>(0);
  const sessionSecondsRef = useRef<number>(0);
  const isSimulatingRef = useRef<boolean>(false);
  const reacquiringContactRef = useRef<boolean>(false);
  const userCancelledRef = useRef<boolean>(false);
  const finalizedRef = useRef<boolean>(false);

  const clearGraceTimer = () => {
    if (graceTimerRef.current !== null) {
      window.clearTimeout(graceTimerRef.current);
      graceTimerRef.current = null;
    }
  };

  // Latest live telemetry synced to a ref so 1-second timer never resets on vitals changes
  const latestVitalsRef = useRef({ bpm, spo2, temperature, sqiScore });
  useEffect(() => {
    latestVitalsRef.current = { bpm, spo2, temperature, sqiScore };
  }, [bpm, spo2, temperature, sqiScore]);

  // -------------------------------------------------------------------------
  // 1. Session start / stop triggers based on physical finger detection
  // -------------------------------------------------------------------------
  useEffect(() => {
    // If running a manual simulation, ignore hardware finger detection
    if (isSimulatingRef.current || isSimulating) return;

    if (connectionState === "CONNECTED" && fingerPresent) {
      clearGraceTimer();
      reacquiringContactRef.current = false;
      setReacquiringContact(false);
      // Do not auto-restart immediately after the user explicitly clicked Cancel
      if (!isDiagnosing && !userCancelledRef.current) {
        startSession(false);
      }
    } else {
      // Finger lifted or disconnected: reset explicit-cancel lock so next placement auto-starts
      userCancelledRef.current = false;
      if (isDiagnosing && graceTimerRef.current === null) {
        reacquiringContactRef.current = true;
        setReacquiringContact(true);
        // Hold session gracefully (30s while connected, 15s if USB briefly drops)
        // so finger repositioning or light pressure shifts never kill a 1-minute test!
        const holdMs = connectionState === "CONNECTED" ? 30_000 : 15_000;
        graceTimerRef.current = window.setTimeout(() => {
          graceTimerRef.current = null;
          reacquiringContactRef.current = false;
          setReacquiringContact(false);
          handleSessionStop();
        }, holdMs);
      }
    }
  }, [connectionState, fingerPresent, isDiagnosing, isSimulating]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      clearGraceTimer();
    };
  }, []);

  // -------------------------------------------------------------------------
  // 2. Active session tick & live data aggregation
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!isDiagnosing) return;

    const intervalMs = isSimulating && simulationSpeed === "fast" ? 150 : 1000;
    const interval = window.setInterval(() => {
      // Pause timer while waiting to reacquire finger contact so baseline counts real telemetry only
      if (!isSimulatingRef.current && reacquiringContactRef.current) {
        return;
      }

      const nextSec = sessionSecondsRef.current + 1;
      sessionSecondsRef.current = nextSec;
      snapshotRef.current.durationSeconds = nextSec;

      // Sample current vitals cleanly OUTSIDE state updater (React 19 StrictMode safe)
      if (isSimulatingRef.current) {
        const simBpm = 72 + Math.floor(Math.sin(nextSec * 0.2) * 5) + (nextSec % 5 === 0 ? 1 : 0);
        const simSpo2 = Number((98.2 + Math.sin(nextSec * 0.1) * 0.5).toFixed(1));
        snapshotRef.current.bpmReadings.push(simBpm);
        snapshotRef.current.spo2Readings.push(simSpo2);
        snapshotRef.current.tempReadings.push(36.8);
        snapshotRef.current.sqiReadings.push(0.96);
      } else {
        const latest = latestVitalsRef.current;
        if (latest.bpm && latest.bpm > 0) snapshotRef.current.bpmReadings.push(latest.bpm);
        if (latest.spo2 && latest.spo2 >= 50) snapshotRef.current.spo2Readings.push(latest.spo2);
        if (latest.temperature && latest.temperature > 0) snapshotRef.current.tempReadings.push(latest.temperature);
        if (latest.sqiScore !== null) snapshotRef.current.sqiReadings.push(latest.sqiScore);

        // Incrementally archive only new ECG points via readSince (avoids 5,000-element copy every 1s)
        const remainingCap = 30_000 - snapshotRef.current.ecgSamples.length;
        if (buffers.ecg.size > 0 && remainingCap > 0) {
          const { values: newVals, times: newTimes } = buffers.ecg.readSince(
            lastSampledEcgTimeRef.current,
            Math.min(1000, remainingCap),
          );
          for (let i = 0; i < newVals.length; i++) {
            snapshotRef.current.ecgSamples.push(newVals[i] ?? 0);
            snapshotRef.current.ecgTimestamps.push(newTimes[i] ?? 0);
            lastSampledEcgTimeRef.current = newTimes[i] ?? lastSampledEcgTimeRef.current;
          }
        }
      }

      setSessionSeconds(nextSec);

      // Auto-complete simulated 1-minute test cleanly at 60s
      if (isSimulatingRef.current && nextSec >= 60) {
        window.clearInterval(interval);
        finalizeAndArchive();
      }
    }, intervalMs);

    return () => window.clearInterval(interval);
  }, [isDiagnosing, isSimulating, simulationSpeed]);

  // -------------------------------------------------------------------------
  // 3. Start Session
  // -------------------------------------------------------------------------
  const startSession = (simulated = false) => {
    clearGraceTimer();
    reacquiringContactRef.current = false;
    setReacquiringContact(false);
    setLastNotice(null);
    finalizedRef.current = false;
    userCancelledRef.current = false;
    sessionSecondsRef.current = 0;
    isSimulatingRef.current = simulated;

    setIsDiagnosing(true);
    setSessionSeconds(0);
    setIsSimulating(simulated);

    const startMs = Date.now();
    if (simulated) {
      const synthEcg = generateSyntheticLeadII();
      const synthTimes = synthEcg.map((_, i) => startMs - (synthEcg.length - i) * 10);
      lastSampledEcgTimeRef.current = startMs;
      snapshotRef.current = {
        startTime: startMs,
        endTime: null,
        durationSeconds: 0,
        bpmReadings: [74],
        spo2Readings: [98.5],
        tempReadings: [36.8],
        sqiReadings: [0.95],
        ecgSamples: synthEcg,
        ecgTimestamps: synthTimes,
      };
    } else {
      // Seed only recent 10s tail (not 5,000 old samples) to avoid synchronous stall on finger touch
      const recentTail = buffers.ecg.readSince(startMs - 10_000, 1000);
      lastSampledEcgTimeRef.current =
        recentTail.times.length > 0 ? (recentTail.times[recentTail.times.length - 1] ?? 0) : 0;

      snapshotRef.current = {
        startTime: startMs,
        endTime: null,
        durationSeconds: 0,
        bpmReadings: bpm && bpm > 0 ? [bpm] : [],
        spo2Readings: spo2 && spo2 >= 50 ? [spo2] : [],
        tempReadings: temperature && temperature > 0 ? [temperature] : [],
        sqiReadings: sqiScore !== null ? [sqiScore] : [],
        ecgSamples: recentTail.values,
        ecgTimestamps: recentTail.times,
      };
    }

    toast.info(
      simulated ? "1-Minute Simulated Test Session Started" : "1-Minute Diagnostic Session Started",
      {
        description: simulated
          ? "Running synthetic Lead-II & vitals simulation for workflow verification."
          : "Hold finger on sensor. Continuous analysis will compile and auto-save after minimum 1 minute.",
        duration: 3500,
      }
    );
  };

  // -------------------------------------------------------------------------
  // 4. Stop Session & Automatic Evaluation / Archiving
  // -------------------------------------------------------------------------
  const handleSessionStop = () => {
    clearGraceTimer();
    reacquiringContactRef.current = false;
    setReacquiringContact(false);
    const totalSec = snapshotRef.current.durationSeconds;
    const wasSimulated = isSimulatingRef.current;
    isSimulatingRef.current = false;
    setIsDiagnosing(false);
    setIsSimulating(false);

    if (totalSec >= 60) {
      finalizeAndArchive(wasSimulated);
    } else if (totalSec >= 5) {
      // Keep presentations clean: show calm inline notice inside the card instead of an intrusive popup
      setLastNotice(
        `Previous session stopped at ${totalSec}s (minimum 60s continuous telemetry required to auto-archive). Place finger firmly on MAX30102 to start a new baseline.`,
      );
    }
  };

  const finalizeAndArchive = (wasSimulatedOverride?: boolean) => {
    if (finalizedRef.current) return;
    finalizedRef.current = true;
    clearGraceTimer();

    const wasSimulated = wasSimulatedOverride ?? isSimulatingRef.current;
    isSimulatingRef.current = false;
    setIsDiagnosing(false);
    setIsSimulating(false);
    snapshotRef.current.endTime = Date.now();

    // Flush any remaining unseen ECG samples from ring buffer if buffer wasn't capped
    const remainingCap = 30_000 - snapshotRef.current.ecgSamples.length;
    if (!wasSimulated && remainingCap > 0) {
      const { values: freshEcg, times: freshTimes } = buffers.ecg.readSince(
        lastSampledEcgTimeRef.current,
        Math.min(1000, remainingCap),
      );
      for (let i = 0; i < freshEcg.length; i++) {
        snapshotRef.current.ecgSamples.push(freshEcg[i] ?? 0);
        snapshotRef.current.ecgTimestamps.push(freshTimes[i] ?? 0);
        lastSampledEcgTimeRef.current = freshTimes[i] ?? lastSampledEcgTimeRef.current;
      }
    }

    // Run complete clinical evaluation & auto-save to patientStore
    try {
      const conclusion = evaluateAndArchiveSession(snapshotRef.current, currentPatient);
      setLastConclusion(conclusion);
      setConclusionModalOpen(true);

      toast.success("Diagnostic Record Saved!", {
        description: `Continuous ${conclusion.durationFormatted} session evaluated. Final conclusion saved to ${conclusion.patientName}'s past records.`,
        action: {
          label: "View Record",
          onClick: () => {
            void navigate({ to: "/patient", search: { tab: "records" } });
          },
        },
        duration: 7000,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      useSensorStore.getState().recordError("DATA_PROCESSING_ERROR", `Session evaluation failed: ${msg}`, true);
      toast.error("Could not evaluate diagnostic session", { description: msg });
    }
  };

  // Progress percentage toward the 1-minute minimum baseline (0 to 100)
  const progressPercent = Math.min(100, Math.round((sessionSeconds / 60) * 100));
  const isBaselineMet = sessionSeconds >= 60;

  // Format MM:SS for display
  const minutes = Math.floor(sessionSeconds / 60);
  const seconds = sessionSeconds % 60;
  const timerFormatted = `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;

  return (
    <>
      <section
        className={`rounded-2xl border transition-all duration-300 p-5 ${
          isDiagnosing
            ? isBaselineMet
              ? "diagnostic-card-complete"
              : "diagnostic-card-analyzing"
            : "bg-card border-border hover:shadow-md"
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Left: Status & Telemetry Timer */}
          <div className="flex items-start gap-3.5">
            <div
              className={`h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 text-xl font-bold transition-transform duration-300 ${
                isDiagnosing
                  ? isBaselineMet
                    ? "bg-status-ok-bg border border-status-ok-border text-status-ok radar-ring"
                    : "bg-status-info-bg border border-status-info-border text-status-info radar-ring"
                  : "bg-status-info-bg border border-status-info-border/60 text-status-info"
              }`}
            >
              {isDiagnosing ? (
                isBaselineMet ? (
                  <CheckCircle2 className="h-6 w-6" />
                ) : (
                  <Clock className="h-5 w-5" />
                )
              ) : (
                <Clock className="h-5 w-5" />
              )}
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold tracking-tight text-foreground">
                  Automated 1-Minute Diagnostic Telemetry &amp; Archiving
                </h3>

                {isDiagnosing && (
                  <span
                    className={`inline-flex items-center gap-1.5 text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider border ${
                      isBaselineMet
                        ? "bg-status-ok-bg text-status-ok border-status-ok-border"
                        : "bg-status-info-bg text-status-info border-status-info-border"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full animate-pulse-dot ${
                        isBaselineMet ? "bg-status-ok" : "bg-status-info"
                      }`}
                    />
                    {isBaselineMet
                      ? "Baseline Achieved (Eligible for Auto-Archive)"
                      : reacquiringContact
                        ? "Reacquiring Contact..."
                        : "Analyzing (Min 1m Required)"}
                  </span>
                )}
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                {!isDiagnosing
                  ? lastNotice ??
                    "Place your finger on the MAX30102 sensor to begin continuous diagnosis. After analyzing for a minimum of 1 minute, removing your finger automatically synthesizes all telemetry from the start, generates a clinical conclusion, and archives the record."
                  : isBaselineMet
                    ? `Continuous diagnosis active for ${timerFormatted}. You may diagnose for as long as desired. Removing your finger or clicking Finish will compile all telemetry from first to last and save to past records.`
                    : reacquiringContact
                      ? `Paused at ${timerFormatted} — place your finger gently back on the MAX30102 sensor to resume seamlessly (holding for 30s).`
                      : `Analyzing continuous baseline: ${timerFormatted} / 1:00 min elapsed (${progressPercent}%). Keep finger firmly in place.`}
              </p>
            </div>
          </div>

          {/* Right: Live Timer, Progress & Controls */}
          <div className="flex flex-col sm:flex-row items-center gap-3 self-stretch md:self-auto justify-end">
            {isDiagnosing ? (
              <div className="flex items-center gap-3 w-full sm:w-auto">
                {/* Big Timer display */}
                <div
                  className={`text-center px-3.5 py-1.5 rounded-xl bg-card/90 border shadow-xs backdrop-blur-xs ${
                    isBaselineMet ? "border-status-ok-border" : "border-status-info-border"
                  }`}
                >
                  <span className="text-[10px] uppercase font-bold text-muted-foreground block">Elapsed</span>
                  <span
                    className={`font-mono text-base font-extrabold tabular-nums ${
                      isBaselineMet ? "text-status-ok" : "text-status-info"
                    }`}
                  >
                    {timerFormatted}
                  </span>
                </div>

                {/* Actions */}
                {isBaselineMet ? (
                  <Button
                    size="sm"
                    onClick={() => finalizeAndArchive()}
                    className="gap-1.5 text-xs rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground font-semibold shadow-sm"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Finish &amp; Save Record
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      clearGraceTimer();
                      if (!isSimulatingRef.current) userCancelledRef.current = true;
                      isSimulatingRef.current = false;
                      setIsDiagnosing(false);
                      setIsSimulating(false);
                      toast.info("Session cancelled.");
                    }}
                    className="gap-1.5 text-xs rounded-xl text-muted-foreground hover:text-destructive"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Cancel
                  </Button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => startSession(true)}
                  className="gap-1.5 text-xs rounded-xl border-primary/30 text-primary hover:bg-primary/10 shadow-xs"
                  title="Simulate a 1-minute clinical diagnosis to test auto-saving without hardware"
                >
                  <Play className="h-3.5 w-3.5" />
                  Simulate 1-Min Test
                </Button>

                {lastConclusion && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setConclusionModalOpen(true)}
                    className="gap-1.5 text-xs rounded-xl text-foreground"
                  >
                    <FileCheck2 className="h-3.5 w-3.5 text-status-ok" />
                    Last Conclusion
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Live Progress Bar during Active Diagnosing */}
        {isDiagnosing && (
          <div
            className={`mt-4 pt-3 border-t space-y-1.5 ${
              isBaselineMet ? "border-status-ok-border/60" : "border-status-info-border/60"
            }`}
          >
            <div className="flex justify-between text-[11px] font-mono">
              <span className="text-muted-foreground">
                {isBaselineMet
                  ? "60s Clinical Baseline Achieved • Continuous Monitoring"
                  : `Analyzing baseline: ${sessionSeconds}s of 60s minimum`}
              </span>
              <span
                className={
                  isBaselineMet
                    ? "font-bold text-status-ok tabular-nums"
                    : "font-bold text-status-info tabular-nums"
                }
              >
                {progressPercent}%
              </span>
            </div>
            <Progress
              value={progressPercent}
              className={`h-2.5 rounded-full progress-shimmer ${
                isBaselineMet
                  ? "bg-status-ok/15 progress-ok-fill"
                  : "bg-status-info/15 progress-blue-fill"
              }`}
            />
          </div>
        )}
      </section>

      {/* ------------------------------------------------------------------- */}
      {/* Final Clinical Diagnostic Conclusion Modal                          */}
      {/* ------------------------------------------------------------------- */}
      <Dialog open={conclusionModalOpen} onOpenChange={setConclusionModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-6 bg-modal text-modal-foreground border-border">
          <DialogHeader className="border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <span className="h-8 w-8 rounded-xl bg-status-ok-bg text-status-ok border border-status-ok-border flex items-center justify-center font-bold text-base">
                🩺
              </span>
              <div>
                <DialogTitle className="text-lg font-bold text-foreground">
                  Final Clinical Diagnostic Conclusion
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Continuous Telemetry Evaluation &bull; Archived to Patient Records
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {lastConclusion && (
            <div className="space-y-5 text-sm">
              {/* Patient & Timestamp Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-muted/50 border border-border/70 text-xs">
                <div>
                  <span className="text-muted-foreground uppercase tracking-wider font-mono text-[10px] block">
                    Patient Details
                  </span>
                  <p className="font-bold text-foreground text-sm">
                    {lastConclusion.patientName}{" "}
                    <span className="font-mono text-muted-foreground font-normal text-xs">
                      ({lastConclusion.patientId})
                    </span>
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <span className="text-muted-foreground uppercase tracking-wider font-mono text-[10px] block">
                    Date &amp; Time Recorded
                  </span>
                  <p className="font-mono font-medium text-foreground">
                    {lastConclusion.formattedDateTime}
                  </p>
                </div>
              </div>

              {/* Vitals Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="p-3 rounded-xl border bg-card/60">
                  <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Heart Rate</span>
                  <p className="text-base font-extrabold text-foreground mt-0.5">
                    {lastConclusion.avgBpm > 0 ? (
                      <>
                        {lastConclusion.avgBpm}{" "}
                        <span className="text-xs font-normal text-muted-foreground">BPM</span>
                      </>
                    ) : (
                      "--"
                    )}
                  </p>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {lastConclusion.avgBpm > 0
                      ? `${lastConclusion.minBpm}–${lastConclusion.maxBpm} range`
                      : "Not recorded"}
                  </span>
                </div>

                <div className="p-3 rounded-xl border border-border bg-surface-inset">
                  <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">SpO2 Oxygen</span>
                  <p className="text-base font-extrabold text-signal-ir mt-0.5">
                    {lastConclusion.avgSpo2 > 0 ? `${lastConclusion.avgSpo2}%` : "--"}
                  </p>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {lastConclusion.avgSpo2 > 0 ? `Min ${lastConclusion.minSpo2}%` : "Not recorded"}
                  </span>
                </div>

                <div className="p-3 rounded-xl border border-border bg-surface-inset">
                  <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Body Temp</span>
                  <p className="text-base font-extrabold text-status-warn mt-0.5">
                    {lastConclusion.avgTemp > 0 ? `${lastConclusion.avgTemp}°C` : "--"}
                  </p>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {lastConclusion.avgTemp > 0 ? "Calibrated" : "Not recorded"}
                  </span>
                </div>

                <div className="p-3 rounded-xl border border-border bg-surface-inset">
                  <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Session Time</span>
                  <p className="text-base font-extrabold text-status-ok mt-0.5">
                    {lastConclusion.durationFormatted}
                  </p>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    SQI: {Math.round(lastConclusion.avgSqi * 100)}%
                  </span>
                </div>
              </div>

              {/* Diagnostic Finding Card */}
              <div className="p-4 rounded-xl border border-status-ok-border bg-status-ok-bg space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-status-ok" />
                    <span className="text-xs font-bold uppercase tracking-wider text-status-ok">
                      Primary Cardiac Rhythm
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border ${
                      lastConclusion.riskLevel === "Low"
                        ? "bg-status-ok-bg text-status-ok border-status-ok-border"
                        : "bg-status-warn-bg text-status-warn border-status-warn-border"
                    }`}
                  >
                    {lastConclusion.riskLevel} Risk
                  </span>
                </div>
                <p className="text-base font-bold text-foreground">
                  {lastConclusion.primaryRhythm}
                </p>
                <p className="text-xs text-muted-foreground">
                  Deep Learning 1D-CNN Model Classification:{" "}
                  <strong className="text-foreground">{lastConclusion.dlDiagnosis}</strong> ({lastConclusion.dlConfidence}% confidence)
                </p>
              </div>

              {/* Full Clinical Conclusion Text */}
              <div className="space-y-1.5 p-4 rounded-xl border bg-card/80">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  Full Narrative Telemetry Synthesis
                </h4>
                <p className="text-xs leading-relaxed text-foreground">
                  {lastConclusion.fullConclusionText}
                </p>
              </div>

              {/* Physician Recommendations */}
              <div className="space-y-2 p-4 rounded-xl border bg-muted/30">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Clinical Recommendations
                </h4>
                <ul className="text-xs space-y-1 text-muted-foreground">
                  {lastConclusion.recommendations.map((rec, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-status-ok font-bold">•</span>
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Actions Footer */}
              <div className="pt-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-xs text-status-ok font-medium">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Successfully archived to Patient Past Records ({lastConclusion.recordId})</span>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setConclusionModalOpen(false)}
                    className="text-xs rounded-xl"
                  >
                    Dismiss
                  </Button>
                  <Button
                    size="sm"
                    asChild
                    className="text-xs rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground font-semibold gap-1.5 shadow-sm"
                  >
                    <Link to="/patient" search={{ tab: "records" }}>
                      View in Past Records
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Generates synthetic calibrated Lead-II rhythm for testing when no hardware is attached.
 */
function generateSyntheticLeadII(): number[] {
  const samples: number[] = [];
  for (let i = 0; i < 500; i++) {
    const phase = (i % 80) / 80;
    let v = 512;
    // P wave
    if (phase > 0.1 && phase < 0.2) v += Math.sin(((phase - 0.1) / 0.1) * Math.PI) * 40;
    // QRS complex
    if (phase > 0.35 && phase < 0.38) v -= 30; // Q
    if (phase >= 0.38 && phase < 0.42) v += 220; // R
    if (phase >= 0.42 && phase < 0.45) v -= 60; // S
    // T wave
    if (phase > 0.6 && phase < 0.75) v += Math.sin(((phase - 0.6) / 0.15) * Math.PI) * 70;
    // Baseline noise
    v += (Math.random() - 0.5) * 6;
    samples.push(Math.round(v));
  }
  return samples;
}
