import { useState, useRef, useEffect } from "react";
import { buffers, useSensorStore } from "@/store/sensorStore";
import { usePatientStore } from "@/store/patientStore";
import {
  generateClinicalSynthesis,
  analyzeEcgWaveformVision,
  sendCopilotChatMessage,
  type TelemetryContextPayload,
} from "@/services/gemini/geminiService";
import type {
  ClinicalSynthesisResult,
  EcgVisionResult,
  CopilotChatMessage,
  ClinicalUrgency,
} from "@/types/gemini";
import { analyseRisk } from "@/services/analysis/heartRisk";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Sparkles,
  Bot,
  Activity,
  Send,
  Camera,
  Upload,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  ShieldAlert,
  Loader2,
  Copy,
  Check,
  Stethoscope,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { toast } from "sonner";

const URGENCY_STYLES: Record<
  ClinicalUrgency,
  { label: string; badge: string; border: string; bg: string }
> = {
  ROUTINE: {
    label: "ROUTINE MONITORING",
    badge: "bg-status-ok-bg text-status-ok border border-status-ok-border",
    border: "border-status-ok-border",
    bg: "bg-status-ok-bg",
  },
  ATTENTION_NEEDED: {
    label: "ATTENTION RECOMMENDED",
    badge: "bg-status-warn-bg text-status-warn border border-status-warn-border",
    border: "border-status-warn-border",
    bg: "bg-status-warn-bg",
  },
  URGENT: {
    label: "URGENT CLINICAL REVIEW",
    badge: "bg-status-warn-bg text-status-warn border border-status-warn-border",
    border: "border-status-warn-border",
    bg: "bg-status-warn-bg",
  },
  CRITICAL: {
    label: "CRITICAL RED FLAG",
    badge: "bg-status-critical-bg text-status-critical border border-status-critical-border animate-pulse",
    border: "border-status-critical-border",
    bg: "bg-status-critical-bg",
  },
};

const QUICK_PROMPTS = [
  "Explain my ST-segment deviation finding",
  "Is my RMSSD & HRV normal for my age?",
  "Check my active medications vs telemetry",
  "What questions should I ask my cardiologist?",
];

function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function GeminiCopilotPanel() {
  const connectionState = useSensorStore((s) => s.connectionState);
  const ecgSamples = useSensorStore((s) => s.ecgSamples);
  const isConnected = connectionState === "CONNECTED";

  // Synthesis state
  const [synthesizing, setSynthesizing] = useState(false);
  const synthesis = useSensorStore((s) => s.geminiSynthesis);
  const setSynthesis = useSensorStore((s) => s.setGeminiSynthesis);

  // Chat state
  const [chatMessages, setChatMessages] = useState<CopilotChatMessage[]>([
    {
      id: "initial-msg",
      role: "model",
      text: "Hello! I am your **Gemini Cardiology Copilot**. I have access to your patient profile and will synthesize live ESP32 telemetry (AD8232 ECG Lead-II, MAX30102 PPG SpO2/BPM, and temperature) whenever sensors are streaming. How can I assist with your cardiac assessment today?",
      timestamp: Date.now(),
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const sendingChatRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Vision state
  const [analyzingVision, setAnalyzingVision] = useState(false);
  const [visionImage, setVisionImage] = useState<string | null>(null);
  const [visionResult, setVisionResult] = useState<EcgVisionResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Expandable sections
  const [expandedInsights, setExpandedInsights] = useState<Record<number, boolean>>({});

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, sendingChat]);

  const getPayload = (): TelemetryContextPayload => {
    const s = useSensorStore.getState();
    const currentPatient = usePatientStore.getState().getCurrentPatient();

    const ecgVals = buffers.ecg.toArray();
    const ecgTimes = buffers.ecg.timeArray();
    const bpmVals = buffers.bpm.toArray();
    const spo2Vals = buffers.spo2.toArray();
    const tempVals = buffers.temperature.toArray();
    const motionVals = buffers.motion.toArray();

    const analysis = analyseRisk({
      ecgValues: ecgVals,
      ecgTimes: ecgTimes,
      bpmValues: bpmVals,
      spo2Values: spo2Vals,
      temperatureValues: tempVals,
      motionValues: motionVals,
    });

    return {
      vitals: {
        bpm: s.bpm,
        spo2: s.spo2,
        temperature: s.temperature,
        motionMagnitude: s.motionMagnitude,
      },
      ecgFeatures: {
        samplingHz: analysis.ecg.samplingHz,
        beatCount: analysis.ecg.beatCount,
        heartRate: analysis.ecg.heartRate,
        sdnn: analysis.ecg.sdnn,
        rmssd: analysis.ecg.rmssd,
        pnn50: analysis.ecg.pnn50,
        irregularity: analysis.ecg.irregularity,
        qrsAmplitude: analysis.ecg.qrsAmplitude,
        qrsDuration: analysis.ecg.qrsDuration,
        stDeviation: analysis.ecg.stDeviation,
        qtIntervalMs: analysis.ecg.qtIntervalMs,
        qtcBazettMs: analysis.ecg.qtcBazettMs,
        qtcFridericiaMs: analysis.ecg.qtcFridericiaMs,
        prIntervalMs: analysis.ecg.prIntervalMs,
        stressIndex: analysis.ecg.stressIndex,
        subjectState:
          analysis.restingLikely === null
            ? "Unknown (no motion data)"
            : analysis.restingLikely
              ? "Resting"
              : "Active Motion",
      },
      dlDiagnosis: {
        primary_diagnosis:
          s.aiPrimaryDiagnosis ||
          (s.connectionState === "CONNECTED" || buffers.ecg.size > 0
            ? "Awaiting neural rhythm classification"
            : "Hardware disconnected — no live ECG classification"),
        confidence: s.aiPrimaryDiagnosis ? (s.aiConfidence ?? 0) : 0,
        detailed_analysis: s.aiDetailedAnalysis || undefined,
        sqi_assessment: {
          overall_sqi: s.sqiScore ?? 0,
          decision:
            s.sqiStatus ||
            (s.connectionState === "CONNECTED"
              ? "Awaiting signal window"
              : "Hardware Disconnected"),
          message:
            s.sqiScore != null && s.sqiScore > 0
              ? `Measured signal quality ${(s.sqiScore * 100).toFixed(0)}%`
              : s.connectionState === "CONNECTED"
                ? "Acquiring initial signal window"
                : "No live hardware stream connected",
        },
      },
      patient: currentPatient
        ? {
            id: currentPatient.id,
            name: currentPatient.name,
            age: currentPatient.age,
            gender: currentPatient.gender,
            condition: currentPatient.condition,
            medications: currentPatient.medications,
            bloodType: currentPatient.bloodType,
          }
        : null,
    };
  };

  const handleRunSynthesis = async () => {
    const s = useSensorStore.getState();
    const hasTelemetry =
      s.connectionState === "CONNECTED" ||
      buffers.ecg.size >= 10 ||
      s.bpm != null ||
      s.spo2 != null;
    if (!hasTelemetry) {
      toast.error(
        "No live or buffered telemetry available. Connect your sensor hardware before generating a clinical impression."
      );
      return;
    }

    setSynthesizing(true);
    try {
      const payload = getPayload();
      const result = await generateClinicalSynthesis(payload);
      setSynthesis(result);
      if (result.modelUsed === "local-clinical-engine") {
        toast.info("Generated via local clinical telemetry engine (configure Gemini key in Settings for cloud synthesis).");
      } else {
        toast.success("Clinical Telemetry Synthesis updated!");
      }
    } catch (err: unknown) {
      console.warn("Synthesis generation issue:", err);
      toast.error("Unable to update synthesis right now.");
    } finally {
      setSynthesizing(false);
    }
  };

  const handleSendChat = async (textToSend?: string) => {
    const text = textToSend || chatInput;
    if (!text.trim() || sendingChatRef.current) return;
    sendingChatRef.current = true;

    const userMsg: CopilotChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: text.trim(),
      timestamp: Date.now(),
    };

    const priorHistory = chatMessages;
    setChatMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setChatInput("");
    setSendingChat(true);

    try {
      const payload = getPayload();
      const fmt = (v: number | null | undefined, d = 1, unit = "") =>
        v != null && Number.isFinite(v) ? `${v.toFixed(d)}${unit}` : "--";
      const telemetryContext = `Patient: ${payload.patient?.name || "Patient"} (${payload.patient?.age ?? "Unknown"}y, ${payload.patient?.gender || "Unknown"}, Condition: ${payload.patient?.condition || "Not documented"}).
Meds: ${payload.patient?.medications?.join(", ") || "None documented"}
Current Hardware Telemetry:
- Heart Rate: ${payload.vitals.bpm ?? "--"} BPM
- SpO2: ${fmt(payload.vitals.spo2, 1, "%")}
- Temperature: ${fmt(payload.vitals.temperature, 1, "°C")}
- ST-Deviation: ${payload.ecgFeatures.stDeviation != null && Number.isFinite(payload.ecgFeatures.stDeviation) ? `${(payload.ecgFeatures.stDeviation * 100).toFixed(1)}%` : "--"}
- RMSSD (HRV): ${fmt(payload.ecgFeatures.rmssd, 1, " ms")}
- SDNN: ${fmt(payload.ecgFeatures.sdnn, 1, " ms")}
- QRS Duration: ${fmt(payload.ecgFeatures.qrsDuration, 1, " ms")}
- Primary DL Diagnosis: ${payload.dlDiagnosis?.primary_diagnosis || "Not available"} (${payload.dlDiagnosis?.confidence != null && Number.isFinite(payload.dlDiagnosis.confidence) ? `${(payload.dlDiagnosis.confidence * 100).toFixed(0)}%` : "--"})`;

      const responseText = await sendCopilotChatMessage(priorHistory, userMsg.text, telemetryContext);
      if (!mountedRef.current) return;
      const modelMsg: CopilotChatMessage = {
        id: `model-${Date.now()}`,
        role: "model",
        text: responseText,
        timestamp: Date.now(),
      };
      setChatMessages((prev) => [...prev, modelMsg]);
    } catch (err: any) {
      console.warn("Chat response issue:", err);
      if (!mountedRef.current) return;
      const errorMsg: CopilotChatMessage = {
        id: `err-${Date.now()}`,
        role: "model",
        text: isConnected
          ? "I was unable to retrieve a cloud response at this moment, though your active telemetry stream continues updating locally."
          : "I could not reach the Gemini cloud service right now. Configure a valid Gemini API key in Settings to enable live AI Q&A.",
        timestamp: Date.now(),
      };
      setChatMessages((prev) => [...prev, errorMsg]);
    } finally {
      sendingChatRef.current = false;
      if (mountedRef.current) setSendingChat(false);
    }
  };

  const handleCaptureLiveEcg = () => {
    const ecgSamples = buffers.ecg.toArray().slice(-1000);
    if (ecgSamples.length < 10) {
      toast.error(
        "No live ECG samples in buffer. Connect hardware and record a Lead-II trace before capturing."
      );
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 300;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Standard medical pink grid background
    ctx.fillStyle = "#fff5f5";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Minor grid (1mm = 4px)
    ctx.strokeStyle = "rgba(244, 63, 94, 0.15)";
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 4) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Major grid (5mm = 20px)
    ctx.strokeStyle = "rgba(244, 63, 94, 0.35)";
    ctx.lineWidth = 1.2;
    for (let x = 0; x < canvas.width; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 20) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Header label using actual measured sample rate
    const liveFs = useSensorStore.getState().ecgSampleRate;
    const rateLabel = liveFs > 0 ? `${liveFs.toFixed(0)} Hz` : "unmeasured Hz";
    ctx.font = "bold 12px sans-serif";
    ctx.fillStyle = "#881337";
    ctx.fillText(`HEART TELEMETRY | LEAD-II (${rateLabel}, 25 mm/s, 10 mm/mV)`, 15, 20);

    // Draw ECG waveform (filtering non-finite values safely without spread overflow)
    ctx.strokeStyle = "#09090b";
    ctx.lineWidth = 2.0;
    ctx.beginPath();

    const baselineY = canvas.height / 2;
    const finiteSamples = ecgSamples.filter((v) => Number.isFinite(v));
    if (finiteSamples.length > 0) {
      let minVal = finiteSamples[0]!;
      let maxVal = finiteSamples[0]!;
      for (let i = 1; i < finiteSamples.length; i++) {
        const v = finiteSamples[i]!;
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
      const range = maxVal - minVal;

      if (range === 0) {
        ctx.moveTo(0, baselineY);
        ctx.lineTo(canvas.width, baselineY);
      } else {
        for (let i = 0; i < finiteSamples.length; i++) {
          const x = (i / Math.max(1, finiteSamples.length - 1)) * canvas.width;
          const norm = ((finiteSamples[i] ?? minVal) - minVal) / range;
          const y = baselineY + (0.5 - norm) * (canvas.height * 0.7);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
    }
    ctx.stroke();

    const dataUrl = canvas.toDataURL("image/png");
    setVisionImage(dataUrl);
    setVisionResult(null);
    toast.info("Live Lead-II ECG strip captured ready for Vision analysis.");
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please upload a valid image file (PNG, JPG, WEBP).");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image file is too large (max 10 MB).");
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setVisionImage(dataUrl);
      setVisionResult(null);
      toast.info(`Loaded "${file.name}" for ECG Vision analysis.`);
    };
    reader.onerror = () => toast.error("Failed to read image file.");
    reader.onabort = () => toast.error("Image reading was cancelled.");
    reader.readAsDataURL(file);
  };

  const handleRunVisionAnalysis = async () => {
    if (!visionImage) {
      toast.error("Please capture or upload an ECG image first.");
      return;
    }

    setAnalyzingVision(true);
    try {
      const payload = getPayload();
      const mimeMatch = visionImage.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
      const mimeType = mimeMatch?.[1] || "image/png";
      const contextStr = `Patient: ${payload.patient?.name || "Patient"}, ${payload.patient?.age ?? "Unknown"}y, Meds: ${payload.patient?.medications?.join(", ") || "None documented"}. Current BPM: ${payload.vitals.bpm ?? "--"}, SpO2: ${payload.vitals.spo2 ?? "--"}%`;
      const result = await analyzeEcgWaveformVision(visionImage, mimeType, contextStr);
      if (!mountedRef.current) return;
      setVisionResult(result);
      if (result.modelUsed === "offline-unavailable") {
        toast.info("Cloud Vision requires a Gemini API key in Settings. Showing local guidance.");
      } else {
        toast.success("Multimodal ECG rhythm analysis complete!");
      }
    } catch (err: any) {
      console.warn("Vision analysis error:", err);
      if (mountedRef.current) toast.error("Vision analysis failed. Please try capturing a fresh strip.");
    } finally {
      if (mountedRef.current) setAnalyzingVision(false);
    }
  };

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setCopiedId(null);
      }, 2000);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Unable to access clipboard. Please copy manually.");
    }
  };

  return (
    <div className="rounded-2xl border border-primary/20 bg-card shadow-sm overflow-hidden animate-fade-in">
      {/* ── Copilot Header Banner ─────────────────────────────────────── */}
      <div className="bg-gradient-to-r from-primary/15 via-primary/5 to-transparent p-4 sm:p-5 border-b border-border flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md ring-2 ring-primary/20">
            <Sparkles className="h-6 w-6 animate-pulse" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-foreground">
                Gemini Cardiology Copilot & Telemetry Intelligence
              </h2>
              <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary border-primary/30 shrink-0">
                gemini-3.5-flash-lite
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Multimodal Electrophysiology & Clinical Decision Support powered by Google Gemini API
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold shadow-xs ${
              isConnected
                ? "border-status-ok-border bg-status-ok-bg text-status-ok"
                : ecgSamples > 0
                  ? "border-primary/25 bg-primary/10 text-primary"
                  : "border-border bg-surface-inset text-muted-foreground"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {isConnected
                ? "Live Telemetry Active"
                : ecgSamples > 0
                  ? "Buffered Telemetry Ready"
                  : "Standby — No Live Stream"}
            </span>
          </div>
        </div>
      </div>

      {/* ── Main Tab Navigation ───────────────────────────────────────── */}
      <Tabs defaultValue="synthesis" className="w-full">
        <div className="px-5 pt-3 border-b border-border bg-muted/20">
          <TabsList className="bg-muted/60 p-1 rounded-xl flex-wrap h-auto gap-1">
            <TabsTrigger value="synthesis" className="rounded-lg text-xs font-semibold gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <Stethoscope className="h-3.5 w-3.5 text-primary" />
              Clinical Synthesis
            </TabsTrigger>
            <TabsTrigger value="chat" className="rounded-lg text-xs font-semibold gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <Bot className="h-3.5 w-3.5 text-primary" />
              Cardiology Assistant Q&A
            </TabsTrigger>
            <TabsTrigger value="vision" className="rounded-lg text-xs font-semibold gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <Camera className="h-3.5 w-3.5 text-primary" />
              ECG Strip Vision Diagnostic
            </TabsTrigger>
          </TabsList>
        </div>

        {/* ════════ TAB 1: CLINICAL SYNTHESIS ════════ */}
        <TabsContent value="synthesis" className="p-5 space-y-5 m-0 focus-visible:outline-none">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/30 p-3.5 rounded-xl border border-border">
            <div>
              <p className="text-xs font-semibold text-foreground">
                Holistic Physiological Interpretation
              </p>
              <p className="text-[11px] text-muted-foreground">
                Correlates real-time AD8232 ECG, MAX30102 PPG, LM35 Temp, HRV metrics & medical history.
              </p>
            </div>
            <Button
              onClick={handleRunSynthesis}
              disabled={synthesizing}
              className="gap-2 text-xs rounded-xl bg-primary text-primary-foreground font-semibold shadow-sm hover:scale-[1.02] transition-transform"
            >
              {synthesizing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Analyzing Telemetry with Gemini...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate Gemini Clinical Impression
                </>
              )}
            </Button>
          </div>

          {!synthesis ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center bg-muted/10 space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Stethoscope className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  No Clinical Impression Generated Yet
                </h3>
                <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
                  Click the button above when live or buffered sensor telemetry is available. Gemini will synthesize the ECG waveform, heart rate variability (HRV), oxygen saturation, and clinical conditions into an actionable diagnostic impression.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5 animate-fade-in">
              {/* Urgency & Hemodynamics Banner */}
              <div
                className={`p-4 rounded-xl border ${(URGENCY_STYLES[synthesis.urgency] ?? URGENCY_STYLES.ROUTINE).border} ${(URGENCY_STYLES[synthesis.urgency] ?? URGENCY_STYLES.ROUTINE).bg} space-y-3`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs px-2.5 py-1 rounded-md font-bold uppercase tracking-wider ${(URGENCY_STYLES[synthesis.urgency] ?? URGENCY_STYLES.ROUTINE).badge}`}
                    >
                      {(URGENCY_STYLES[synthesis.urgency] ?? URGENCY_STYLES.ROUTINE).label}
                    </span>
                    <span className="text-xs text-muted-foreground font-mono">
                      Evaluated at {synthesis.timestamp}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => copyToClipboard(synthesis.summary, "summary")}
                    className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
                  >
                    {copiedId === "summary" ? (
                      <Check className="h-3 w-3 text-status-ok" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    Copy Impression
                  </Button>
                </div>

                <p className="text-xs font-medium text-foreground/90">
                  <span className="font-bold">Urgency Rationale:</span> {synthesis.urgencyReason}
                </p>

                {/* Hemodynamic status cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                  <div className="bg-background/80 p-2.5 rounded-lg border border-border/80">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                      Rhythm Status
                    </p>
                    <p className="text-xs font-semibold text-foreground mt-0.5">
                      {synthesis.hemodynamicStatus.rhythm}
                    </p>
                  </div>
                  <div className="bg-background/80 p-2.5 rounded-lg border border-border/80">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                      Perfusion
                    </p>
                    <p className="text-xs font-semibold text-foreground mt-0.5">
                      {synthesis.hemodynamicStatus.perfusion}
                    </p>
                  </div>
                  <div className="bg-background/80 p-2.5 rounded-lg border border-border/80">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                      Autonomic Balance
                    </p>
                    <p className="text-xs font-semibold text-foreground mt-0.5">
                      {synthesis.hemodynamicStatus.autonomicTone}
                    </p>
                  </div>
                </div>
              </div>

              {/* Clinical Narrative */}
              <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5" />
                  Clinical Narrative & Electrophysiology Summary
                </h3>
                <p className="text-xs leading-relaxed text-foreground whitespace-pre-line">
                  {synthesis.summary}
                </p>
              </div>

              {/* Key Pathology Insights */}
              {synthesis.pathologyInsights.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Biomarker & Physiological Insights
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {synthesis.pathologyInsights.map((insight, idx) => {
                      const isExpanded = expandedInsights[idx];
                      return (
                        <div
                          key={`${insight.marker}-${idx}`}
                          className="rounded-xl border border-border bg-card p-3 space-y-2 hover:border-primary/40 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="font-semibold text-xs text-foreground">
                                {insight.marker}
                              </span>
                              <p className="text-[11px] font-mono text-primary mt-0.5">
                                {insight.finding}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={isExpanded ? `Collapse ${insight.marker} details` : `Expand ${insight.marker} details`}
                              onClick={() =>
                                setExpandedInsights((prev) => ({
                                  ...prev,
                                  [idx]: !prev[idx],
                                }))
                              }
                              className="h-6 w-6 p-0 text-muted-foreground"
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          </div>

                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            {insight.clinicalSignificance}
                          </p>

                          {isExpanded && (
                            <div className="pt-2 border-t border-border text-[11px] bg-muted/20 p-2 rounded-lg">
                              <span className="font-semibold text-foreground">
                                Clinical Recommendation:
                              </span>{" "}
                              <span className="text-muted-foreground">
                                {insight.recommendation}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Differential Diagnoses & Red Flags */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Differential Diagnoses */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                    Differential Diagnoses
                  </h3>
                  <ul className="space-y-2">
                    {synthesis.differentialDiagnoses.map((diff, idx) => (
                      <li
                        key={`${diff.condition}-${idx}`}
                        className="bg-muted/30 p-2.5 rounded-lg border border-border text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-foreground">{diff.condition}</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                              diff.likelihood === "High"
                                ? "bg-status-critical-bg text-status-critical border-status-critical-border"
                                : diff.likelihood === "Moderate"
                                ? "bg-status-warn-bg text-status-warn border-status-warn-border"
                                : "bg-status-ok-bg text-status-ok border-status-ok-border"
                            }`}
                          >
                            {diff.likelihood} Likelihood
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground">{diff.rationale}</p>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Emergency Red Flags & Doctor Questions */}
                <div className="space-y-4">
                  {synthesis.emergencyRedFlags.length > 0 && (
                    <div className="rounded-xl border border-status-critical-border bg-status-critical-bg p-4 space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-status-critical flex items-center gap-1.5">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Critical Red Flags to Watch
                      </h3>
                      <ul className="space-y-1 text-xs text-foreground/90">
                        {synthesis.emergencyRedFlags.map((flag, i) => (
                          <li key={i} className="flex items-start gap-1.5 text-[11px]">
                            <span className="text-status-critical mt-0.5">•</span>
                            <span>{flag}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {synthesis.questionsForPhysician.length > 0 && (
                    <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <HelpCircle className="h-3.5 w-3.5" />
                        Key Questions for Attending Cardiologist
                      </h3>
                      <ul className="space-y-1.5 text-xs text-muted-foreground">
                        {synthesis.questionsForPhysician.map((q, i) => (
                          <li key={i} className="flex items-start gap-1.5 text-[11px]">
                            <span className="text-primary font-bold">{i + 1}.</span>
                            <span className="text-foreground/90">{q}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        {/* ════════ TAB 2: CARDIOLOGY ASSISTANT CHAT ════════ */}
        <TabsContent value="chat" className="p-5 space-y-4 m-0 focus-visible:outline-none">
          {/* Quick Prompts */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-muted-foreground">Quick queries:</span>
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sendingChat}
                onClick={() => handleSendChat(prompt)}
                className="text-[11px] px-2.5 py-1 rounded-full border border-border bg-muted/40 hover:bg-muted text-foreground transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Chat Messages Log */}
          <div className="h-[380px] overflow-y-auto space-y-3 p-4 rounded-xl border border-border bg-muted/10 font-sans text-xs">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "model" && (
                  <div className="h-7 w-7 rounded-lg bg-primary/20 text-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Bot className="h-4 w-4" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-2xl p-3.5 space-y-1 ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-br-sm"
                      : "bg-card border border-border text-foreground rounded-bl-sm shadow-sm"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-[10px] opacity-70 mb-1">
                    <span className="font-semibold">
                      {msg.role === "user" ? "You" : "Gemini Copilot"}
                    </span>
                    <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                  </div>
                  <div className="whitespace-pre-wrap leading-relaxed text-xs">
                    {renderFormattedText(msg.text)}
                  </div>
                </div>
              </div>
            ))}
            {sendingChat && (
              <div className="flex gap-3 justify-start items-center text-xs text-muted-foreground animate-pulse">
                <div className="h-7 w-7 rounded-lg bg-primary/20 text-primary flex items-center justify-center flex-shrink-0">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
                <span>Gemini is analyzing live telemetry and formulating a response...</span>
              </div>
            )}
            <div ref={chatBottomRef} />
          </div>

          {/* Chat Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendChat();
            }}
            className="flex gap-2"
          >
            <Input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask about active telemetry, ECG findings, risk scores, or cardiac medications..."
              disabled={sendingChat}
              className="rounded-xl text-xs"
            />
            <Button
              type="submit"
              disabled={sendingChat || !chatInput.trim()}
              className="rounded-xl gap-1.5 text-xs bg-primary text-primary-foreground font-semibold px-4"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </Button>
          </form>
        </TabsContent>

        {/* ════════ TAB 3: ECG STRIP VISION DIAGNOSTIC ════════ */}
        <TabsContent value="vision" className="p-5 space-y-5 m-0 focus-visible:outline-none">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/30 p-3.5 rounded-xl border border-border">
            <div>
              <p className="text-xs font-semibold text-foreground">
                Multimodal Computer Vision Analysis
              </p>
              <p className="text-[11px] text-muted-foreground">
                Capture the live 10-second ECG telemetry strip or upload a hospital paper rhythm strip photo.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
              <Button
                variant="outline"
                size="sm"
                disabled={analyzingVision}
                onClick={() => fileInputRef.current?.click()}
                className="gap-1.5 text-xs rounded-xl"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload ECG Strip
              </Button>
              <Button
                size="sm"
                disabled={analyzingVision}
                onClick={handleCaptureLiveEcg}
                className="gap-1.5 text-xs rounded-xl bg-primary text-primary-foreground font-semibold shadow-sm"
              >
                <Camera className="h-3.5 w-3.5" />
                Capture Live ECG Strip
              </Button>
            </div>
          </div>

          {/* Image Preview & Action */}
          {visionImage ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-status-critical-border overflow-hidden relative shadow-sm max-h-56 bg-surface-inset flex items-center justify-center">
                <img
                  src={visionImage}
                  alt="ECG Rhythm Strip for Analysis"
                  className="max-h-56 w-full object-contain"
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  onClick={handleRunVisionAnalysis}
                  disabled={analyzingVision}
                  className="gap-2 text-xs rounded-xl bg-primary text-primary-foreground font-semibold shadow-sm"
                >
                  {analyzingVision ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Analyzing Rhythm Strip via Gemini Vision...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Run Gemini Vision Diagnostic
                    </>
                  )}
                </Button>
              </div>

              {/* Vision Results */}
              {visionResult && (
                <div className="space-y-4 rounded-xl border border-primary/30 bg-card p-5 animate-fade-in">
                  <div className="flex flex-wrap items-center justify-between border-b border-border pb-3">
                    <div>
                      <h4 className="text-sm font-bold text-foreground">
                        Diagnostic Visual Reading: {visionResult.rhythmClassification}
                      </h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Estimated Rate:{" "}
                        <span className="font-semibold text-foreground">
                          {visionResult.estimatedRateBpm} BPM
                        </span>{" "}
                        | Quality:{" "}
                        <span className="text-status-ok font-semibold">
                          {visionResult.imageQualityScore}
                        </span>
                      </p>
                    </div>
                    <Badge
                      variant={visionResult.arrhythmiaDetected ? "destructive" : "default"}
                      className="text-xs uppercase"
                    >
                      {visionResult.arrhythmiaDetected ? "ARRHYTHMIA DETECTED" : "NORMAL RHYTHM"}
                    </Badge>
                  </div>

                  {/* Morphological Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="bg-muted/30 p-2.5 rounded-lg border border-border">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">P-Wave</p>
                      <p className="font-medium text-foreground mt-0.5">
                        {visionResult.pWaveMorphology}
                      </p>
                    </div>
                    <div className="bg-muted/30 p-2.5 rounded-lg border border-border">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">PR Interval</p>
                      <p className="font-medium text-foreground mt-0.5">{visionResult.prIntervalMs}</p>
                    </div>
                    <div className="bg-muted/30 p-2.5 rounded-lg border border-border">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">QRS Complex</p>
                      <p className="font-medium text-foreground mt-0.5">
                        {visionResult.qrsDurationMs} ({visionResult.qrsMorphology})
                      </p>
                    </div>
                    <div className="bg-muted/30 p-2.5 rounded-lg border border-border">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">ST-Segment</p>
                      <p className="font-medium text-foreground mt-0.5">
                        {visionResult.stSegmentAnalysis}
                      </p>
                    </div>
                    <div className="bg-muted/30 p-2.5 rounded-lg border border-border">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">T-Wave</p>
                      <p className="font-medium text-foreground mt-0.5">
                        {visionResult.tWaveMorphology}
                      </p>
                    </div>
                    <div className="bg-muted/30 p-2.5 rounded-lg border border-border">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">Arrhythmia Status</p>
                      <p className="font-medium text-foreground mt-0.5">
                        {visionResult.arrhythmiaDetails}
                      </p>
                    </div>
                  </div>

                  {/* Clinical Impression */}
                  <div className="bg-primary/5 p-3.5 rounded-lg border border-primary/20 space-y-1.5">
                    <p className="text-xs font-bold text-primary uppercase tracking-wider">
                      Physician Impression
                    </p>
                    <p className="text-xs text-foreground leading-relaxed">
                      {visionResult.clinicalImpression}
                    </p>
                  </div>

                  {/* Recommendations */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                      Recommended Follow-up
                    </p>
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      {visionResult.physicianRecommendations.map((rec, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-primary mt-0.5 flex-shrink-0" />
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-8 text-center bg-muted/10 space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Camera className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  No ECG Strip Loaded
                </h3>
                <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
                  Click <strong>Capture Live ECG Strip</strong> to render the currently streaming Lead-II waveform, or upload a photo of a hospital paper rhythm strip to inspect P-waves, ST-elevation, and rhythm irregularities with Gemini Vision.
                </p>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
