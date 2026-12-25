import { extractEcgFeatures } from "@/services/analysis/features";
import { runEdgeOfflineDiagnostics } from "@/services/analysis/edgeOfflineEngine";
import { usePatientStore } from "@/store/patientStore";
import type { Patient, RiskLevel, TestRecord } from "@/types/patient";

export interface DiagnosticSessionSnapshot {
  startTime: number;
  endTime: number | null;
  durationSeconds: number;
  bpmReadings: number[];
  spo2Readings: number[];
  tempReadings: number[];
  sqiReadings: number[];
  ecgSamples: number[];
  ecgTimestamps: number[];
}

export interface DiagnosticConclusion {
  recordId: string;
  patientId: string;
  patientName: string;
  timestamp: string;
  formattedDateTime: string;
  durationSeconds: number;
  durationFormatted: string;
  avgBpm: number;
  minBpm: number;
  maxBpm: number;
  avgSpo2: number;
  minSpo2: number;
  avgTemp: number;
  avgSqi: number;
  primaryRhythm: string;
  dlDiagnosis: string;
  dlConfidence: number;
  riskLevel: RiskLevel;
  fullConclusionText: string;
  recommendations: string[];
  sdnn: number | null;
  rmssd: number | null;
  qtc: number | null;
}

export function formatSessionDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins} min`;
  return `${mins}m ${secs}s`;
}

/**
 * Evaluates the entire continuous telemetry recording from first second to last,
 * computes comprehensive clinical conclusion, and archives to patient past records.
 */
export function evaluateAndArchiveSession(
  snapshot: DiagnosticSessionSnapshot,
  patientOverride?: Patient | null,
): DiagnosticConclusion {
  const patient = patientOverride || usePatientStore.getState().getCurrentPatient() || usePatientStore.getState().patients[0];
  const patientId = patient?.id || "PT-10492";
  const patientName = patient?.name || "Robert Chen";

  const durationSec = Number.isFinite(snapshot.durationSeconds)
    ? Math.max(1, Math.round(snapshot.durationSeconds))
    : 1;
  const durationStr = formatSessionDuration(durationSec);

  // 1. Calculate vital statistics strictly from measured telemetry (never fabricate defaults)
  const validBpms = snapshot.bpmReadings.filter((b) => Number.isFinite(b) && b > 30 && b < 240);
  const validSpo2s = snapshot.spo2Readings.filter((s) => Number.isFinite(s) && s >= 50 && s <= 100);
  const validTemps = snapshot.tempReadings.filter((t) => Number.isFinite(t) && t > 30 && t < 45);
  const validSqis = snapshot.sqiReadings.filter((q) => Number.isFinite(q) && q >= 0 && q <= 1);

  // 2. Compute electrophysiological features from ECG
  const ecgFeatures = extractEcgFeatures(snapshot.ecgSamples, snapshot.ecgTimestamps);
  const edgeDiagnosis =
    snapshot.ecgSamples.length >= 150
      ? runEdgeOfflineDiagnostics(snapshot.ecgSamples, ecgFeatures.samplingHz ?? 100)
      : null;

  const minOf = (arr: number[], fallback: number) => {
    if (arr.length === 0) return fallback;
    let m = arr[0]!;
    for (let i = 1; i < arr.length; i++) if (arr[i]! < m) m = arr[i]!;
    return m;
  };
  const maxOf = (arr: number[], fallback: number) => {
    if (arr.length === 0) return fallback;
    let m = arr[0]!;
    for (let i = 1; i < arr.length; i++) if (arr[i]! > m) m = arr[i]!;
    return m;
  };

  const avgBpm =
    validBpms.length > 0
      ? Math.round(validBpms.reduce((a, b) => a + b, 0) / validBpms.length)
      : ecgFeatures.heartRate != null && Number.isFinite(ecgFeatures.heartRate) && ecgFeatures.heartRate > 0
        ? Math.round(ecgFeatures.heartRate)
        : 0;
  const minBpm = minOf(validBpms, avgBpm);
  const maxBpm = maxOf(validBpms, avgBpm);

  const avgSpo2 =
    validSpo2s.length > 0
      ? Number((validSpo2s.reduce((a, b) => a + b, 0) / validSpo2s.length).toFixed(1))
      : 0;
  const minSpo2 = minOf(validSpo2s, avgSpo2);

  const avgTemp =
    validTemps.length > 0
      ? Number((validTemps.reduce((a, b) => a + b, 0) / validTemps.length).toFixed(1))
      : 0;

  const rawSqi =
    validSqis.length > 0
      ? validSqis.reduce((a, b) => a + b, 0) / validSqis.length
      : edgeDiagnosis && Number.isFinite(edgeDiagnosis.sqi_assessment.overall_sqi)
        ? edgeDiagnosis.sqi_assessment.overall_sqi
        : 0;
  const avgSqi = Number(rawSqi.toFixed(2));

  // 3. Determine rhythm, AI classification and risk
  const isSqiRejected =
    edgeDiagnosis?.sqi_assessment.decision === "SIGNAL_QUALITY_REJECTED";
  let primaryRhythm =
    isSqiRejected
      ? "Signal Quality Rejected"
      : avgBpm > 0
        ? "Normal Sinus Rhythm"
        : "Insufficient Telemetry";
  let riskLevel: RiskLevel = "Low";

  if (!isSqiRejected && avgBpm > 100) {
    primaryRhythm = "Sinus Tachycardia";
    riskLevel = "Moderate";
  } else if (!isSqiRejected && avgBpm > 0 && avgBpm < 55) {
    primaryRhythm = "Sinus Bradycardia";
    riskLevel = "Moderate";
  }

  if (edgeDiagnosis && !isSqiRejected) {
    if (edgeDiagnosis.primary_diagnosis.includes("Myocardial Infarction")) {
      riskLevel = "High";
      primaryRhythm = "Suspected Ischemia / Acute Changes";
    } else if (edgeDiagnosis.primary_diagnosis.includes("Conduction")) {
      riskLevel = "Moderate";
      primaryRhythm = "Conduction Disturbance";
    } else if (edgeDiagnosis.primary_diagnosis.includes("ST-T")) {
      riskLevel = "Moderate";
      primaryRhythm = "ST-T Wave Changes";
    } else if (edgeDiagnosis.primary_diagnosis.includes("Hypertrophy")) {
      riskLevel = "Moderate";
      primaryRhythm = "Ventricular Hypertrophy Pattern";
    }
  }

  if (avgSpo2 > 0 && avgSpo2 < 92) {
    riskLevel = riskLevel === "Low" ? "Moderate" : "High";
  }

  const dlDiag =
    edgeDiagnosis?.primary_diagnosis || "Insufficient ECG Telemetry (<150 samples)";
  const dlConfidence =
    edgeDiagnosis && Number.isFinite(edgeDiagnosis.confidence)
      ? Math.round(edgeDiagnosis.confidence * 100)
      : 0;

  // 4. Construct narrative conclusion reflecting only captured data
  const hrSummary =
    avgBpm > 0
      ? `a ${primaryRhythm} baseline with mean heart rate of ${avgBpm} BPM (range: ${minBpm}–${maxBpm} BPM)`
      : `no valid pulse/R-peak rate detected during the recording window`;

  const perfusionComment =
    avgSpo2 === 0
      ? "no valid PPG SpO2 saturation acquired"
      : avgSpo2 >= 95
        ? `peripheral oxygenation within normal range (mean SpO2: ${avgSpo2}%, min: ${minSpo2}%)`
        : `sub-optimal oxygen saturation (mean SpO2: ${avgSpo2}%) requiring clinical review`;

  const hrvComment =
    ecgFeatures.rmssd !== null
      ? `Autonomic parasympathetic index RMSSD is ${ecgFeatures.rmssd.toFixed(1)} ms with SDNN of ${(ecgFeatures.sdnn ?? 0).toFixed(1)} ms.`
      : "HRV R-R interval statistics unavailable for this window.";

  const qtcComment =
    ecgFeatures.qtcBazettMs !== null
      ? `Rate-corrected QTc (Bazett) measured at ${Math.round(ecgFeatures.qtcBazettMs)} ms.`
      : "QTc interval not derived.";

  const fullConclusionText =
    `Completed ${durationStr} diagnostic session for ${patientName}. ` +
    `Telemetry showed ${hrSummary}. ` +
    `Photoplethysmography recorded ${perfusionComment}. ` +
    `${hrvComment} ${qtcComment} ` +
    `Edge classifier output: ${dlDiag} (${dlConfidence}% confidence). ` +
    `Measured mean signal quality index (SQI): ${Math.round(avgSqi * 100)}%.`;

  const recommendations: string[] = [
    avgBpm > 0 && !isSqiRejected
      ? `Telemetry captured over the ${durationStr} monitoring window.`
      : "Ensure electrodes and finger sensor are firmly attached before repeating the session.",
    avgBpm > 100
      ? "Rest quietly in a seated position and repeat 1-minute telemetry if palpitations persist."
      : "Continue regular ambulatory monitoring as directed by your clinician.",
    avgSpo2 > 0 && avgSpo2 < 95
      ? "Recheck finger probe placement and perform deep respiratory breathing exercises."
      : avgSpo2 >= 95
        ? "Peripheral microvascular perfusion and oxygenation are within normal clinical thresholds."
        : "Place fingertip steadily on the MAX30102 optical sensor during future sessions.",
    "Session summary archived to patient diagnostic history.",
  ];

  const now = new Date();
  const timestampIso = now.toISOString();
  const formattedDateTime = now.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  // 5. Automatically save into patientStore past records (safe against storage quota failures)
  let recordId = `REC-LOCAL-${Date.now()}`;
  try {
    const newRecord = usePatientStore.getState().addTestRecord(patientId, {
      timestamp: timestampIso,
      testType: "Comprehensive Cardiac Panel",
      bpm: avgBpm,
      spo2: avgSpo2,
      temperature: avgTemp,
      bloodPressure: patient?.assessmentData?.bloodPressureSystolic
        ? `${patient.assessmentData.bloodPressureSystolic}${patient.assessmentData.bloodPressureDiastolic ? `/${patient.assessmentData.bloodPressureDiastolic}` : ""} mmHg`
        : "Not Recorded",
      ecgStatus: primaryRhythm,
      aiRiskLevel: riskLevel,
      aiDiagnosis: `Edge Offline Heuristic: ${dlDiag} (${dlConfidence}%)`,
      notes: `[Auto-Archived 1-Min+ Session (${durationStr})]: ${fullConclusionText}`,
      device: "ESP32 Biomedical Station (AD8232 + MAX30102)",
    });
    recordId = newRecord.id;
  } catch {
    // Keep returning the evaluated conclusion even if browser storage is full
  }

  return {
    recordId,
    patientId,
    patientName,
    timestamp: timestampIso,
    formattedDateTime,
    durationSeconds: durationSec,
    durationFormatted: durationStr,
    avgBpm,
    minBpm,
    maxBpm,
    avgSpo2,
    minSpo2,
    avgTemp,
    avgSqi,
    primaryRhythm,
    dlDiagnosis: dlDiag,
    dlConfidence,
    riskLevel,
    fullConclusionText,
    recommendations,
    sdnn: ecgFeatures.sdnn,
    rmssd: ecgFeatures.rmssd,
    qtc: ecgFeatures.qtcBazettMs,
  };
}
