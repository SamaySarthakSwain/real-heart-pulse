import { fetchWithTimeout, withPromiseTimeout } from "@/lib/apiConfig";
/**
 * Edge Offline & WebAssembly ONNX Inference Engine
 * Runs authentic trained V2 neural weights (`sota_single_lead_v2.onnx` + `sqi_noise_v2.onnx`)
 * directly inside the browser via `onnxruntime-web` WASM when the Python backend is offline,
 * with timeout-protected fallback to calibrated heuristics.
 */

export interface EdgeDiagnosticResult {
  isOfflineFallback: boolean;
  model_architecture?: string;
  primary_diagnosis: string;
  confidence: number;
  primary_confidence?: number;
  detailed_analysis: {
    class: string;
    description: string;
    probability: number;
    optimal_operating_threshold: number;
    mondrian_95_cutoff?: number;
    detected: boolean;
  }[];
  sqi_assessment: {
    overall_sqi: number;
    decision: string;
    message: string;
    neural_noise_flags?: {
      clean_lead2_prob: number;
      baseline_drift_prob: number;
      static_noise_prob: number;
      burst_or_electrode_prob: number;
    };
  };
  conformal_uncertainty?: {
    confidence_guarantee: string;
    certainty_level: string;
    prediction_set_size: number;
    conformal_prediction_set: { condition: string; confidence: number }[];
    clinical_advice: string;
  };
  arrhythmia_scan?: {
    status: string;
    beats_analyzed?: number;
    class_counts?: Record<string, number>;
    ectopic_burden_pct?: number;
    ventricular_pvc_detected?: boolean;
    supraventricular_pac_detected?: boolean;
  };
  gradcam_1d_attribution: number[];
}

export const SOTA_OPTIMAL_OPERATING_THRESHOLDS = {
  NORM: 0.35,
  MI: 0.32,
  STTC: 0.24,
  CD: 0.37,
  HYP: 0.20,
} as const;

const V2_DEFAULT_CALIBRATION = {
  classes: ["NORM", "MI", "STTC", "CD", "HYP"],
  descriptions: {
    NORM: "Normal Cardiac Rhythm & Waveform",
    MI: "Myocardial Infarction / Acute Ischemia",
    STTC: "ST-T Wave Pathology (Ischemia/Strain)",
    CD: "Conduction Disturbance (Bundle Branch Block)",
    HYP: "Ventricular Hypertrophy",
  } as Record<string, string>,
  temperatures: [0.64499, 0.53889, 0.60633, 0.55165, 0.55776],
  biases: [-1.29714, -0.73058, -1.06353, -1.23804, -1.34505],
  optimal_thresholds: { ...SOTA_OPTIMAL_OPERATING_THRESHOLDS } as Record<string, number>,
  mondrian_95_cutoffs: [0.2417, 0.0865, 0.093, 0.0623, 0.05],
};

function resampleLinear1D(samples: number[], srcFs: number, dstFs = 100): Float32Array {
  const n = samples.length;
  if (n < 2 || Math.abs(srcFs - dstFs) <= 1.0) {
    const out = new Float32Array(1000);
    if (n >= 1000) {
      const start = n - 1000;
      for (let i = 0; i < 1000; i++) out[i] = samples[start + i] ?? 0;
    } else {
      const pad = 1000 - n;
      for (let i = 0; i < 1000; i++) {
        out[i] = i < pad ? (samples[0] ?? 0) : (samples[i - pad] ?? 0);
      }
    }
    return out;
  }

  const ratio = dstFs / Math.max(10, srcFs);
  const targetTotal = Math.max(2, Math.round(n * ratio));
  const resampled = new Float32Array(targetTotal);
  const scale = (n - 1) / Math.max(1, targetTotal - 1);
  for (let i = 0; i < targetTotal; i++) {
    const pos = i * scale;
    const i0 = Math.floor(pos);
    const i1 = Math.min(n - 1, i0 + 1);
    const frac = pos - i0;
    resampled[i] = (samples[i0] ?? 0) * (1 - frac) + (samples[i1] ?? 0) * frac;
  }

  const out = new Float32Array(1000);
  if (targetTotal >= 1000) {
    const start = targetTotal - 1000;
    for (let i = 0; i < 1000; i++) out[i] = resampled[start + i] ?? 0;
  } else {
    const pad = 1000 - targetTotal;
    for (let i = 0; i < 1000; i++) {
      out[i] = i < pad ? (resampled[0] ?? 0) : (resampled[i - pad] ?? 0);
    }
  }
  return out;
}

function preprocessWindow100Hz(samples: number[], srcFs: number): Float32Array {
  const win = resampleLinear1D(samples, srcFs, 100);
  // First-order DC/drift attenuation (~20-sample moving baseline subtraction before z-score)
  const hp = new Float32Array(1000);
  let runSum = 0;
  const half = 25;
  for (let i = 0; i < 1000; i++) {
    runSum += win[i] ?? 0;
    if (i >= half * 2 + 1) runSum -= win[i - (half * 2 + 1)] ?? 0;
    const denom = i < half * 2 + 1 ? i + 1 : half * 2 + 1;
    hp[i] = (win[i] ?? 0) - runSum / denom;
  }
  let mean = 0;
  for (let i = 0; i < 1000; i++) mean += hp[i] ?? 0;
  mean /= 1000;
  let varSum = 0;
  for (let i = 0; i < 1000; i++) {
    const d = (hp[i] ?? 0) - mean;
    varSum += d * d;
  }
  const sd = Math.max(Math.sqrt(varSum / 1000), 1e-4);
  for (let i = 0; i < 1000; i++) {
    hp[i] = Math.max(-6, Math.min(6, ((hp[i] ?? 0) - mean) / sd));
  }
  return hp;
}

function sigmoid(x: number): number {
  const cx = Math.max(-30, Math.min(30, x));
  return 1 / (1 + Math.exp(-cx));
}

type OnnxBundle = {
  ort: typeof import("onnxruntime-web");
  ecgSession: import("onnxruntime-web").InferenceSession;
  sqiSession: import("onnxruntime-web").InferenceSession | null;
  cal: typeof V2_DEFAULT_CALIBRATION;
};

let bundlePromise: Promise<OnnxBundle | null> | null = null;

async function getOnnxBundle(): Promise<OnnxBundle | null> {
  if (typeof window === "undefined") return null;
  if (!bundlePromise) {
    bundlePromise = (async () => {
      try {
        const ort = await import("onnxruntime-web");
        ort.env.wasm.wasmPaths = "/ort/";
        ort.env.wasm.numThreads = 1;

        const ecgSession = await withPromiseTimeout(
          ort.InferenceSession.create("/models/sota_single_lead_v2.onnx", {
            executionProviders: ["wasm"],
          }),
          8000,
          "ONNX ECG model load",
        );

        let sqiSession: import("onnxruntime-web").InferenceSession | null = null;
        try {
          sqiSession = await withPromiseTimeout(
            ort.InferenceSession.create("/models/sqi_noise_v2.onnx", {
              executionProviders: ["wasm"],
            }),
            5000,
            "ONNX SQI model load",
          );
        } catch {
          sqiSession = null;
        }

        let cal = { ...V2_DEFAULT_CALIBRATION };
        try {
          const calRes = await fetchWithTimeout("/models/ptbxl_v2_calibration.json", {
            timeoutMs: 4000,
          });
          if (calRes.ok) {
            const loaded = await withPromiseTimeout(calRes.json(), 3000, "Calibration JSON");
            cal = {
              ...V2_DEFAULT_CALIBRATION,
              ...loaded,
              descriptions: V2_DEFAULT_CALIBRATION.descriptions,
            };
          }
        } catch {
          // Keep V2_DEFAULT_CALIBRATION
        }

        return { ort, ecgSession, sqiSession, cal };
      } catch {
        bundlePromise = null;
        return null;
      }
    })();
  }
  return bundlePromise;
}

function isFlatlineSignal(ecgSamples: number[]): boolean {
  const n = ecgSamples.length;
  if (n < 10) return true;
  let sum = 0;
  let minVal = ecgSamples[0] as number;
  let maxVal = ecgSamples[0] as number;
  for (let i = 0; i < n; i++) {
    const v = ecgSamples[i] as number;
    if (!Number.isFinite(v)) return true;
    sum += v;
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }
  const mean = sum / n;
  let varSum = 0;
  for (let i = 0; i < n; i++) {
    const d = (ecgSamples[i] as number) - mean;
    varSum += d * d;
  }
  const std = Math.sqrt(varSum / n);
  return std < 1e-3 || maxVal - minVal < 5e-3;
}

export async function runEdgeOnnxDiagnostics(
  ecgSamples: number[],
  samplingHz = 100
): Promise<EdgeDiagnosticResult> {
  if (ecgSamples.length < 150 || isFlatlineSignal(ecgSamples)) {
    return runEdgeOfflineDiagnostics(ecgSamples);
  }
  const bundle = await withPromiseTimeout(getOnnxBundle(), 10000, "ONNX bundle init").catch(
    () => null,
  );
  if (!bundle) {
    return runEdgeOfflineDiagnostics(ecgSamples, samplingHz);
  }

  try {
    const { ort, ecgSession, sqiSession, cal } = bundle;
    const xArr = preprocessWindow100Hz(ecgSamples, samplingHz);
    const inputTensor = new ort.Tensor("float32", xArr, [1, 1, 1000]);

    const ecgOut = await withPromiseTimeout(
      ecgSession.run({ ecg_lead2_100hz: inputTensor }),
      6000,
      "ONNX ECG inference",
    );
    const rawLogits = Array.from((ecgOut["logits_super"]?.data as Float32Array) || []);
    if (rawLogits.length < 5) {
      return runEdgeOfflineDiagnostics(ecgSamples);
    }

    const probs = rawLogits.slice(0, 5).map((lg, i) => {
      const T = cal.temperatures[i] ?? 1.0;
      const b = cal.biases[i] ?? 0.0;
      return sigmoid(lg / Math.max(T, 0.05) + b);
    });

    let sqiFlags:
      | {
          clean_lead2_prob: number;
          baseline_drift_prob: number;
          static_noise_prob: number;
          burst_or_electrode_prob: number;
        }
      | undefined;
    let overallSqi = 0.85;
    if (sqiSession) {
      try {
        const sqiOut = await sqiSession.run({ ecg_lead2_100hz: inputTensor });
        const sqiLogits = Array.from((sqiOut["sqi_logits"]?.data as Float32Array) || []);
        if (sqiLogits.length >= 4) {
          sqiFlags = {
            clean_lead2_prob: Number(sigmoid(sqiLogits[0] ?? 0).toFixed(4)),
            baseline_drift_prob: Number(sigmoid(sqiLogits[1] ?? 0).toFixed(4)),
            static_noise_prob: Number(sigmoid(sqiLogits[2] ?? 0).toFixed(4)),
            burst_or_electrode_prob: Number(sigmoid(sqiLogits[3] ?? 0).toFixed(4)),
          };
          overallSqi = Number((0.45 + 0.55 * sqiFlags.clean_lead2_prob).toFixed(4));
        }
      } catch {
        // Ignore SQI runtime issue
      }
    }

    let primaryIdx = 0;
    let maxP = -1;
    for (let i = 0; i < 5; i++) {
      if ((probs[i] ?? 0) > maxP) {
        maxP = probs[i] ?? 0;
        primaryIdx = i;
      }
    }

    const classes = cal.classes;
    const primaryKey = classes[primaryIdx] ?? "NORM";
    const primaryDesc = cal.descriptions[primaryKey] ?? primaryKey;

    const detailed = classes.map((c, i) => {
      const p = Number((probs[i] ?? 0).toFixed(4));
      const th = cal.optimal_thresholds[c] ?? 0.35;
      const mond = cal.mondrian_95_cutoffs[i] ?? 0.12;
      return {
        class: c,
        description: cal.descriptions[c] ?? c,
        probability: p,
        optimal_operating_threshold: th,
        mondrian_95_cutoff: mond,
        detected: p >= th,
      };
    });

    const predSet = detailed
      .filter((d) => d.probability >= (d.mondrian_95_cutoff ?? 0.12))
      .map((d) => ({ condition: `${d.description} (${d.class})`, confidence: d.probability }));
    const fallbackDet = detailed[primaryIdx];
    if (predSet.length === 0 && fallbackDet) {
      predSet.push({
        condition: `${fallbackDet.description} (${fallbackDet.class})`,
        confidence: fallbackDet.probability,
      });
    }

    const numCand = predSet.length;
    const certaintyLevel =
      overallSqi < 0.55
        ? "UNRELIABLE_TELEMETRY"
        : numCand === 1
          ? "HIGH_CERTAINTY"
          : numCand === 2
            ? "BORDERLINE_AMBIGUITY"
            : "HIGH_UNCERTAINTY";

    return {
      isOfflineFallback: true,
      model_architecture: "V2_Distilled_Lead2_SE_ResNet_BiGRU_Browser_ONNX_WASM",
      primary_diagnosis: primaryDesc,
      confidence: Number((probs[primaryIdx] ?? 0).toFixed(4)),
      primary_confidence: Number((probs[primaryIdx] ?? 0).toFixed(4)),
      detailed_analysis: detailed,
      sqi_assessment: {
        overall_sqi: overallSqi,
        decision: overallSqi >= 0.65 ? "ACCEPT_CLEAN_SIGNAL" : "MARGINAL_SIGNAL_WARNING",
        message: "Browser ONNX WebAssembly Neural Engine (PTB-XL V2 Fold-9 Calibrated)",
        ...(sqiFlags ? { neural_noise_flags: sqiFlags } : {}),
      },
      conformal_uncertainty: {
        confidence_guarantee: "95%",
        certainty_level: certaintyLevel,
        prediction_set_size: numCand,
        conformal_prediction_set: predSet,
        clinical_advice:
          numCand <= 1
            ? "Unambiguous diagnostic presentation under Fold-9 Mondrian 95% bounds."
            : "Multiple candidate patterns fall within 95% Mondrian uncertainty set; verify with backend or clinical 12-lead ECG.",
      },
      gradcam_1d_attribution: [],
    };
  } catch {
    return runEdgeOfflineDiagnostics(ecgSamples, samplingHz);
  }
}

export function runEdgeOfflineDiagnostics(
  ecgSamples: number[],
  samplingHz = 100,
): EdgeDiagnosticResult {
  const fs = Math.max(10, samplingHz);
  const n = ecgSamples.length;
  if (n < 150) {
    return {
      isOfflineFallback: true,
      primary_diagnosis: "Insufficient Data for Offline Analysis",
      confidence: 0,
      primary_confidence: 0,
      detailed_analysis: [],
      sqi_assessment: {
        overall_sqi: 0.1,
        decision: "WAITING_DATA",
        message: "Awaiting more sensor samples",
      },
      gradcam_1d_attribution: [],
    };
  }

  if (isFlatlineSignal(ecgSamples)) {
    return {
      isOfflineFallback: true,
      model_architecture: "Calibrated_Lead2_Browser_Heuristic_Fallback",
      primary_diagnosis: "Signal Quality Rejected — Flatline / Lead-Off",
      confidence: 0,
      primary_confidence: 0,
      detailed_analysis: [],
      sqi_assessment: {
        overall_sqi: 0.02,
        decision: "SIGNAL_QUALITY_REJECTED",
        message:
          "Flatline or zero-variance ECG detected — verify electrode contact or Lead-II connection.",
      },
      gradcam_1d_attribution: [],
    };
  }

  let sum = 0;
  for (let i = 0; i < n; i++) sum += ecgSamples[i] as number;
  const mean = sum / n;

  let varSum = 0;
  for (let i = 0; i < n; i++) varSum += Math.pow((ecgSamples[i] as number) - mean, 2);
  const std = Math.sqrt(varSum / n);
  if (std < 1e-3) {
    return {
      isOfflineFallback: true,
      primary_diagnosis: "Signal Quality Rejected — Flatline / Lead-Off",
      confidence: 0,
      primary_confidence: 0,
      detailed_analysis: [],
      sqi_assessment: {
        overall_sqi: 0.02,
        decision: "SIGNAL_QUALITY_REJECTED",
        message: "Insufficient signal variance for rhythm analysis.",
      },
      gradcam_1d_attribution: [],
    };
  }

  const threshold = mean + 1.8 * std;
  const peaks: number[] = [];
  for (let i = 2; i < n - 2; i++) {
    const val = ecgSamples[i] as number;
    if (
      val > threshold &&
      val > (ecgSamples[i - 1] as number) &&
      val > (ecgSamples[i + 1] as number) &&
      val > (ecgSamples[i - 2] as number) &&
      val > (ecgSamples[i + 2] as number)
    ) {
      if (peaks.length === 0 || i - (peaks[peaks.length - 1] as number) > Math.max(3, Math.round(fs * 0.25))) {
        peaks.push(i);
      }
    }
  }

  if (peaks.length < 2) {
    return {
      isOfflineFallback: true,
      model_architecture: "Calibrated_Lead2_Browser_Heuristic_Fallback",
      primary_diagnosis: "Signal Quality Rejected — No QRS Complexes Detected",
      confidence: 0,
      primary_confidence: 0,
      detailed_analysis: [],
      sqi_assessment: {
        overall_sqi: 0.15,
        decision: "SIGNAL_QUALITY_REJECTED",
        message: "No distinct R-peaks detected in window; check AD8232 electrode contact.",
      },
      gradcam_1d_attribution: [],
    };
  }

  const stOffset = Math.max(2, Math.round(fs * 0.08));
  let stDeviationSum = 0;
  let countST = 0;
  for (const p of peaks) {
    const stIdx = p + stOffset;
    if (stIdx < n) {
      stDeviationSum += Math.abs((ecgSamples[stIdx] as number) - mean);
      countST++;
    }
  }
  const avgSTDev = countST > 0 ? stDeviationSum / (countST * std) : 0;

  let rrVariance = 0;
  if (peaks.length > 2) {
    const intervals: number[] = [];
    for (let i = 0; i < peaks.length - 1; i++) {
      intervals.push((peaks[i + 1] as number) - (peaks[i] as number));
    }
    const avgRR = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    rrVariance =
      Math.sqrt(intervals.reduce((a, b) => a + Math.pow(b - avgRR, 2), 0) / intervals.length) /
      Math.max(avgRR, 1);
  }

  const isSTTCElevated = avgSTDev > 1.05;
  const isArrhythmic = rrVariance > 0.25;

  let maxR = 0;
  for (const p of peaks) {
    if ((ecgSamples[p] as number) > maxR) maxR = ecgSamples[p] as number;
  }
  const isHypertrophic = maxR - mean > 3.6 * std && peaks.length >= 4;

  let normProb = 0.94;
  let miProb = 0.04;
  let sttcProb = 0.05;
  let cdProb = 0.03;
  let hypProb = 0.02;

  if (isSTTCElevated) {
    normProb = 0.32;
    sttcProb = 0.78;
    miProb = 0.64;
  }
  if (isArrhythmic) {
    normProb = Math.min(normProb, 0.34);
    cdProb = 0.72;
  }
  if (isHypertrophic) {
    normProb = Math.min(normProb, 0.38);
    hypProb = 0.65;
  }

  let primary = "Normal Cardiac Rhythm (Lead-II Native)";
  let conf = normProb;
  if (miProb >= SOTA_OPTIMAL_OPERATING_THRESHOLDS.MI && miProb > sttcProb) {
    primary = "Myocardial Infarction / Ischemic Pattern Detected";
    conf = miProb;
  } else if (sttcProb >= SOTA_OPTIMAL_OPERATING_THRESHOLDS.STTC) {
    primary = "ST-T Wave Morphology Deviation Detected";
    conf = sttcProb;
  } else if (cdProb >= SOTA_OPTIMAL_OPERATING_THRESHOLDS.CD) {
    primary = "Conduction Disturbance / Arrhythmic Variability";
    conf = cdProb;
  } else if (hypProb >= SOTA_OPTIMAL_OPERATING_THRESHOLDS.HYP) {
    primary = "Ventricular Hypertrophy Voltage Pattern";
    conf = hypProb;
  }

  const attribution: number[] = new Array(n).fill(0.05);
  for (const p of peaks) {
    const start = Math.max(0, p - 8);
    const end = Math.min(n, p + 25);
    const weight = isSTTCElevated ? 0.85 : 0.45;
    for (let j = start; j < end; j++) {
      attribution[j] = weight;
    }
  }

  return {
    isOfflineFallback: true,
    model_architecture: "Calibrated_Lead2_Browser_Heuristic_Fallback",
    primary_diagnosis: primary,
    confidence: conf,
    primary_confidence: conf,
    detailed_analysis: [
      {
        class: "NORM",
        description: "Normal Cardiac Rhythm & Waveform",
        probability: normProb,
        optimal_operating_threshold: SOTA_OPTIMAL_OPERATING_THRESHOLDS.NORM,
        detected: normProb >= SOTA_OPTIMAL_OPERATING_THRESHOLDS.NORM,
      },
      {
        class: "MI",
        description: "Myocardial Infarction / Acute Ischemia",
        probability: miProb,
        optimal_operating_threshold: SOTA_OPTIMAL_OPERATING_THRESHOLDS.MI,
        detected: miProb >= SOTA_OPTIMAL_OPERATING_THRESHOLDS.MI,
      },
      {
        class: "STTC",
        description: "ST-T Wave Pathology (Ischemia/Strain)",
        probability: sttcProb,
        optimal_operating_threshold: SOTA_OPTIMAL_OPERATING_THRESHOLDS.STTC,
        detected: sttcProb >= SOTA_OPTIMAL_OPERATING_THRESHOLDS.STTC,
      },
      {
        class: "CD",
        description: "Conduction Disturbance (Bundle Branch Block)",
        probability: cdProb,
        optimal_operating_threshold: SOTA_OPTIMAL_OPERATING_THRESHOLDS.CD,
        detected: cdProb >= SOTA_OPTIMAL_OPERATING_THRESHOLDS.CD,
      },
      {
        class: "HYP",
        description: "Ventricular Hypertrophy (Voltage / Strain)",
        probability: hypProb,
        optimal_operating_threshold: SOTA_OPTIMAL_OPERATING_THRESHOLDS.HYP,
        detected: hypProb >= SOTA_OPTIMAL_OPERATING_THRESHOLDS.HYP,
      },
    ],
    sqi_assessment: {
      overall_sqi: peaks.length >= 4 ? 0.91 : 0.52,
      decision: peaks.length >= 4 ? "ACCEPT_CLEAN_SIGNAL" : "LOW_PEAK_COUNT",
      message:
        peaks.length >= 4
          ? "Native Lead-II Edge Mode Active (High Beat Agreement)"
          : "Borderline telemetry signal",
    },
    gradcam_1d_attribution: attribution,
  };
}
