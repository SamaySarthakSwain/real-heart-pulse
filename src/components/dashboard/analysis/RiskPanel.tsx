import { useEffect, useMemo, useState } from "react";
import { buffers, useSensorStore } from "@/store/sensorStore";
import { usePatientStore } from "@/store/patientStore";
import { analyseRisk, type ConditionRisk } from "@/services/analysis/heartRisk";
import { StatusPill, type PillTone } from "@/components/dashboard/StatusPill";
import { runEdgeOfflineDiagnostics, runEdgeOnnxDiagnostics } from "@/services/analysis/edgeOfflineEngine";
import { getMlApiBaseUrl, fetchJsonWithTimeout, withPromiseTimeout } from "@/lib/apiConfig";

const bandTone: Record<ConditionRisk["band"], PillTone> = {
  low: "ok",
  moderate: "warn",
  elevated: "warn",
  high: "error",
};

const barColor: Record<ConditionRisk["band"], string> = {
  low: "bg-status-ok",
  moderate: "bg-status-warn",
  elevated: "bg-status-warn",
  high: "bg-destructive",
};

function num(value: number | null, digits = 0, unit = "") {
  return value === null || !Number.isFinite(value) ? "--" : `${value.toFixed(digits)}${unit}`;
}

interface DLAnalysisResult {
  isOfflineFallback?: boolean;
  status?: string;
  model_architecture?: string;
  primary_diagnosis: string;
  confidence?: number;
  primary_confidence?: number;
  detailed_analysis: {
    class: string;
    description: string;
    probability: number;
    optimal_operating_threshold?: number;
    mondrian_95_cutoff?: number;
    detected?: boolean;
  }[];
  sqi_assessment?: {
    overall_sqi: number;
    decision: string;
    message: string;
    ppg_optical_ml?: {
      abnormal_rate_prob: number;
      irregular_pulse_rhythm_prob: number;
      clean_optical_ppg_prob: number;
    };
  };
  arrhythmia_scan?: {
    status: string;
    beats_analyzed?: number;
    class_counts?: Record<string, number>;
    ectopic_burden_pct?: number;
    ventricular_pvc_detected?: boolean;
    supraventricular_pac_detected?: boolean;
  };
  conformal_uncertainty?: {
    confidence_guarantee: string;
    certainty_level: string;
    prediction_set_size: number;
    clinical_advice: string;
  };
}

export function RiskPanel() {
  const connectionState = useSensorStore((s) => s.connectionState);
  const [tick, setTick] = useState(0);
  const [dlAnalysis, setDlAnalysis] = useState<DLAnalysisResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    let controller: AbortController | null = null;
    let consecutiveFailures = 0;
    let nextBackendRetryAt = 0;

    const runFallback = async (rawWindow: number[], trueFs: number) => {
      try {
        const fallback = await withPromiseTimeout(
          runEdgeOnnxDiagnostics(rawWindow, trueFs),
          10000,
          "Edge ONNX diagnostics",
        );
        if (!cancelled) {
          setDlAnalysis(fallback);
          useSensorStore.getState().setAiDiagnosisResult(fallback);
        }
      } catch {
        if (!cancelled) {
          const syncFallback = runEdgeOfflineDiagnostics(rawWindow, trueFs);
          setDlAnalysis(syncFallback);
          useSensorStore.getState().setAiDiagnosisResult(syncFallback);
        }
      }
    };

    const id = window.setInterval(async () => {
      setTick((n) => n + 1);
      if (inFlight) return;

      const sensorState = useSensorStore.getState();
      if (sensorState.ecgLeadOff) {
        if (!cancelled) {
          setDlAnalysis((prev) => (prev === null ? prev : null));
        }
        return;
      }
      const ecgValues = buffers.ecg.toArray();
      if (ecgValues.length <= 200) {
        if (!cancelled) {
          setDlAnalysis((prev) => (prev === null ? prev : null));
        }
        return;
      }

      inFlight = true;
      controller = new AbortController();
      const trueFs = sensorState.ecgSampleRate > 5 ? sensorState.ecgSampleRate : 100;
      const winLen = Math.min(ecgValues.length, Math.max(500, Math.round(trueFs * 10)));
      const rawWindow = ecgValues.slice(-winLen);
      const ppgValues = buffers.ppgIR
        .toArray()
        .slice(-Math.min(2000, Math.round(Math.max(100, sensorState.ppgSampleRate || 100) * 10)));
      const currentPatient = usePatientStore.getState().getCurrentPatient();
      const liveSpo2 = sensorState.spo2;
      const patientMeta = currentPatient
        ? {
            age: currentPatient.profileData?.age ?? currentPatient.age,
            sex: currentPatient.profileData?.gender ?? currentPatient.gender,
            height: currentPatient.profileData?.heightCm,
            weight: currentPatient.profileData?.weightKg,
          }
        : undefined;

      try {
        if (Date.now() < nextBackendRetryAt) {
          await runFallback(rawWindow, trueFs);
          return;
        }

        const resp = await fetchJsonWithTimeout<Record<string, any>>(
          `${getMlApiBaseUrl()}/predict/ecg`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            timeoutMs: 6000,
            body: JSON.stringify({
              signals: [rawWindow],
              ppg_signal: ppgValues.length >= 100 ? ppgValues : undefined,
              sampling_hz: trueFs,
              patient_metadata: patientMeta,
              patient_id: currentPatient?.id || "PT-10492",
              reported_spo2: liveSpo2 ?? undefined,
            }),
          },
        );
        if (cancelled) return;
        if (resp.ok && resp.data) {
          consecutiveFailures = 0;
          nextBackendRetryAt = 0;
          const raw = resp.data;
          const conf = typeof raw["confidence"] === "number" ? raw["confidence"] : undefined;
          const pConf = typeof raw["primary_confidence"] === "number" ? raw["primary_confidence"] : undefined;
          const msg = typeof raw["message"] === "string" ? raw["message"] : undefined;
          const normalized: DLAnalysisResult = {
            ...(raw as DLAnalysisResult),
            confidence: conf ?? pConf ?? 0,
            primary_confidence: pConf ?? conf ?? 0,
          };
          if (normalized.status === "SIGNAL_QUALITY_REJECTED") {
            setDlAnalysis({
              ...normalized,
              primary_diagnosis: msg || "Signal Quality Rejected (Noisy / Leads Detached)",
              confidence: 0,
              primary_confidence: 0,
              detailed_analysis: [],
            });
            useSensorStore.getState().setAiDiagnosisResult(normalized);
            return;
          }
          if (normalized.detailed_analysis?.length) {
            setDlAnalysis(normalized);
            useSensorStore.getState().setAiDiagnosisResult(normalized);
            return;
          }
        }
        consecutiveFailures += 1;
        nextBackendRetryAt = Date.now() + Math.min(60_000, 10_000 * consecutiveFailures);
        await runFallback(rawWindow, trueFs);
      } catch {
        consecutiveFailures += 1;
        nextBackendRetryAt = Date.now() + Math.min(60_000, 10_000 * consecutiveFailures);
        if (!cancelled) {
          await runFallback(rawWindow, trueFs);
        }
      } finally {
        controller = null;
        inFlight = false;
      }
    }, 2000);
    return () => {
      cancelled = true;
      controller?.abort();
      window.clearInterval(id);
    };
  }, []);

  const analysis = useMemo(
    () =>
      analyseRisk({
        ecgValues: buffers.ecg.toArray(),
        ecgTimes: buffers.ecg.timeArray(),
        bpmValues: buffers.bpm.toArray(),
        spo2Values: buffers.spo2.toArray(),
        temperatureValues: buffers.temperature.toArray(),
        motionValues: buffers.motion.toArray(),
      }),
    // Recomputed on the 2s timer only (never per-packet) to avoid main-thread freezes.
    [tick],
  );

  const { ecg } = analysis;

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-border bg-card p-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Heart disease risk estimation</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Computed live from real ECG, PPG, SpO₂, LM35 temperature and BMI323 motion data only.
            </p>
          </div>
          <StatusPill tone={analysis.hasEnoughData ? "ok" : "idle"}>
            {analysis.hasEnoughData ? `CONFIDENCE ${analysis.confidence}%` : "NO ANALYSIS"}
          </StatusPill>
        </header>

        {!analysis.hasEnoughData ? (
          <p className="mt-3 rounded-lg border border-border bg-background p-3 font-mono text-xs text-muted-foreground">
            {connectionState === "CONNECTED"
              ? analysis.reason
              : "ESP32 disconnected — no physiological data to analyse."}
          </p>
        ) : (
          <div className="space-y-6 mt-4">
            {dlAnalysis && (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-2 opacity-20">
                  <span className="text-4xl font-bold">AI</span>
                </div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs font-bold text-primary tracking-widest uppercase">
                    {dlAnalysis.isOfflineFallback
                      ? "Edge Offline Diagnostics (Browser Engine)"
                      : "SE-ResNet-1D + BiGRU (Hospital-Grade DL)"}
                  </h3>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded font-mono font-semibold ${
                      dlAnalysis.isOfflineFallback
                        ? "bg-status-warn-bg text-status-warn border border-status-warn-border"
                        : "bg-status-ok-bg text-status-ok border border-status-ok-border"
                    }`}
                  >
                    {dlAnalysis.isOfflineFallback ? "OFFLINE EDGE" : "SOTA CONNECTED"}
                  </span>
                </div>

                <div className="mb-4 flex items-center justify-between gap-2 bg-background rounded-lg p-3 border border-border">
                  <span className="font-semibold text-base sm:text-lg">{dlAnalysis.primary_diagnosis}</span>
                  <StatusPill
                    tone={
                      dlAnalysis.status === "SIGNAL_QUALITY_REJECTED" ||
                      dlAnalysis.sqi_assessment?.decision === "SIGNAL_QUALITY_REJECTED"
                        ? "error"
                        : "ok"
                    }
                  >
                    CONFIDENCE {(((dlAnalysis.confidence ?? dlAnalysis.primary_confidence ?? 0) * 100)).toFixed(1)}%
                  </StatusPill>
                </div>

                {(dlAnalysis.conformal_uncertainty || dlAnalysis.arrhythmia_scan?.status === "ANALYSIS_COMPLETE" || dlAnalysis.sqi_assessment?.ppg_optical_ml) && (
                  <div className="mb-4 flex flex-wrap gap-2 text-[11px] font-mono">
                    {dlAnalysis.conformal_uncertainty && (
                      <span className="px-2 py-0.5 rounded bg-background border border-border">
                        95% Conformal: {dlAnalysis.conformal_uncertainty.certainty_level}
                      </span>
                    )}
                    {dlAnalysis.arrhythmia_scan?.status === "ANALYSIS_COMPLETE" && (
                      <span className="px-2 py-0.5 rounded bg-background border border-border">
                        Beats: N={dlAnalysis.arrhythmia_scan.class_counts?.["Normal"] ?? 0} · PAC={dlAnalysis.arrhythmia_scan.class_counts?.["Supraventricular_PAC"] ?? 0} · PVC={dlAnalysis.arrhythmia_scan.class_counts?.["Ventricular_PVC"] ?? 0}
                      </span>
                    )}
                    {dlAnalysis.sqi_assessment?.ppg_optical_ml && (
                      <span className="px-2 py-0.5 rounded bg-background border border-border">
                        Optical PPG Irreg: {(dlAnalysis.sqi_assessment.ppg_optical_ml.irregular_pulse_rhythm_prob * 100).toFixed(0)}%
                      </span>
                    )}
                  </div>
                )}

                <ul className="space-y-3">
                  {[...dlAnalysis.detailed_analysis]
                    .sort((a, b) => b.probability - a.probability)
                    .map((c) => {
                      const th = c.optimal_operating_threshold ?? 0.5;
                      const isPositive = c.detected ?? (c.probability >= th);
                      return (
                        <li key={c.class} className="rounded-lg border border-border/50 bg-background/50 p-2.5">
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-xs tracking-wider px-1.5 py-0.5 rounded bg-muted font-mono">
                                {c.class}
                              </span>
                              <span className="font-medium text-xs sm:text-sm">{c.description}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-mono text-muted-foreground">
                                Thresh: {(th * 100).toFixed(0)}%
                              </span>
                              <span className="font-mono tabular-nums text-xs sm:text-sm font-bold">
                                {(c.probability * 100).toFixed(1)}%
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold ${
                                  isPositive && c.class !== "NORM"
                                    ? "bg-status-critical-bg text-status-critical border border-status-critical-border"
                                    : "bg-status-ok-bg text-status-ok border border-status-ok-border"
                                }`}
                              >
                                {isPositive && c.class !== "NORM" ? "DETECTED" : "NORMAL"}
                              </span>
                            </div>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className={`h-full rounded-full ${
                                isPositive && c.class !== "NORM" ? "bg-destructive" : "bg-primary"
                              }`}
                              style={{ width: `${Math.min(100, c.probability * 100)}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                </ul>
              </div>
            )}

            <div className="pt-4 border-t border-border">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase mb-3">
                Local Heuristic Fallback
              </h3>
              <ul className="space-y-4">
                {analysis.conditions.map((c) => (
                  <li key={c.id}>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium">{c.name}</span>
                      <span className="flex items-center gap-2">
                        <span className="font-mono text-sm tabular-nums">
                          {c.probability.toFixed(1)}%
                        </span>
                        <StatusPill tone={bandTone[c.band]}>{c.band.toUpperCase()}</StatusPill>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${barColor[c.band]}`}
                        style={{ width: `${Math.min(100, c.probability)}%` }}
                      />
                    </div>
                    {c.contributions.length > 0 && (
                      <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-muted-foreground">
                        {c.contributions.slice(0, 3).map((f) => (
                          <li key={f.label}>
                            {f.direction === "raises" ? "▲" : "▼"} {f.label}: {f.value}
                          </li>
                        ))}
                      </ul>
                    )}
                    {c.missing.length > 0 && (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Not measured yet: {c.missing.join(", ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">Extracted signal features (real measurements)</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 font-mono text-xs sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Analysis window", `${analysis.windowSeconds.toFixed(1)} s`],
            ["ECG sampling", num(ecg.samplingHz, 0, " Hz")],
            ["Detected beats", String(ecg.beatCount)],
            ["ECG heart rate", num(ecg.heartRate, 0, " bpm")],
            ["SDNN", num(ecg.sdnn, 0, " ms")],
            ["RMSSD", num(ecg.rmssd, 0, " ms")],
            ["pNN50", ecg.pnn50 === null ? "--" : `${(ecg.pnn50 * 100).toFixed(0)} %`],
            [
              "RR irregularity",
              ecg.irregularity === null ? "--" : `${(ecg.irregularity * 100).toFixed(0)} %`,
            ],
            ["QRS amplitude", num(ecg.qrsAmplitude, 0, " counts")],
            ["QRS duration", num(ecg.qrsDuration, 0, " ms")],
            [
              "ST deviation",
              ecg.stDeviation === null ? "--" : `${(ecg.stDeviation * 100).toFixed(1)} % of R`,
            ],
            ["QT Interval", num(ecg.qtIntervalMs, 0, " ms")],
            ["QTc (Bazett)", num(ecg.qtcBazettMs, 0, " ms")],
            ["QTc (Fridericia)", num(ecg.qtcFridericiaMs, 0, " ms")],
            ["PR Interval", num(ecg.prIntervalMs, 0, " ms")],
            ["Baevsky Stress Index", num(ecg.stressIndex, 1, " SI")],
            ["Mean SpO₂", num(analysis.spo2.mean, 1, " %")],
            ["Mean BPM (firmware)", num(analysis.bpm.mean, 0, " bpm")],
            ["Mean temperature", num(analysis.temperature.mean, 1, " °C")],
            ["Motion (|a|)", num(analysis.motion.mean, 2, " g")],
            [
              "Subject state",
              analysis.restingLikely === null
                ? "--"
                : analysis.restingLikely
                  ? "AT REST"
                  : "MOVING",
            ],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 border-b border-border/60 py-1">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">How this estimate is produced</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          <li>
            R peaks are detected with a Pan-Tompkins style pipeline (derivative → squaring → 120 ms
            integration → adaptive threshold) on the raw AD8232 stream.
          </li>
          <li>
            Each condition uses an interpretable logistic model over those features. Weights come
            from published clinical thresholds — ST deviation for ischemia, QRS low voltage for
            amyloidosis, QRS widening and RR irregularity for fibrosis, resting tachycardia with
            desaturation for heart failure.
          </li>
          <li>
            A feature that has not been measured is reported as missing and simply left out of the
            score — it is never replaced by an assumed value.
          </li>
          <li>
            Single-lead ECG plus PPG cannot diagnose these diseases. Treat every percentage as a
            screening signal for follow-up with a clinician, not a diagnosis.
          </li>
        </ul>
      </section>
    </div>
  );
}
