import { Link } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  Cpu,
  FileText,
  Fingerprint,
  ShieldCheck,
  Sparkles,
  Usb,
  Wrench,
  CheckCircle2,
} from "lucide-react";

const PIPELINE_NODES = [
  {
    step: "01",
    icon: Activity,
    title: "Biomedical Sensors",
    subtitle: "AD8232 · MAX30102",
    detail: "BMI323 IMU + LM35 thermal",
    accent: "text-primary bg-primary/10 border-primary/25",
  },
  {
    step: "02",
    icon: Cpu,
    title: "ESP32 Firmware",
    subtitle: "500 Hz ECG · 25 sps PPG",
    detail: "Bounded FIFO · non-blocking boot",
    accent: "text-primary bg-primary/10 border-primary/25",
  },
  {
    step: "03",
    icon: Usb,
    title: "Browser Transport",
    subtitle: "USB Serial @ 115200",
    detail: "Or Wi-Fi WebSocket :81",
    accent: "text-status-info bg-status-info-bg border-status-info-border",
  },
  {
    step: "04",
    icon: ShieldCheck,
    title: "Parser & SQI Gate",
    subtitle: "Dual-λ Optical Lock",
    detail: "Rejects bleed & lead-off noise",
    accent: "text-status-ok bg-status-ok-bg border-status-ok-border",
  },
  {
    step: "05",
    icon: FileText,
    title: "AI & Clinical Report",
    subtitle: "Risk Score · PDF Export",
    detail: "FastAPI or offline Edge ONNX",
    accent: "text-primary bg-primary/10 border-primary/25",
  },
] as const;

const USAGE_STEPS = [
  {
    step: "01",
    icon: Wrench,
    title: "Wire the Sensor Modules",
    description:
      "Connect the MAX30102, BMI323 IMU, and SSD1306 OLED to the shared I²C bus (SDA → GPIO 21, SCL → GPIO 22, 3.3V). Wire AD8232 ECG OUTPUT → GPIO 34, LO+ → GPIO 32, LO- → GPIO 33, and LM35 Vout → GPIO 35.",
    tip: "Verify 3.3V power stability before plugging in USB.",
    action: { label: "View Pinout Table", to: "/hardware" as const },
  },
  {
    step: "02",
    icon: Cpu,
    title: "Flash the ESP32 Firmware",
    description:
      "Open firmware/firmware.ino in Arduino IDE, select your ESP32 board and COM port, and upload. Wait for the OLED display to show readings—then close the Arduino Serial Monitor completely.",
    tip: "Windows allows only one program per COM port at a time.",
    action: { label: "Open Firmware Sketch", to: "/hardware" as const },
  },
  {
    step: "03",
    icon: Usb,
    title: "Connect Inside the Browser",
    description:
      "Go to the Live Dashboard in Chrome or Edge, choose USB Serial (115200 baud) or Wi-Fi WebSocket (:81), click Connect ESP32, and select the CP210x / CH340 serial port.",
    tip: "Auto-wake automatically asserts DTR/RTS for ESP32-S3/C3 boards.",
    action: { label: "Go to Dashboard", to: "/dashboard" as const },
  },
  {
    step: "04",
    icon: Fingerprint,
    title: "Place Finger & ECG Leads",
    description:
      "Attach the ECG electrodes securely (RA, LA, RL or auricular tragus–mastoid montage). Rest your fingertip gently and steadily on the MAX30102 optical window—avoid pressing hard.",
    tip: "Both normal (IR-high) and swapped-channel (RED-high) sensors are supported.",
  },
  {
    step: "05",
    icon: CheckCircle2,
    title: "Run the 1-Minute Baseline",
    description:
      "Once contact locks, the Automated 1-Minute Diagnostic session starts automatically. If your finger shifts briefly, the timer pauses smoothly and holds for up to 30 seconds before resuming.",
    tip: "No hardware handy? Click Simulate 1-Min Test on the dashboard.",
  },
  {
    step: "06",
    icon: Sparkles,
    title: "Analyze Risk & Export PDF",
    description:
      "After 60 seconds of valid telemetry, HEART compiles your ECG morphology, HRV, SpO₂, and temperature into a calibrated risk summary, archives it to Patient Records, and enables PDF export.",
    tip: "Falls back seamlessly to in-browser ONNX when offline.",
    action: { label: "Open AI Risk Prediction", to: "/analysis" as const },
  },
] as const;

const TROUBLESHOOT_ITEMS = [
  {
    title: "“Failed to open serial port”",
    cause: "Another app or browser tab holds the COM port.",
    fix: "Close Arduino Serial Monitor, Plotter, or extra tabs; replug USB if Windows locks the driver.",
  },
  {
    title: "“0 bytes received” after connecting",
    cause: "USB-CDC board waiting for DTR or wrong COM port.",
    fix: "Click Wake Serial on the dashboard banner, verify 115200 baud, and confirm the ESP32 port.",
  },
  {
    title: "“No finger detected” while touching",
    cause: "Light shift, heavy pressure, or ambient bleed.",
    fix: "Rest fingertip lightly over both LEDs; toggle Show Raw on the PPG chart to inspect IR/RED counts.",
  },
] as const;

export function ProductGuideSection() {
  return (
    <section
      id="how-to-use"
      aria-label="How to use HEART"
      className="w-full py-16 md:py-24 bg-background text-foreground border-t border-border"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-16 md:space-y-20">
        {/* ── SECTION HEADER ─────────────────────────────────────────────────── */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-primary">
              Complete Usage Guide
            </p>
            <h2 className="mt-2.5 text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-foreground">
              How to set up and use HEART
            </h2>
            <p className="mt-3 text-sm sm:text-base text-muted-foreground leading-relaxed">
              Follow the end-to-end workflow below to wire your ESP32 node, stream live ECG and PPG
              waveforms into your browser, and generate a calibrated cardiac report.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs sm:text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              Start Monitoring
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/hardware"
              className="inline-flex items-center rounded-lg border border-border bg-card px-4 py-2.5 text-xs sm:text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              Hardware Docs
            </Link>
          </div>
        </div>

        {/* ── FLOW DIAGRAM 1: END-TO-END SYSTEM ARCHITECTURE ─────────────────── */}
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary font-semibold">
                Flow Diagram 01
              </p>
              <h3 className="mt-1 text-lg sm:text-xl font-semibold tracking-tight text-foreground">
                End-to-End Telemetry Pipeline
              </h3>
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">
              Hardware → Edge Firmware → Browser → Report
            </span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-stretch gap-3 lg:gap-0">
            {PIPELINE_NODES.map((node, idx) => {
              const Icon = node.icon;
              return (
                <div
                  key={node.step}
                  className="flex flex-col lg:flex-row lg:items-center flex-1 min-w-0"
                >
                  <div className="group flex-1 rounded-xl border border-border bg-background/70 p-4 transition-all duration-200 hover:border-primary/40 hover:bg-background hover:shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${node.accent}`}
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.8} />
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                        {node.step}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-foreground leading-snug">
                      {node.title}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-primary font-medium">
                      {node.subtitle}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                      {node.detail}
                    </p>
                  </div>

                  {idx < PIPELINE_NODES.length - 1 && (
                    <div
                      className="flex items-center justify-center py-1 lg:py-0 lg:px-2 shrink-0 text-primary/60"
                      aria-hidden="true"
                    >
                      <ArrowRight className="hidden lg:block h-4 w-4" />
                      <ArrowDown className="lg:hidden h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ── DETAILED 6-STEP USAGE GUIDE ────────────────────────────────────── */}
        <div>
          <div className="mb-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary font-semibold">
              Step-by-Step Instructions
            </p>
            <h3 className="mt-1 text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
              From unboxing to clinical PDF in six steps
            </h3>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {USAGE_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.step}
                  className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 transition-all duration-200 hover:border-primary/35 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
                        <Icon className="h-4 w-4" strokeWidth={1.85} />
                      </span>
                      <span className="font-mono text-xs font-semibold tracking-wider text-muted-foreground">
                        STEP {item.step}
                      </span>
                    </div>

                    <h4 className="text-base font-semibold tracking-tight text-foreground">
                      {item.title}
                    </h4>
                    <p className="mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-border/70 flex flex-col gap-2.5">
                    <p className="font-mono text-[11px] text-foreground/75 leading-snug">
                      <span className="text-primary font-semibold">Tip:</span> {item.tip}
                    </p>
                    {"action" in item && item.action && (
                      <Link
                        to={item.action.to}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline underline-offset-4 w-fit"
                      >
                        {item.action.label}
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* ── FLOW DIAGRAM 2: SIGNAL-QUALITY & SESSION DECISION TREE ─────────── */}
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary font-semibold">
                Flow Diagram 02
              </p>
              <h3 className="mt-1 text-lg sm:text-xl font-semibold tracking-tight text-foreground">
                Live Verification &amp; Safety Decision Flow
              </h3>
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">
              How HEART protects against false or noisy readings
            </span>
          </div>

          <div className="w-full overflow-x-auto pb-2">
            <svg
              viewBox="0 0 980 280"
              role="img"
              aria-label="Decision flow diagram showing connection check, byte check, optical finger contact verification, signal quality gate, 60-second baseline archiving, and fallback recovery branches"
              className="w-full min-w-[760px] h-auto"
            >
              <defs>
                <marker
                  id="arrow-teal"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" className="text-primary" />
                </marker>
                <marker
                  id="arrow-muted"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path
                    d="M 0 1 L 10 5 L 0 9 z"
                    fill="currentColor"
                    className="text-muted-foreground"
                  />
                </marker>
              </defs>

              {/* Main Horizontal Pass Connectors */}
              <g className="text-primary" stroke="currentColor" strokeWidth="1.6" fill="none">
                <line x1="168" y1="74" x2="216" y2="74" markerEnd="url(#arrow-teal)" />
                <line x1="364" y1="74" x2="412" y2="74" markerEnd="url(#arrow-teal)" />
                <line x1="560" y1="74" x2="608" y2="74" markerEnd="url(#arrow-teal)" />
                <line x1="756" y1="74" x2="804" y2="74" markerEnd="url(#arrow-teal)" />
              </g>

              {/* Downward Recovery Branch Connectors */}
              <g
                className="text-muted-foreground"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeDasharray="4 4"
                fill="none"
              >
                <line x1="290" y1="112" x2="290" y2="176" markerEnd="url(#arrow-muted)" />
                <line x1="486" y1="112" x2="486" y2="176" markerEnd="url(#arrow-muted)" />
                <line x1="682" y1="112" x2="682" y2="176" markerEnd="url(#arrow-muted)" />
              </g>

              {/* Branch Labels */}
              <g className="fill-primary font-mono text-[10px] font-semibold">
                <text x="192" y="64" textAnchor="middle">OK</text>
                <text x="388" y="64" textAnchor="middle">YES</text>
                <text x="584" y="64" textAnchor="middle">LOCK</text>
                <text x="780" y="64" textAnchor="middle">PASS</text>
              </g>
              <g className="fill-muted-foreground font-mono text-[10px]">
                <text x="298" y="148">0 B</text>
                <text x="494" y="148">NO / BLEED</text>
                <text x="690" y="148">NOISY</text>
              </g>

              {/* Node 1: Start / Connect */}
              <g>
                <rect
                  x="20"
                  y="36"
                  width="148"
                  height="76"
                  rx="12"
                  className="fill-background stroke-border"
                  strokeWidth="1.4"
                />
                <text x="94" y="64" textAnchor="middle" className="fill-primary font-mono text-[10px] font-semibold">
                  START
                </text>
                <text x="94" y="83" textAnchor="middle" className="fill-foreground text-[13px] font-semibold">
                  Connect ESP32
                </text>
                <text x="94" y="99" textAnchor="middle" className="fill-muted-foreground text-[10px]">
                  USB Serial / WS :81
                </text>
              </g>

              {/* Node 2: Bytes Check */}
              <g>
                <rect
                  x="216"
                  y="36"
                  width="148"
                  height="76"
                  rx="12"
                  className="fill-background stroke-primary/50"
                  strokeWidth="1.4"
                />
                <text x="290" y="64" textAnchor="middle" className="fill-primary font-mono text-[10px] font-semibold">
                  CHECK 1
                </text>
                <text x="290" y="83" textAnchor="middle" className="fill-foreground text-[13px] font-semibold">
                  Bytes Flowing?
                </text>
                <text x="290" y="99" textAnchor="middle" className="fill-muted-foreground text-[10px]">
                  115200 baud · CRLF/CR
                </text>
              </g>

              {/* Node 3: Optical Contact */}
              <g>
                <rect
                  x="412"
                  y="36"
                  width="148"
                  height="76"
                  rx="12"
                  className="fill-background stroke-primary/50"
                  strokeWidth="1.4"
                />
                <text x="486" y="64" textAnchor="middle" className="fill-primary font-mono text-[10px] font-semibold">
                  CHECK 2
                </text>
                <text x="486" y="83" textAnchor="middle" className="fill-foreground text-[13px] font-semibold">
                  Finger Contact?
                </text>
                <text x="486" y="99" textAnchor="middle" className="fill-muted-foreground text-[10px]">
                  IR/RED physical gate
                </text>
              </g>

              {/* Node 4: SQI Gate */}
              <g>
                <rect
                  x="608"
                  y="36"
                  width="148"
                  height="76"
                  rx="12"
                  className="fill-background stroke-primary/50"
                  strokeWidth="1.4"
                />
                <text x="682" y="64" textAnchor="middle" className="fill-primary font-mono text-[10px] font-semibold">
                  CHECK 3
                </text>
                <text x="682" y="83" textAnchor="middle" className="fill-foreground text-[13px] font-semibold">
                  SQI Quality Gate
                </text>
                <text x="682" y="99" textAnchor="middle" className="fill-muted-foreground text-[10px]">
                  Neural + rule check
                </text>
              </g>

              {/* Node 5: Live Output & 60s Archive */}
              <g>
                <rect
                  x="804"
                  y="36"
                  width="156"
                  height="76"
                  rx="12"
                  className="fill-primary/10 stroke-primary"
                  strokeWidth="1.6"
                />
                <text x="882" y="64" textAnchor="middle" className="fill-primary font-mono text-[10px] font-semibold">
                  OUTPUT
                </text>
                <text x="882" y="83" textAnchor="middle" className="fill-foreground text-[13px] font-semibold">
                  60s Baseline &amp; AI
                </text>
                <text x="882" y="99" textAnchor="middle" className="fill-muted-foreground text-[10px]">
                  Save record · Export PDF
                </text>
              </g>

              {/* Recovery Node 2: Wake Serial */}
              <g>
                <rect
                  x="216"
                  y="176"
                  width="148"
                  height="72"
                  rx="12"
                  className="fill-status-warn-bg stroke-status-warn-border"
                  strokeWidth="1.2"
                />
                <text x="290" y="203" textAnchor="middle" className="fill-status-warn font-mono text-[10px] font-semibold">
                  AUTO-RECOVERY
                </text>
                <text x="290" y="221" textAnchor="middle" className="fill-foreground text-[12px] font-semibold">
                  Auto-Wake DTR/RTS
                </text>
                <text x="290" y="236" textAnchor="middle" className="fill-muted-foreground text-[10px]">
                  Or click Wake Serial
                </text>
              </g>

              {/* Recovery Node 3: 30s Hold */}
              <g>
                <rect
                  x="412"
                  y="176"
                  width="148"
                  height="72"
                  rx="12"
                  className="fill-status-info-bg stroke-status-info-border"
                  strokeWidth="1.2"
                />
                <text x="486" y="203" textAnchor="middle" className="fill-status-info font-mono text-[10px] font-semibold">
                  SMOOTH HOLD
                </text>
                <text x="486" y="221" textAnchor="middle" className="fill-foreground text-[12px] font-semibold">
                  Pause &amp; Hold 30s
                </text>
                <text x="486" y="236" textAnchor="middle" className="fill-muted-foreground text-[10px]">
                  Resumes exact second
                </text>
              </g>

              {/* Recovery Node 4: Reject Noisy Window */}
              <g>
                <rect
                  x="608"
                  y="176"
                  width="148"
                  height="72"
                  rx="12"
                  className="fill-status-critical-bg stroke-status-critical-border"
                  strokeWidth="1.2"
                />
                <text x="682" y="203" textAnchor="middle" className="fill-status-critical font-mono text-[10px] font-semibold">
                  SAFEGUARD
                </text>
                <text x="682" y="221" textAnchor="middle" className="fill-foreground text-[12px] font-semibold">
                  Skip Noisy Window
                </text>
                <text x="682" y="236" textAnchor="middle" className="fill-muted-foreground text-[10px]">
                  Zero fake BPM / SpO₂
                </text>
              </g>
            </svg>
          </div>
        </div>

        {/* ── QUICK TROUBLESHOOTING STRIP ────────────────────────────────────── */}
        <div className="rounded-2xl border border-border bg-card/60 p-6 sm:p-8">
          <div className="flex items-center gap-2.5 mb-5">
            <AlertTriangle className="h-4 w-4 text-status-warn shrink-0" />
            <h3 className="text-base sm:text-lg font-semibold text-foreground">
              Quick troubleshooting checklist
            </h3>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {TROUBLESHOOT_ITEMS.map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-border bg-background p-4 space-y-1.5"
              >
                <p className="text-sm font-semibold text-foreground">{item.title}</p>
                <p className="text-xs text-muted-foreground">
                  <strong className="text-foreground/80">Why:</strong> {item.cause}
                </p>
                <p className="text-xs text-muted-foreground">
                  <strong className="text-primary">Fix:</strong> {item.fix}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
