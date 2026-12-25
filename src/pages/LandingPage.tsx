import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Play,
  Pause,
  Star,
  X,
  ArrowRight,
  Volume2,
  VolumeX,
  Film,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ProductGuideSection } from "@/components/landing/ProductGuideSection";

interface ShowcaseSlide {
  id: number;
  title: string;
  cardTitle: string;
  category: string;
  description: string;
  scoreLabel: string;
  scorePercent: string;
  stars: number;
  videoStart: number;
  thumb: string;
  ctaTo: "/dashboard" | "/analysis" | "/hardware";
  ctaLabel: string;
  badge: string;
}

const SLIDES: ShowcaseSlide[] = [
  {
    id: 0,
    title: "HEART",
    cardTitle: "Ear-to-Heart",
    category: "Biomedical Telemetry",
    description:
      "A non-invasive auricular monitoring platform uniting synchronous AD8232 ECG and MAX30102 optical PPG capture on ESP32 hardware. Stream calibrated waveforms straight into your browser over USB Serial or Wi-Fi WebSocket with zero cloud dependency.",
    scoreLabel: "SIGNAL FIDELITY",
    scorePercent: "97.4%",
    stars: 4.5,
    videoStart: 0,
    thumb: "/images/cinema-thumb-0.jpg",
    ctaTo: "/dashboard",
    ctaLabel: "Open Dashboard",
    badge: "ESP32 · 115200 BAUD",
  },
  {
    id: 1,
    title: "OPTICAL PPG",
    cardTitle: "Optical PPG",
    category: "MAX30102 · SpO₂",
    description:
      "Dual-wavelength infrared and red illumination samples capillary blood volume changes at the earlobe. Built-in optical contact gating and 4× FIFO oversampling reject ambient light bleed before reporting heart rate and oxygen saturation.",
    scoreLabel: "CONTACT ACCURACY",
    scorePercent: "96.8%",
    stars: 4.5,
    videoStart: 4,
    thumb: "/images/cinema-thumb-1.jpg",
    ctaTo: "/dashboard",
    ctaLabel: "Inspect PPG Stream",
    badge: "IR / RED · 25 SPS FIFO",
  },
  {
    id: 2,
    title: "AURICULAR ECG",
    cardTitle: "Auricular ECG",
    category: "AD8232 · Lead-II",
    description:
      "Differential tragus-to-mastoid biopotential acquisition resolves P-Q-R-S-T morphology with active lead-off detection. Bandpass conditioning isolates cardiac electrical events for real-time R-peak tracking and HRV analysis.",
    scoreLabel: "LEAD-II STABILITY",
    scorePercent: "98.1%",
    stars: 5,
    videoStart: 8,
    thumb: "/images/cinema-thumb-2.jpg",
    ctaTo: "/hardware",
    ctaLabel: "View Pinout",
    badge: "500 HZ · 0.5–40 HZ",
  },
  {
    id: 3,
    title: "SENSOR FUSION",
    cardTitle: "Sensor Fusion",
    category: "BMI323 · LM35 · AI",
    description:
      "Six-axis inertial motion and thermal channels converge with electrical and optical streams inside a single calibrated pipeline. Motion-aware signal quality gating prevents noisy segments from triggering false cardiac alerts.",
    scoreLabel: "GATE PRECISION",
    scorePercent: "95.9%",
    stars: 4.5,
    videoStart: 12,
    thumb: "/images/cinema-thumb-3.jpg",
    ctaTo: "/analysis",
    ctaLabel: "Open Risk Module",
    badge: "6-DOF IMU · THERMAL",
  },
  {
    id: 4,
    title: "EDGE AI SUITE",
    cardTitle: "Edge AI Suite",
    category: "Calibrated Inference",
    description:
      "Multi-stage neural signal quality assessment screens every incoming window prior to arrhythmia and cardiac risk scoring. Run live inference against the local FastAPI engine or switch seamlessly to offline ONNX fallback.",
    scoreLabel: "ENSEMBLE SCORE",
    scorePercent: "97.2%",
    stars: 4.5,
    videoStart: 16,
    thumb: "/images/cinema-thumb-0.jpg",
    ctaTo: "/analysis",
    ctaLabel: "Explore AI Suite",
    badge: "SQI + ONNX + FASTAPI",
  },
];

function ScoreStars({ rating }: { rating: number }) {
  return (
    <div className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => {
        const filled = rating >= i;
        const half = !filled && rating >= i - 0.5;
        return (
          <Star
            key={i}
            className={cn(
              "h-4 w-4 transition-colors",
              filled
                ? "fill-primary text-primary"
                : half
                  ? "fill-primary/50 text-primary"
                  : "fill-transparent text-foreground/25",
            )}
            strokeWidth={1.6}
          />
        );
      })}
    </div>
  );
}

export function LandingPage() {
  const heroVideoRef = useRef<HTMLVideoElement>(null);
  const modalVideoRef = useRef<HTMLVideoElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isHeroPlaying, setIsHeroPlaying] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSrc, setModalSrc] = useState<"/videos/heart-cinema-loop.mp4" | "/videos/process-video.mp4">("/videos/heart-cinema-loop.mp4");
  const [modalMuted, setModalMuted] = useState(true);

  const activeSlide = SLIDES[activeIndex] ?? SLIDES[0]!;

  // Sync hero background video autoplay + chapter tracking
  useEffect(() => {
    const el = heroVideoRef.current;
    if (!el || videoFailed) return;

    el.play()
      .then(() => setIsHeroPlaying(true))
      .catch(() => setIsHeroPlaying(false));

    const onTimeUpdate = () => {
      if (!el.duration || !Number.isFinite(el.duration)) return;
      const t = el.currentTime;
      const chapter = Math.min(SLIDES.length - 1, Math.floor(t / 4));
      setActiveIndex(chapter);
    };
    const onPlay = () => setIsHeroPlaying(true);
    const onPause = () => setIsHeroPlaying(false);

    el.addEventListener("timeupdate", onTimeUpdate);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    return () => {
      el.removeEventListener("timeupdate", onTimeUpdate);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
    };
  }, [videoFailed]);

  // Close modal with Escape & pause background video while modal is open
  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    heroVideoRef.current?.pause();
    return () => {
      window.removeEventListener("keydown", onKey);
      heroVideoRef.current?.play().catch(() => {});
    };
  }, [modalOpen]);

  const handleSelectSlide = (idx: number) => {
    setActiveIndex(idx);
    const el = heroVideoRef.current;
    if (el && !videoFailed) {
      el.currentTime = SLIDES[idx]?.videoStart ?? 0;
      el.play().catch(() => {});
    }
  };

  const handleToggleHeroPlay = () => {
    const el = heroVideoRef.current;
    if (!el || videoFailed) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const handleOpenModal = (src: "/videos/heart-cinema-loop.mp4" | "/videos/process-video.mp4" = "/videos/heart-cinema-loop.mp4") => {
    setModalSrc(src);
    setModalOpen(true);
  };

  return (
    <div className="flex flex-col w-full overflow-x-hidden bg-background text-foreground">
      {/* ═══════════════════════════════════════════════════════════════════════
          FULL-SCREEN SEAMLESS HERO STAGE
          (Video background color matches exact --background #F4F7F9 & feathers
           invisibly into the website canvas — feels native, not like a player)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section
        aria-label="HEART Cinematic Introduction"
        className="relative w-full min-h-[calc(100vh-4rem)] lg:h-[calc(100vh-4.25rem)] lg:min-h-[640px] flex flex-col justify-between overflow-hidden bg-background"
      >
        {/* Seamless Full-Bleed Animated Background Visual (occupies full screen width) */}
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{
            WebkitMaskImage:
              "linear-gradient(90deg, transparent 18%, black 48%, black 100%)",
            maskImage:
              "linear-gradient(90deg, transparent 18%, black 48%, black 100%)",
          }}
        >
          {!videoFailed ? (
            <video
              ref={heroVideoRef}
              src="/videos/heart-cinema-loop.mp4"
              poster="/images/heart-cinema-poster.jpg"
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              onError={() => setVideoFailed(true)}
              className="h-full w-full object-cover object-right select-none mix-blend-multiply dark:mix-blend-screen dark:invert dark:hue-rotate-180 dark:brightness-[0.80] dark:contrast-[1.08]"
            />
          ) : (
            <img
              src="/images/heart-cinema-poster.jpg"
              alt="Ear-to-Heart auricular monitoring sculpture"
              className="h-full w-full object-cover object-right select-none mix-blend-multiply dark:mix-blend-screen dark:invert dark:hue-rotate-180 dark:brightness-[0.80] dark:contrast-[1.08]"
            />
          )}
        </div>

        {/* Soft seamless edge melt at top & bottom (eliminates any horizontal seam) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-background to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-background/90 via-background/35 to-transparent" />

        {/* LEFT-SIDE VERTICAL SLIDE INDICATORS */}
        <div
          className="hidden md:flex flex-col items-center gap-3.5 absolute left-5 lg:left-7 top-1/2 -translate-y-1/2 z-20"
          role="tablist"
          aria-label="Hero showcase slides"
        >
          {SLIDES.map((slide, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Show ${slide.cardTitle}`}
                onClick={() => handleSelectSlide(idx)}
                className="group relative flex h-7 w-7 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {isActive ? (
                  <>
                    <span className="absolute inset-0 rounded-full border border-primary/85 transition-transform duration-300 scale-100" />
                    <span className="h-2 w-2 rounded-full bg-primary transition-all duration-300" />
                  </>
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground/25 transition-all duration-200 group-hover:bg-primary/70 group-hover:scale-125" />
                )}
              </button>
            );
          })}

          <div className="mt-10 hidden xl:flex flex-col items-center gap-2 text-muted-foreground">
            <button
              type="button"
              onClick={handleToggleHeroPlay}
              aria-label={isHeroPlaying ? "Pause background motion" : "Play background motion"}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card/70 backdrop-blur-sm transition hover:bg-card hover:text-foreground"
            >
              {isHeroPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 ml-0.5" />}
            </button>
            <span className="h-10 w-px bg-border" />
          </div>
        </div>

        {/* MAIN LEFT-SIDE FEATURE COPY */}
        <div className="relative z-10 flex-1 flex items-center w-full max-w-[1440px] mx-auto px-6 sm:px-10 md:pl-20 lg:pl-24 lg:pr-12 pt-12 pb-6">
          <div
            key={activeSlide.id}
            className="w-full max-w-[540px] space-y-5 animate-fade-in"
          >
            <h1 className="text-4xl sm:text-5xl md:text-6xl xl:text-[4.25rem] font-extrabold tracking-[-0.03em] leading-[1.0] text-foreground uppercase">
              {activeSlide.title}
            </h1>

            <p className="text-sm sm:text-[15.5px] leading-[1.7] text-foreground/80 max-w-[46ch]">
              {activeSlide.description}
            </p>

            {/* SCORE ROW (harmonized high-contrast teal/navy) */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-foreground">
                {activeSlide.scoreLabel}:
              </span>
              <ScoreStars rating={activeSlide.stars} />
              <span className="font-mono text-sm font-bold text-primary">
                {activeSlide.scorePercent}
              </span>
            </div>

            {/* PRIMARY ACTION CTA */}
            <div className="flex flex-wrap items-center gap-4 pt-3">
              <Link
                to={activeSlide.ctaTo}
                className="group inline-flex items-center gap-3 rounded-full bg-primary pl-6 pr-2.5 py-2.5 text-xs sm:text-[13px] font-semibold tracking-[0.06em] text-primary-foreground shadow-[0_12px_28px_-10px_rgba(13,110,107,0.45)] transition-all duration-300 hover:bg-primary-hover hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>{activeSlide.ctaLabel}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-primary transition-transform duration-300 group-hover:translate-x-0.5">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            </div>
          </div>
        </div>

        {/* BOTTOM SHOWCASE CAROUSEL BAR (matched seamlessly to theme background) */}
        <div className="relative z-20 w-full px-0 sm:px-6 lg:px-12 pt-4 pb-0 sm:pb-0">
          <div className="mx-auto max-w-[1160px] rounded-t-2xl border border-b-0 border-border bg-background/80 backdrop-blur-md shadow-[0_-12px_36px_-18px_rgba(15,35,60,0.12)] px-3 py-3 sm:px-5 sm:py-3.5">
            <div className="flex gap-3 overflow-x-auto pb-1 sm:pb-0 sm:grid sm:grid-cols-4 sm:gap-4 scrollbar-none">
              {SLIDES.slice(0, 4).map((slide, idx) => {
                const isActive = idx === activeIndex || (activeIndex === 4 && idx === 0);
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => handleSelectSlide(idx)}
                    className={cn(
                      "group flex items-center gap-3 shrink-0 w-[235px] sm:w-auto rounded-xl p-2 text-left transition-all duration-300 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isActive
                        ? "bg-card border-primary/45 shadow-sm"
                        : "bg-transparent border-transparent hover:bg-card/70 hover:border-border",
                    )}
                  >
                    <img
                      src={slide.thumb}
                      alt={slide.cardTitle}
                      loading="lazy"
                      className="h-14 w-14 sm:h-16 sm:w-16 rounded-lg object-cover shrink-0 border border-border transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground leading-tight">
                        {slide.cardTitle}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {slide.category}
                      </p>
                      <span className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-foreground/75 group-hover:text-primary transition-colors">
                        More
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary/12 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                          <Play className="h-2 w-2 fill-current ml-[1px]" />
                        </span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          BOTTOM PROCESS OVERVIEW VIDEO (Kept at the bottom of main page)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section className="w-full py-16 md:py-20 bg-background text-foreground border-t border-border">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div className="max-w-xl">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-primary">
                Process Walkthrough
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-foreground">
                See the process in action
              </h2>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                Full visual overview of ear-based PPG and ECG capture converging into cardiac risk assessment.
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleOpenModal("/videos/process-video.mp4")}
              className="inline-flex items-center gap-2 self-start sm:self-auto rounded-lg border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-accent transition-colors"
            >
              <Film className="h-3.5 w-3.5 text-primary" />
              Open Theater Mode
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-[#e4e9ef] shadow-[0_20px_50px_-28px_rgba(15,29,48,0.2)]">
            <video
              className="block w-full aspect-video object-cover"
              src="/videos/process-video.mp4"
              autoPlay
              loop
              muted
              playsInline
              controls
              preload="metadata"
              aria-label="Ear-to-Heart process overview video"
            />
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          DETAILED HOW-TO-USE GUIDE & FLOW DIAGRAMS
         ═══════════════════════════════════════════════════════════════════════ */}
      <ProductGuideSection />

      {/* ═══════════════════════════════════════════════════════════════════════
          CINEMATIC FULL-SCREEN VIDEO PLAYER MODAL
         ═══════════════════════════════════════════════════════════════════════ */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cinematic video player"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4 sm:p-8 backdrop-blur-md animate-fade-in"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="relative w-full max-w-5xl overflow-hidden rounded-2xl border border-white/15 bg-[#12100e] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Bar */}
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalSrc("/videos/heart-cinema-loop.mp4")}
                  className={cn(
                    "rounded-full px-3.5 py-1 text-xs font-semibold transition-colors",
                    modalSrc === "/videos/heart-cinema-loop.mp4"
                      ? "bg-primary text-primary-foreground"
                      : "bg-white/10 text-white/75 hover:bg-white/15 hover:text-white",
                  )}
                >
                  HEART Showcase (20s)
                </button>
                <button
                  type="button"
                  onClick={() => setModalSrc("/videos/process-video.mp4")}
                  className={cn(
                    "rounded-full px-3.5 py-1 text-xs font-semibold transition-colors",
                    modalSrc === "/videos/process-video.mp4"
                      ? "bg-primary text-primary-foreground"
                      : "bg-white/10 text-white/75 hover:bg-white/15 hover:text-white",
                  )}
                >
                  Process Overview (10s)
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalMuted((m) => !m)}
                  aria-label={modalMuted ? "Unmute video" : "Mute video"}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white transition-colors"
                >
                  {modalMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close video player"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <video
              ref={modalVideoRef}
              key={modalSrc}
              src={modalSrc}
              controls
              autoPlay
              loop
              muted={modalMuted}
              playsInline
              className="block w-full aspect-video bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
