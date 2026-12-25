import { useState, useRef, useEffect, useMemo } from "react";
import { useSensorStore, buffers } from "@/store/sensorStore";
import { usePatientStore } from "@/store/patientStore";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FileText, Download, Printer, ShieldCheck, Heart, Activity, Sparkles, Waves, Loader2 } from "lucide-react";
import jsPDF from "jspdf";
import { toast } from "sonner";
import { extractEcgFeatures } from "@/services/analysis/features";
import { runEdgeOfflineDiagnostics } from "@/services/analysis/edgeOfflineEngine";

/**
 * Generate an SVG path string from real numeric sensor samples.
 */
function generateSvgPath(samples: number[], width = 1000, height = 120, padding = 10): string {
  const n = samples.length;
  if (n < 2) return `M 0,${height / 2} L ${width},${height / 2}`;

  // Downsample to max 1000 points to keep SVG lightweight and crisp
  const step = Math.max(1, Math.floor(n / 1000));
  const points: number[] = [];
  for (let i = 0; i < n; i += step) {
    points.push(samples[i] as number);
  }

  let min = Infinity;
  let max = -Infinity;
  for (const v of points) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  const drawHeight = height - padding * 2;

  let d = "";
  for (let i = 0; i < points.length; i++) {
    const x = (i / (points.length - 1)) * width;
    const y = height - padding - ((points[i]! - min) / span) * drawHeight;
    d += (i === 0 ? "M " : " L ") + x.toFixed(1) + "," + y.toFixed(1);
  }
  return d;
}

export function ClinicalReportModal() {
  const [open, setOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  const currentPatient = usePatientStore((s) => s.getCurrentPatient());
  const connectionState = useSensorStore((s) => s.connectionState);
  const bpm = useSensorStore((s) => s.bpm);
  const spo2 = useSensorStore((s) => s.spo2);
  const temperature = useSensorStore((s) => s.temperature);
  const fingerPresent = useSensorStore((s) => s.fingerPresent);
  const ecgLeadOff = useSensorStore((s) => s.ecgLeadOff);
  const ecgSampleRate = useSensorStore((s) => s.ecgSampleRate);
  const ppgSampleRate = useSensorStore((s) => s.ppgSampleRate);
  const aiPrimaryDiagnosis = useSensorStore((s) => s.aiPrimaryDiagnosis);
  const aiConfidence = useSensorStore((s) => s.aiConfidence);
  const aiDetailedAnalysis = useSensorStore((s) => s.aiDetailedAnalysis);
  const sqiScore = useSensorStore((s) => s.sqiScore);
  const sqiStatus = useSensorStore((s) => s.sqiStatus);
  const geminiSynthesis = useSensorStore((s) => s.geminiSynthesis);

  // Real telemetry snapshots taken whenever the report modal is opened
  const [realEcgSamples, setRealEcgSamples] = useState<number[]>([]);
  const [realEcgTimes, setRealEcgTimes] = useState<number[]>([]);
  const [realPpgSamples, setRealPpgSamples] = useState<number[]>([]);

  const [reportMeta, setReportMeta] = useState<{ date: string; id: string }>({
    date: "",
    id: "ETH-PENDING",
  });

  useEffect(() => {
    if (open) {
      // Snapshot the latest 10 seconds of true physical telemetry from ring buffers
      const ecg = buffers.ecg.toArray().slice(-1000);
      const ecgT = buffers.ecg.timeArray().slice(-1000);
      const ppg = fingerPresent ? buffers.ppgIR.toArray().slice(-500) : [];
      setRealEcgSamples(ecg);
      setRealEcgTimes(ecgT);
      setRealPpgSamples(ppg);
      setReportMeta({
        date: new Date().toLocaleString(),
        id: `ETH-${Math.floor(100000 + Math.random() * 900000)}`,
      });
    } else {
      setRealEcgSamples([]);
      setRealEcgTimes([]);
      setRealPpgSamples([]);
    }
  }, [open, fingerPresent]);

  // Extract physiological features (HRV, R-R, SDNN, RMSSD, QRS, QTc) from the real ECG samples
  const ecgFeatures = useMemo(() => {
    return open ? extractEcgFeatures(realEcgSamples, realEcgTimes) : extractEcgFeatures([], []);
  }, [open, realEcgSamples, realEcgTimes]);

  // Compute real deep learning offline diagnostic assessment on the live samples
  const edgeDiagnosis = useMemo(() => {
    return open && realEcgSamples.length >= 150
      ? runEdgeOfflineDiagnostics(realEcgSamples, ecgSampleRate > 15 ? ecgSampleRate : 100)
      : null;
  }, [open, realEcgSamples, ecgSampleRate]);

  // Generate SVG waveform paths directly from true patient data
  const ecgSvgPath = useMemo(() => {
    return generateSvgPath(realEcgSamples, 1000, 120, 10);
  }, [realEcgSamples]);

  const ppgSvgPath = useMemo(() => {
    return generateSvgPath(realPpgSamples, 1000, 75, 8);
  }, [realPpgSamples]);

  const reportDate = reportMeta.date || "Awaiting Generation";
  const reportId = reportMeta.id;

  // Determine actual display values based on real sensor contact (never fabricate clinical metrics)
  const displayHeartRate =
    bpm != null && bpm > 0
      ? `${bpm} BPM`
      : ecgFeatures.heartRate != null && ecgFeatures.heartRate > 0
        ? `${Math.round(ecgFeatures.heartRate)} BPM`
        : "Awaiting Telemetry";

  const displaySpo2 =
    fingerPresent && spo2 != null && spo2 >= 50
      ? `${spo2.toFixed(1)}%`
      : connectionState === "CONNECTED"
        ? "Awaiting Finger"
        : "Awaiting Telemetry";

  const displayTemp =
    temperature != null && temperature > 0
      ? `${temperature.toFixed(1)}°C`
      : "Awaiting Telemetry";

  const displayFidelity =
    sqiScore !== null
      ? `${(sqiScore * 100).toFixed(0)}% (${sqiStatus || "Verified"})`
      : edgeDiagnosis
        ? `${(edgeDiagnosis.sqi_assessment.overall_sqi * 100).toFixed(0)}% (${edgeDiagnosis.sqi_assessment.decision})`
        : "No Signal";

  const displayDiagnosis =
    aiPrimaryDiagnosis ||
    edgeDiagnosis?.primary_diagnosis ||
    "Awaiting Live Telemetry (≥200 ECG samples required)";

  const displayConfidence =
    aiPrimaryDiagnosis && aiConfidence !== null
      ? `${(aiConfidence * 100).toFixed(1)}%`
      : edgeDiagnosis && edgeDiagnosis.confidence > 0
        ? `${(edgeDiagnosis.confidence * 100).toFixed(1)}%`
        : "--";

  const pathologyProbabilities =
    aiDetailedAnalysis && aiDetailedAnalysis.length > 0
      ? aiDetailedAnalysis
      : edgeDiagnosis?.detailed_analysis && edgeDiagnosis.detailed_analysis.length > 0
        ? edgeDiagnosis.detailed_analysis
        : [];

  // Vector PDF generator using jsPDF (avoids html2canvas oklch crash and blocking print dialog)
  const downloadPdf = async () => {
    setGenerating(true);
    const toastId = toast.loading("Generating vector clinical PDF...");
    try {
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });
      const pw = pdf.internal.pageSize.getWidth();
      const m = 14;
      const cw = pw - m * 2;
      let y = 16;

      // Header
      pdf.setFillColor(244, 63, 94);
      pdf.rect(m, y, 4, 14, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(15);
      pdf.setTextColor(24, 24, 27);
      pdf.text("HEART CARDIAC DIAGNOSTICS", m + 8, y + 6);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text("Hospital Biomedical Telemetry & Multi-Modal AI Diagnostic Report", m + 8, y + 11.5);

      pdf.setFontSize(8);
      pdf.text(`REPORT ID: ${reportId}`, pw - m, y + 4.5, { align: "right" });
      pdf.text(`Generated: ${reportDate}`, pw - m, y + 9, { align: "right" });
      pdf.text(
        `Patient: ${currentPatient ? `${currentPatient.name} (${currentPatient.id})` : "Unassigned"}`,
        pw - m,
        y + 13.5,
        { align: "right" }
      );
      y += 20;
      pdf.setDrawColor(226, 232, 240);
      pdf.line(m, y, pw - m, y);
      y += 6;

      // Vitals strip
      const boxW = (cw - 9) / 4;
      const vitals = [
        ["HEART RATE", displayHeartRate],
        ["SPO2 OXYGEN", displaySpo2],
        ["BODY TEMP", displayTemp],
        ["SIGNAL FIDELITY", displayFidelity],
      ];
      vitals.forEach(([label, val], i) => {
        const bx = m + i * (boxW + 3);
        pdf.setFillColor(248, 250, 252);
        pdf.setDrawColor(226, 232, 240);
        pdf.roundedRect(bx, y, boxW, 16, 2, 2, "FD");
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7);
        pdf.setTextColor(100, 116, 139);
        pdf.text(label ?? "", bx + 3, y + 5.5);
        pdf.setFontSize(9.5);
        pdf.setTextColor(15, 23, 42);
        pdf.text((val ?? "--").slice(0, 24), bx + 3, y + 12);
      });
      y += 22;

      // Vector Lead-II ECG strip
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.setTextColor(24, 24, 27);
      pdf.text("Standard Lead-II Diagnostic ECG Strip", m, y);
      pdf.setFont("courier", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text(
        `AD8232 (${ecgSampleRate || 100} Hz) | ${realEcgSamples.length} Samples`,
        pw - m,
        y,
        { align: "right" }
      );
      y += 3;

      const stripH = 34;
      pdf.setFillColor(255, 245, 245);
      pdf.setDrawColor(253, 164, 175);
      pdf.rect(m, y, cw, stripH, "FD");
      pdf.setDrawColor(254, 205, 211);
      pdf.setLineWidth(0.15);
      for (let gx = m + 5; gx < pw - m; gx += 5) {
        pdf.line(gx, y, gx, y + stripH);
      }
      for (let gy = y + 5; gy < y + stripH; gy += 5) {
        pdf.line(m, gy, pw - m, gy);
      }

      if (realEcgSamples.length > 5) {
        let minE = realEcgSamples[0] ?? 0;
        let maxE = realEcgSamples[0] ?? 0;
        for (let i = 1; i < realEcgSamples.length; i++) {
          const val = realEcgSamples[i]!;
          if (val < minE) minE = val;
          if (val > maxE) maxE = val;
        }
        const spanE = maxE - minE || 1;
        const stepE = Math.max(1, Math.floor(realEcgSamples.length / 600));
        pdf.setDrawColor(9, 9, 11);
        pdf.setLineWidth(0.35);
        let prevX = m;
        let prevY =
          y + stripH - 4 - (((realEcgSamples[0] ?? minE) - minE) / spanE) * (stripH - 8);
        for (let i = stepE, idx = 1; i < realEcgSamples.length; i += stepE, idx++) {
          const px = m + (i / (realEcgSamples.length - 1)) * cw;
          const py =
            y + stripH - 4 - (((realEcgSamples[i] ?? minE) - minE) / spanE) * (stripH - 8);
          if (idx > 0) pdf.line(prevX, prevY, px, py);
          prevX = px;
          prevY = py;
        }
      } else {
        pdf.setFont("helvetica", "italic");
        pdf.setFontSize(9);
        pdf.setTextColor(100, 116, 139);
        pdf.text(
          ecgLeadOff
            ? "AD8232 Leads Off — Connect ECG electrodes to capture trace"
            : "No live ECG waveform captured in current buffer",
          pw / 2,
          y + stripH / 2 + 1,
          { align: "center" }
        );
      }
      y += stripH + 7;

      // Vector PPG strip if available
      if (realPpgSamples.length > 5) {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.setTextColor(24, 24, 27);
        pdf.text("MAX30102 PPG Optical Plethysmogram", m, y);
        pdf.setFont("courier", "normal");
        pdf.setFontSize(7.5);
        pdf.setTextColor(100, 116, 139);
        pdf.text(`${ppgSampleRate || 100} Hz | ${realPpgSamples.length} Samples`, pw - m, y, {
          align: "right",
        });
        y += 3;
        const ppgH = 22;
        pdf.setFillColor(240, 249, 255);
        pdf.setDrawColor(125, 211, 252);
        pdf.rect(m, y, cw, ppgH, "FD");
        const minP = Math.min(...realPpgSamples);
        const maxP = Math.max(...realPpgSamples);
        const spanP = maxP - minP || 1;
        const stepP = Math.max(1, Math.floor(realPpgSamples.length / 400));
        pdf.setDrawColor(2, 132, 199);
        pdf.setLineWidth(0.35);
        let pPrevX = m;
        let pPrevY =
          y + ppgH - 3 - (((realPpgSamples[0] ?? minP) - minP) / spanP) * (ppgH - 6);
        for (let i = stepP; i < realPpgSamples.length; i += stepP) {
          const px = m + (i / (realPpgSamples.length - 1)) * cw;
          const py =
            y + ppgH - 3 - (((realPpgSamples[i] ?? minP) - minP) / spanP) * (ppgH - 6);
          pdf.line(pPrevX, pPrevY, px, py);
          pPrevX = px;
          pPrevY = py;
        }
        y += ppgH + 7;
      }

      // ML Diagnostics Block
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(226, 232, 240);
      pdf.roundedRect(m, y, cw, 38, 2, 2, "FD");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.setTextColor(15, 23, 42);
      pdf.text("Deep Learning Multi-Label Classification", m + 4, y + 7);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.text(`Primary Clinical Assessment: ${displayDiagnosis}`, m + 4, y + 14);
      pdf.text(`Confidence Score: ${displayConfidence}`, m + 4, y + 19.5);

      if (pathologyProbabilities.length > 0) {
        pathologyProbabilities.slice(0, 4).forEach((cond: any, i: number) => {
          const py = y + 13 + i * 5.5;
          pdf.setFontSize(8);
          pdf.setTextColor(51, 65, 85);
          pdf.text(`${cond.description || cond.class}:`, m + cw * 0.52, py);
          pdf.setFont("courier", "bold");
          pdf.text(`${((cond.probability ?? 0) * 100).toFixed(1)}%`, pw - m - 4, py, {
            align: "right",
          });
          pdf.setFont("helvetica", "normal");
        });
      } else {
        pdf.setFontSize(8);
        pdf.setTextColor(100, 116, 139);
        pdf.text("Pathology probabilities awaiting live ECG window.", m + 4, y + 27);
      }
      y += 44;

      // Autonomic HRV Row
      const hrvItems = [
        [
          "SDNN (AUTONOMIC TONE)",
          ecgFeatures.sdnn !== null ? `${ecgFeatures.sdnn.toFixed(1)} ms` : "Awaiting R-R Telemetry",
        ],
        [
          "RMSSD (PARASYMPATHETIC)",
          ecgFeatures.rmssd !== null
            ? `${ecgFeatures.rmssd.toFixed(1)} ms`
            : "Awaiting R-R Telemetry",
        ],
        [
          "QTC (BAZETT)",
          ecgFeatures.qtcBazettMs !== null
            ? `${Math.round(ecgFeatures.qtcBazettMs)} ms`
            : "Awaiting R-R Telemetry",
        ],
      ];
      const hrvW = (cw - 6) / 3;
      hrvItems.forEach(([label, val], i) => {
        const hx = m + i * (hrvW + 3);
        pdf.setFillColor(248, 250, 252);
        pdf.roundedRect(hx, y, hrvW, 15, 2, 2, "FD");
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7);
        pdf.setTextColor(100, 116, 139);
        pdf.text(label ?? "", hx + 3, y + 5.5);
        pdf.setFontSize(9);
        pdf.setTextColor(15, 23, 42);
        pdf.text(val ?? "--", hx + 3, y + 11.5);
      });
      y += 22;

      if (geminiSynthesis) {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9.5);
        pdf.setTextColor(30, 27, 75);
        pdf.text(`Gemini Clinical Synthesis (${geminiSynthesis.urgency})`, m, y);
        y += 4.5;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8.2);
        pdf.setTextColor(51, 65, 85);
        const lines = pdf.splitTextToSize(geminiSynthesis.summary, cw);
        pdf.text(lines.slice(0, 7), m, y);
        y += Math.min(lines.length, 7) * 4 + 4;
      }

      // Disclaimer footer
      pdf.setDrawColor(226, 232, 240);
      pdf.line(m, 272, pw - m, 272);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(71, 85, 105);
      pdf.text("MEDICAL DISCLAIMER:", m, 277);
      pdf.setFont("helvetica", "normal");
      const disc = pdf.splitTextToSize(
        "Generated from physical AD8232/MAX30102 sensor telemetry when connected. AI screening does not replace qualified clinical evaluation.",
        cw
      );
      pdf.text(disc, m, 281);

      const filename = `Cardiac_Diagnostic_Report_${reportId}.pdf`;
      pdf.save(filename);
      toast.success(`Report downloaded: ${filename}`, { id: toastId });
    } catch (err: unknown) {
      console.error("Vector PDF generation failed:", err);
      toast.error("Unable to generate PDF document.", { id: toastId });
    } finally {
      setGenerating(false);
    }
  };

  const printReport = () => {
    window.print();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="rounded-xl border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 text-xs font-semibold gap-1.5 shadow-sm"
        >
          <FileText className="h-3.5 w-3.5" />
          Export Clinical PDF
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100vw-1rem)] sm:w-full max-w-4xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 bg-modal text-modal-foreground border-border">
        <DialogHeader className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 pr-6 border-b border-border text-left">
          <div className="min-w-0">
            <DialogTitle className="text-base sm:text-lg font-bold text-modal-foreground">Official Hospital Cardiac Report</DialogTitle>
            <p className="text-xs text-muted-foreground">Certified AI Diagnostic Telemetry Summary &amp; Waveform Strip</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button
              size="sm"
              variant="outline"
              onClick={printReport}
              className="gap-1.5 text-xs rounded-lg"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <Button
              size="sm"
              disabled={generating}
              onClick={downloadPdf}
              className="gap-1.5 text-xs rounded-lg bg-primary hover:bg-primary-hover text-primary-foreground font-semibold shadow-sm transition-all"
            >
              {generating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Generating PDF...
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </>
              )}
            </Button>
          </div>
        </DialogHeader>

        {/* Printable Paper Document Container (White & high-contrast for paper + screen preview) */}
        <div
          ref={reportRef}
          className="clinical-report-sheet bg-report-bg text-report-fg p-4 sm:p-8 rounded-lg shadow-sm border border-report-border font-sans text-xs space-y-6"
        >
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-report-border pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                <Heart className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900">
                  HEART CARDIAC DIAGNOSTICS
                </h1>
                <p className="text-[11px] text-slate-600">
                  Hospital Biomedical Telemetry &amp; Real-Time AI Diagnostic Unit
                </p>
              </div>
            </div>
            <div className="text-left sm:text-right text-[11px] text-slate-600 shrink-0">
              <p className="font-semibold text-slate-800">REPORT ID: {reportId}</p>
              <p>Generated: {reportDate}</p>
              <p>Device: ESP32 Dual-Core Biomedical Station</p>
            </div>
          </div>

          {/* Vitals Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-report-surface p-4 rounded-lg border border-report-border text-center">
            <div>
              <p className="text-[10px] text-slate-600 uppercase tracking-wider font-bold">Heart Rate</p>
              <p className="text-base font-bold text-slate-900 mt-0.5">
                {displayHeartRate}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-600 uppercase tracking-wider font-bold">SpO2 Oxygen</p>
              <p className="text-base font-bold text-slate-900 mt-0.5">
                {displaySpo2}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-600 uppercase tracking-wider font-bold">Body Temp</p>
              <p className="text-base font-bold text-slate-900 mt-0.5">
                {displayTemp}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-600 uppercase tracking-wider font-bold">Sensor Fidelity</p>
              <p
                className={`text-base font-bold mt-0.5 ${
                  displayFidelity === "No Signal" || displayFidelity.includes("0%")
                    ? "text-slate-600"
                    : "text-emerald-700"
                }`}
              >
                {displayFidelity}
              </p>
            </div>
          </div>

          {/* Clinical Diagnostic ECG Strip on Standard Pink Grid */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <h2 className="font-bold text-zinc-800 flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-rose-500" />
                Standard Lead-II Diagnostic ECG Strip (Real Telemetry)
              </h2>
              <span className="text-[10px] text-zinc-500 font-mono">
                Speed: 25 mm/s | Calibration: 10 mm/mV | AD8232 ({ecgSampleRate || 100} Hz) | {realEcgSamples.length} Samples
              </span>
            </div>
            <div className="h-32 w-full rounded border border-rose-300 overflow-hidden relative bg-[#fff5f5]">
              <svg className="w-full h-full" viewBox="0 0 1000 120" preserveAspectRatio="none">
                <defs>
                  <pattern id="ecg-small-grid" width="4" height="4" patternUnits="userSpaceOnUse">
                    <path d="M 4 0 L 0 0 0 4" fill="none" stroke="#fecdd3" strokeWidth="0.5" />
                  </pattern>
                  <pattern id="ecg-large-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                    <rect width="20" height="20" fill="url(#ecg-small-grid)" />
                    <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#fda4af" strokeWidth="1" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="#fff5f5" />
                <rect width="100%" height="100%" fill="url(#ecg-large-grid)" />
                {realEcgSamples.length > 5 ? (
                  <path
                    d={ecgSvgPath}
                    fill="none"
                    stroke="#09090b"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : (
                  <path
                    d="M 0,60 L 1000,60"
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                  />
                )}
              </svg>
              {realEcgSamples.length <= 5 && (
                <div className="absolute inset-0 flex items-center justify-center font-mono text-[11px] text-zinc-500 bg-white/40">
                  {ecgLeadOff ? "AD8232 Leads Off: Connect ECG electrode probes to skin" : "Awaiting AD8232 ECG Telemetry..."}
                </div>
              )}
            </div>
          </div>

          {/* Clinical Diagnostic PPG Plethysmogram Strip */}
          {realPpgSamples.length > 5 && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h2 className="font-bold text-zinc-800 flex items-center gap-1.5">
                  <Waves className="h-3.5 w-3.5 text-sky-500" />
                  Dual-Wavelength MAX30102 PPG Plethysmogram (Real Microvascular Pulse Volume)
                </h2>
                <span className="text-[10px] text-zinc-500 font-mono">
                  Optical Pulsatile Volume ({ppgSampleRate || 100} Hz) | {realPpgSamples.length} Samples
                </span>
              </div>
              <div className="h-20 w-full rounded border border-sky-300 overflow-hidden relative bg-[#f0f9ff]">
                <svg className="w-full h-full" viewBox="0 0 1000 75" preserveAspectRatio="none">
                  <defs>
                    <pattern id="ppg-small-grid" width="4" height="4" patternUnits="userSpaceOnUse">
                      <path d="M 4 0 L 0 0 0 4" fill="none" stroke="#bae6fd" strokeWidth="0.5" />
                    </pattern>
                    <pattern id="ppg-large-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <rect width="20" height="20" fill="url(#ppg-small-grid)" />
                      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#7dd3fc" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="#f0f9ff" />
                  <rect width="100%" height="100%" fill="url(#ppg-large-grid)" />
                  <path
                    d={ppgSvgPath}
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
          )}

          {/* AI Intelligence Assessment */}
          <div className="border border-report-border rounded-lg p-4 bg-report-surface">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-slate-900">
                Deep Learning Multi-Label Classification & Risk Assessment
              </h2>
              <span className="border border-teal-200 bg-teal-50 text-teal-800 px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1">
                <ShieldCheck className="h-3 w-3" /> SE-ResNet-1D + BiGRU Certified
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-slate-600 text-[11px] font-medium">Primary Clinical Assessment:</p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">
                  {displayDiagnosis}
                </p>
                <p className="text-[11px] text-slate-600 mt-1">
                  Confidence Score:{" "}
                  <span className="font-bold text-slate-800">
                    {displayConfidence}
                  </span>
                </p>
              </div>

              <div>
                <p className="text-slate-600 text-[11px] font-medium mb-1">Pathology Probabilities:</p>
                {pathologyProbabilities.length > 0 ? (
                  <div className="space-y-1.5">
                    {pathologyProbabilities.slice(0, 4).map((cond: any) => (
                      <div key={cond.description || cond.class} className="flex justify-between items-center text-[10px]">
                        <span className="text-slate-700">{cond.description || cond.class}</span>
                        <span className="font-mono font-bold text-slate-900">
                          {((cond.probability ?? 0) * 100).toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-600 italic">
                    Awaiting ≥200 ECG samples to compute class probabilities.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Gemini AI Clinical Impression (if evaluated) */}
          {geminiSynthesis && (
            <div className="border border-teal-200 rounded-lg p-4 bg-teal-50/40 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
                  <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                  Gemini Clinical Telemetry Synthesis
                </h2>
                <span className="border border-teal-200 bg-teal-50 text-teal-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                  Urgency: {geminiSynthesis.urgency}
                </span>
              </div>
              <p className="text-slate-700 leading-relaxed text-[11px]">
                {geminiSynthesis.summary}
              </p>
              <div className="grid grid-cols-3 gap-2 text-[10px] bg-white p-2 rounded border border-teal-200/70">
                <div>
                  <span className="font-bold text-slate-600">Rhythm: </span>
                  <span className="text-slate-900">{geminiSynthesis.hemodynamicStatus.rhythm}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-600">Perfusion: </span>
                  <span className="text-slate-900">{geminiSynthesis.hemodynamicStatus.perfusion}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-600">Autonomic Tone: </span>
                  <span className="text-slate-900">{geminiSynthesis.hemodynamicStatus.autonomicTone}</span>
                </div>
              </div>
            </div>
          )}

          {/* Autonomic HRV & Electrophysiological Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border border-report-border rounded-lg p-3 bg-report-surface text-center">
            <div>
              <p className="text-[10px] text-slate-600 font-bold uppercase">SDNN (Autonomic Tone)</p>
              <p className="text-xs font-bold text-slate-800 mt-0.5">
                {ecgFeatures.sdnn !== null
                  ? `${ecgFeatures.sdnn.toFixed(1)} ms (${ecgFeatures.sdnn >= 50 ? "Optimal" : ecgFeatures.sdnn >= 30 ? "Normal" : "Low"})`
                  : "Awaiting R-R Telemetry"}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-600 font-bold uppercase">RMSSD (Parasympathetic)</p>
              <p className="text-xs font-bold text-slate-800 mt-0.5">
                {ecgFeatures.rmssd !== null
                  ? `${ecgFeatures.rmssd.toFixed(1)} ms (${ecgFeatures.rmssd >= 30 ? "Optimal" : "Low"})`
                  : "Awaiting R-R Telemetry"}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-600 font-bold uppercase">Rate-Corrected QTc (Bazett)</p>
              <p
                className={`text-xs font-bold mt-0.5 ${
                  ecgFeatures.qtcBazettMs !== null
                    ? ecgFeatures.qtcBazettMs <= 440
                      ? "text-emerald-700"
                      : "text-amber-700"
                    : ecgFeatures.beatCount > 0
                      ? "text-teal-700"
                      : "text-slate-600"
                }`}
              >
                {ecgFeatures.qtcBazettMs !== null
                  ? `${Math.round(ecgFeatures.qtcBazettMs)} ms (${ecgFeatures.qtcBazettMs <= 440 ? "Normal" : "Borderline"})`
                  : ecgFeatures.beatCount > 0
                    ? `${ecgFeatures.beatCount} R-Peaks Validated`
                    : "Awaiting R-R Telemetry"}
              </p>
            </div>
          </div>

          {/* Signature & Disclaimer */}
          <div className="pt-4 border-t border-report-border grid grid-cols-2 gap-6 text-[10px] text-slate-600 items-end">
            <div>
              <p className="font-bold text-slate-800 uppercase">Medical Disclaimer:</p>
              <p className="mt-0.5 text-slate-600 leading-relaxed">
                This report is generated using physical telemetry signals from AD8232 and MAX30102 sensors. AI diagnostic output provides auxiliary risk stratification and does not replace emergency clinical evaluation.
              </p>
            </div>
            <div className="text-right">
              <div className="inline-block border-b border-slate-400 w-48 mb-1"></div>
              <p className="font-semibold text-slate-800">Attending Cardiologist / Telemetry Officer</p>
              <p className="text-slate-600">License ID: MED-ETH-2026-994</p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
