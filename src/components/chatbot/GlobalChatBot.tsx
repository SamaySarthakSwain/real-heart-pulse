import React, { useState, useEffect, useRef } from "react";
import {
  Sparkles,
  Bot,
  Send,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  FileText,
  Printer,
  Copy,
  Check,
  X,
  Minimize2,
  Globe,
  Radio,
  Activity,
  AlertCircle,
  Loader2,
  Stethoscope,
  RefreshCw,
  Music,
  Bell,
  Sliders,
  Play,
  Heart,
} from "lucide-react";
import { useSensorStore } from "@/store/sensorStore";
import {
  askChatbot,
  generatePlainLanguageReport,
  extractRealHardwareTelemetry,
  type ChatMessage,
  type HardwareTelemetrySummary,
} from "@/services/chatbot/chatbotService";
import {
  SUPPORTED_LANGUAGES,
  VOICE_PROFILES,
  voiceController,
  type VoicePersonality,
  type SupportedLanguage,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
} from "@/services/chatbot/voiceService";
import { soundFx } from "@/services/audio/soundFx";
import { useIsHydrated } from "@/lib/useIsHydrated";
import { toast } from "sonner";

const DEFAULT_CHAT_LANGUAGE: SupportedLanguage = SUPPORTED_LANGUAGES[0] ?? {
  code: "en",
  speechLang: "en-US",
  name: "English",
  nativeName: "English",
  flag: "🇺🇸",
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderFormattedChatText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={idx} className="rounded bg-black/10 dark:bg-white/10 px-1 py-0.5 font-mono text-[11px]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function GlobalChatBot() {
  const hydrated = useIsHydrated();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // Multi-lingual state (Default English)
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguage>(DEFAULT_CHAT_LANGUAGE);

  // Voice-to-voice & Personality states
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);
  const [voicePersonality, setVoicePersonality] = useState<VoicePersonality>(voiceController.getPersonality());
  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);

  // Acoustic Sound FX state
  const [soundMuted, setSoundMuted] = useState(soundFx.getMuted());
  const [isPlayingChime, setIsPlayingChime] = useState(false);

  // Real Hardware telemetry state (lazy initialized & refreshed only while drawer is open)
  const [telemetry, setTelemetry] = useState<HardwareTelemetrySummary>(() =>
    extractRealHardwareTelemetry(),
  );
  const connectionState = useSensorStore((s) => s.connectionState);
  const isMountedRef = useRef(true);
  const chimeTimerRef = useRef<number | null>(null);

  // Auto-scroll ref
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Unmount cleanup (timers + active speech/microphone)
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (chimeTimerRef.current !== null) {
        window.clearTimeout(chimeTimerRef.current);
      }
      voiceController.stopListening();
    };
  }, []);

  // Refresh hardware telemetry only when the chat drawer is open (every 2s), never per-packet!
  useEffect(() => {
    if (!isOpen) return;
    setTelemetry(extractRealHardwareTelemetry());
    const id = window.setInterval(() => {
      setTelemetry(extractRealHardwareTelemetry());
    }, 2000);
    return () => window.clearInterval(id);
  }, [isOpen, connectionState]);

  // Initial greeting
  useEffect(() => {
    if (messages.length === 0) {
      setMessages([
        {
          id: "welcome-1",
          role: "bot",
          text: `👋 **Welcome to HEART AI Copilot!**

I am your multi-lingual, voice-interactive medical telemetry assistant with sweet acoustic sound & natural neural voice.

🌸 **Acoustic & Voice Highlights**:
- **Sweet Harmonic Chime**: Tap 🎵 in the header to enjoy an ultra-satisfying celestial chime.
- **Natural Neural Voice**: Soothing, caring human prosody with 4 tailored voice personalities.
- **Zero Synthetic Data**: I read live telemetry directly from your physical **ESP32 hardware** (AD8232 ECG, MAX30102 PPG, LM35 Temp, BMI323 Motion).
- Tap 🎙️ for instant voice-to-voice conversation or generate an **Easy-to-Understand Patient Health Report**.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  // Open chatbot with gentle greeting chime
  const handleOpenChat = () => {
    setIsOpen(true);
    soundFx.playGreetingChime();
  };

  // Trigger Sweet Harmonic Chime test
  const handlePlaySweetChime = () => {
    setIsPlayingChime(true);
    soundFx.playSweetChime();
    toast.success("Playing sweet harmonic chime 🌸", {
      description: "Celestial E-major 9th acoustic resonance",
      duration: 2500,
    });
    if (chimeTimerRef.current !== null) window.clearTimeout(chimeTimerRef.current);
    chimeTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) setIsPlayingChime(false);
    }, 1600);
  };

  // Preview sweet neural voice
  const handleTestSweetVoice = () => {
    setIsTestingVoice(true);
    soundFx.playSatisfyingPop();
    voiceController.previewSweetVoice(selectedLanguage.speechLang, () => {
      setIsTestingVoice(false);
    });
    toast.info("Speaking with sweet neural voice...", {
      description: `Language: ${selectedLanguage.name} • Personality: ${voicePersonality}`,
      duration: 3000,
    });
  };

  // Toggle Sound FX Mute
  const handleToggleSoundFx = () => {
    const newMuted = soundFx.toggleMuted();
    setSoundMuted(newMuted);
    if (!newMuted) {
      soundFx.playSatisfyingPop();
      toast.success("Sound effects enabled");
    } else {
      toast.info("Sound effects muted");
    }
  };

  // Handle Voice Listening Toggle
  const toggleListening = () => {
    if (isListening) {
      voiceController.stopListening();
      setIsListening(false);
      soundFx.playSatisfyingPop();
      return;
    }

    soundFx.playSatisfyingPop();
    const started = voiceController.startListening(
      selectedLanguage.speechLang,
      (transcript, isFinal) => {
        setInputValue(transcript);
        if (isFinal) {
          handleSendMessage(transcript);
        }
      },
      (error) => {
        toast.error(error);
        setIsListening(false);
      },
      () => {
        setIsListening(false);
      }
    );

    if (started) {
      setIsListening(true);
      toast.info(`Listening in ${selectedLanguage.name}... Speak now`);
    }
  };

  // Handle Sending Chat Message
  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputValue).trim();
    if (!text || isLoading) return;

    soundFx.playSatisfyingPop();
    setInputValue("");
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const botResponse = await askChatbot(text, [...messages, userMsg], selectedLanguage.name);
      if (!isMountedRef.current) return;

      const botMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        role: "bot",
        text: botResponse,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, botMsg]);

      // Play sweet harmonic chime when AI answers
      soundFx.playSweetChime();

      // Voice-to-voice audio output if enabled
      if (voiceOutputEnabled) {
        voiceController.speak(
          botResponse,
          selectedLanguage.speechLang,
          () => isMountedRef.current && setIsSpeaking(true),
          () => isMountedRef.current && setIsSpeaking(false),
          voicePersonality
        );
      }
    } catch (err: any) {
      if (isMountedRef.current) {
        toast.error("Failed to generate response. Please try again.");
      }
    } finally {
      if (isMountedRef.current) setIsLoading(false);
    }
  };

  // Generate Easy-to-Understand Report
  const handleGenerateReport = () => {
    soundFx.playSuccessChime();
    const reportText = generatePlainLanguageReport(selectedLanguage.name);
    const reportMsg: ChatMessage = {
      id: `report-${Date.now()}`,
      role: "bot",
      text: reportText,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      isReport: true,
    };
    setMessages((prev) => [...prev, reportMsg]);

    if (voiceOutputEnabled) {
      voiceController.speak(
        "Here is your easy-to-understand heart health summary based on your real hardware readings.",
        selectedLanguage.speechLang,
        () => setIsSpeaking(true),
        () => setIsSpeaking(false),
        voicePersonality
      );
    }
  };

  // Print/Save Report (XSS-escaped)
  const handlePrintReport = (reportText: string) => {
    const printWindow = window.open("", "_blank", "noopener,noreferrer");
    if (!printWindow) return;
    const safeHtml = escapeHtml(reportText)
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br/>");
    printWindow.document.write(`
      <html>
        <head>
          <title>HEART - Patient Health Report</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.6; padding: 40px; color: #1e293b; max-width: 800px; margin: 0 auto; }
            h3, h4 { color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
            ul { padding-left: 20px; }
            .header { text-align: center; margin-bottom: 30px; }
            .brand { color: #0D6E6B; font-size: 24px; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="brand">HEART Health Hub</div>
            <p>Plain-Language Patient Telemetry Report</p>
          </div>
          <div>${safeHtml}</div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
  };

  if (!hydrated) return null;

  return (
    <div data-chatbot-root="true" className="no-print">
      {/* ── 1. FLOATING CHAT TRIGGER BUTTON (z-40 keeps modals interactive above) ─ */}
      {!isOpen && (
        <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2">
          {/* Main Bot Button */}
          <button
            onClick={handleOpenChat}
            aria-label="Open HEART AI Copilot"
            className="group relative flex items-center gap-2.5 rounded-full bg-primary hover:bg-primary-hover p-3.5 sm:px-5 sm:py-3.5 text-primary-foreground shadow-lg hover:scale-[1.03] active:scale-95 transition-all border border-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="relative flex items-center justify-center">
              <Bot className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2.2]" />
            </div>

            <div className="hidden sm:flex flex-col text-left">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="text-xs font-bold tracking-tight">HEART Copilot</span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    telemetry.isConnected ? "bg-status-ok animate-ping" : "bg-primary-foreground/60"
                  }`}
                />
              </div>
              <span className="text-[10px] text-primary-foreground/85 font-mono mt-0.5">
                {telemetry.isConnected ? "Hardware Live" : "Sweet Voice & Telemetry"}
              </span>
            </div>
          </button>
        </div>
      )}

      {/* ── 2. FULL CHATBOT DRAWER / MODAL ─────────────────────────────────── */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="HEART AI Assistant"
          className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[450px] h-[650px] max-h-[88vh] rounded-3xl border border-border-strong bg-modal text-modal-foreground shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-5 duration-200"
        >
          {/* Header */}
          <header className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 border-b border-border bg-card-elevated backdrop-blur-md">
            <div className="flex items-center gap-2 min-w-0">
              <div className="relative flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-xs">
                <Bot className="h-4 w-4 sm:h-5 sm:w-5" />
                {isSpeaking && (
                  <span className="absolute -top-1 -right-1 flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-primary" />
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="text-xs font-bold text-foreground uppercase tracking-wider truncate">
                    HEART Copilot
                  </h3>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-primary/12 text-primary border border-primary/25 whitespace-nowrap">
                    Sweet Audio
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground truncate">
                  {telemetry.isConnected ? "Reading ESP32 hardware" : "Awaiting hardware readings"}
                </p>
              </div>
            </div>

            {/* Header Controls */}
            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 ml-auto">
              {/* Play Sweet Chime Button */}
              <button
                type="button"
                onClick={handlePlaySweetChime}
                aria-label="Play Sweet Harmonic Chime"
                className={`p-1.5 rounded-lg text-primary hover:bg-primary/15 transition-all ${
                  isPlayingChime ? "scale-125 bg-primary/20" : ""
                }`}
                title="Play Sweet Harmonic Chime 🌸 (E Major 9th)"
              >
                <Music className="h-4 w-4" />
              </button>

              {/* Sound FX Mute/Unmute */}
              <button
                type="button"
                onClick={handleToggleSoundFx}
                aria-label={soundMuted ? "Unmute sound effects" : "Mute sound effects"}
                className={`p-1.5 rounded-lg text-muted-foreground hover:text-foreground transition-colors ${
                  !soundMuted ? "text-primary bg-primary/12" : ""
                }`}
                title={soundMuted ? "Unmute Sound Effects" : "Mute Sound Effects"}
              >
                <Bell className={`h-4 w-4 ${soundMuted ? "opacity-40" : ""}`} />
              </button>

              {/* Voice Personality Settings Toggle */}
              <button
                type="button"
                onClick={() => setShowVoiceSettings(!showVoiceSettings)}
                aria-label="Choose sweet voice personality"
                className={`p-1.5 rounded-lg transition-colors ${
                  showVoiceSettings
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                title="Choose Sweet Voice Personality"
              >
                <Sliders className="h-4 w-4" />
              </button>

              {/* Language Selector */}
              <div className="relative flex items-center">
                <Globe className="h-3 w-3 text-muted-foreground pointer-events-none absolute left-2" />
                <select
                  aria-label="Select AI Language"
                  value={selectedLanguage.code}
                  onChange={(e) => {
                    const l = SUPPORTED_LANGUAGES.find((lang) => lang.code === e.target.value);
                    if (l) setSelectedLanguage(l);
                  }}
                  className="appearance-none bg-secondary border border-border text-[11px] font-semibold text-secondary-foreground rounded-lg pl-6 pr-2 py-1 focus:outline-none focus:border-input-focus cursor-pointer max-w-[96px] truncate"
                  title="Select AI Language"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code} className="bg-popover text-popover-foreground">
                      {lang.flag} {lang.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Text-to-Speech Mute/Unmute */}
              <button
                type="button"
                onClick={() => {
                  if (isSpeaking) voiceController.stopSpeaking();
                  setVoiceOutputEnabled(!voiceOutputEnabled);
                }}
                aria-label={voiceOutputEnabled ? "Mute voice output" : "Enable voice output"}
                className={`p-1.5 rounded-lg text-muted-foreground hover:text-foreground transition-colors ${
                  voiceOutputEnabled ? "text-primary bg-primary/12" : ""
                }`}
                title={voiceOutputEnabled ? "Voice speech enabled (click to mute)" : "Voice speech muted (click to enable)"}
              >
                {voiceOutputEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>

              {/* Close Button */}
              <button
                type="button"
                aria-label="Close HEART Copilot"
                onClick={() => {
                  voiceController.stopSpeaking();
                  voiceController.stopListening();
                  setIsOpen(false);
                }}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-nav-hover-bg transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Voice Personality Settings Drawer (if toggled) */}
          {showVoiceSettings && (
            <div className="bg-surface-inset p-3.5 border-b border-border space-y-2.5 animate-in slide-in-from-top-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-foreground flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  Sweet Voice & Acoustic Settings
                </span>
                <button
                  onClick={() => setShowVoiceSettings(false)}
                  className="text-[10px] text-muted-foreground hover:text-foreground"
                >
                  Close
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {VOICE_PROFILES.map((profile) => (
                  <button
                    key={profile.id}
                    onClick={() => {
                      setVoicePersonality(profile.id);
                      voiceController.setPersonality(profile.id);
                      soundFx.playSatisfyingPop();
                    }}
                    className={`p-2 rounded-xl text-left border transition-all ${
                      voicePersonality === profile.id
                        ? "bg-nav-active-bg border-primary/50 text-nav-active-text font-semibold shadow-xs"
                        : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-border-strong"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span>{profile.emoji}</span>
                      <span className="truncate">{profile.label}</span>
                    </div>
                    <p className="text-[9px] opacity-80 mt-0.5 line-clamp-1">{profile.description}</p>
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  onClick={handleTestSweetVoice}
                  disabled={isTestingVoice}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-primary-foreground font-medium text-[11px] shadow-xs transition-all"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>{isTestingVoice ? "Speaking..." : "Test Sweet Voice 🗣️"}</span>
                </button>

                <button
                  onClick={handlePlaySweetChime}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary-hover text-secondary-foreground border border-border text-[11px] transition-all font-medium"
                >
                  <Music className="h-3 w-3 text-primary" />
                  <span>Test Chime 🎵</span>
                </button>
              </div>
            </div>
          )}

          {/* Real Hardware Data Status Ribbon */}
          <div className="bg-surface-inset px-3.5 py-1.5 border-b border-border text-[10px] flex items-center justify-between text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  telemetry.isConnected ? "bg-status-ok animate-pulse" : "bg-status-warn"
                }`}
              />
              <span className="font-medium text-foreground">
                {telemetry.isConnected
                  ? `Hardware Live (${telemetry.packetsReceived.toLocaleString()} pkts • ${telemetry.vitals.bpm ?? "--"} BPM • ${telemetry.vitals.spo2 ?? "--"}% SpO2)`
                  : "ESP32 Disconnected (Strictly zero fake data)"}
              </span>
            </div>
            <button
              onClick={() => {
                setTelemetry(extractRealHardwareTelemetry());
                soundFx.playSatisfyingPop();
                toast.success("Synchronized with physical hardware buffers.");
              }}
              className="flex items-center gap-1 text-[10px] text-primary hover:underline font-medium"
              title="Sync latest readings"
            >
              <RefreshCw className="h-2.5 w-2.5" />
              <span>Sync</span>
            </button>
          </div>

          {/* Messages Scroll View */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs bg-modal">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl p-3.5 shadow-xs leading-relaxed ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-br-none"
                      : "bg-card-elevated text-foreground border border-border rounded-bl-none"
                  }`}
                >
                  <div className="whitespace-pre-wrap">{renderFormattedChatText(msg.text)}</div>

                  {/* Actions on Bot Messages */}
                  {msg.role === "bot" && (
                    <div className="mt-2.5 pt-2 border-t border-border-subtle flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="text-[10px] opacity-80">{msg.timestamp}</span>
                      <div className="flex items-center gap-1.5">
                        {/* Listen with sweet voice */}
                        <button
                          onClick={() => {
                            voiceController.speak(
                              msg.text,
                              selectedLanguage.speechLang,
                              () => setIsSpeaking(true),
                              () => setIsSpeaking(false),
                              voicePersonality
                            );
                          }}
                          className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-secondary transition-colors text-[10px]"
                          title="Listen with sweet neural voice"
                        >
                          <Volume2 className="h-3 w-3 text-primary" />
                          <span>Listen</span>
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(msg.text);
                              soundFx.playSatisfyingPop();
                              toast.success("Copied to clipboard");
                            } catch {
                              toast.error("Unable to access clipboard");
                            }
                          }}
                          className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-secondary transition-colors text-[10px]"
                          title="Copy text"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </button>

                        {msg.isReport && (
                          <button
                            onClick={() => handlePrintReport(msg.text)}
                            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary/12 text-primary font-semibold hover:bg-primary/20 transition-colors text-[10px]"
                            title="Print or save as PDF"
                          >
                            <Printer className="h-3 w-3" />
                            <span>Print PDF</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex items-center gap-2 text-muted-foreground text-xs py-2">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Reading hardware telemetry & synthesizing...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick Suggestions & Easy Report Action */}
          <div className="px-3 py-2 border-t border-border bg-card flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              onClick={handleGenerateReport}
              disabled={isLoading}
              className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/12 text-primary border border-primary/25 font-semibold hover:bg-primary/20 transition-all"
            >
              <FileText className="h-3.5 w-3.5 text-primary" />
              <span>Generate Easy Report</span>
            </button>
            <button
              onClick={() => handleSendMessage("What is my live heart rate and rhythm?")}
              disabled={isLoading}
              className="shrink-0 px-2.5 py-1 rounded-lg bg-secondary text-secondary-foreground border border-border-subtle hover:bg-secondary-hover transition-colors"
            >
              💓 Live Heart Rate
            </button>
            <button
              onClick={() => handleSendMessage("Check my blood oxygen level")}
              disabled={isLoading}
              className="shrink-0 px-2.5 py-1 rounded-lg bg-secondary text-secondary-foreground border border-border-subtle hover:bg-secondary-hover transition-colors"
            >
              🫁 Blood Oxygen
            </button>
            <button
              onClick={handlePlaySweetChime}
              className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/12 text-primary hover:bg-primary/20 border border-primary/25 transition-colors font-medium"
            >
              <Music className="h-3 w-3" />
              <span>Sweet Chime</span>
            </button>
          </div>

          {/* Voice & Text Input Section */}
          <div className="p-3 border-t border-border bg-card-elevated">
            {isListening && (
              <div className="mb-2 p-2 rounded-xl bg-primary/12 border border-primary/25 text-xs text-primary flex items-center justify-between animate-pulse">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-primary animate-ping" />
                  <span>Listening in {selectedLanguage.name}... Speak naturally</span>
                </div>
                <button
                  onClick={toggleListening}
                  className="text-[10px] text-primary font-semibold underline"
                >
                  Done
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-center gap-2"
            >
              {/* Mic Button for Voice Interaction */}
              <button
                type="button"
                onClick={toggleListening}
                className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all ${
                  isListening
                    ? "bg-destructive text-destructive-foreground shadow-lg scale-105"
                    : "bg-secondary text-secondary-foreground hover:text-primary border border-border"
                }`}
                title={isListening ? "Stop listening" : "Click to speak with sweet voice"}
              >
                {isListening ? (
                  <MicOff className="h-5 w-5 animate-pulse" />
                ) : (
                  <Mic className="h-5 w-5" />
                )}
              </button>

              {/* Text Input */}
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={`Ask about heart vitals (${selectedLanguage.name})...`}
                className="flex-1 h-10 px-3.5 rounded-xl border border-input-border bg-input-bg text-foreground placeholder:text-input-placeholder text-xs focus:outline-none focus:ring-2 focus:ring-ring/25 focus:border-input-focus transition-all"
              />

              {/* Send Button */}
              <button
                type="submit"
                disabled={!inputValue.trim() || isLoading}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover active:scale-95 disabled:opacity-45 disabled:hover:scale-100 transition-all"
                title="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
