import React from "react";

export function AuthWaveformGraphic({ className = "" }: { className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl border border-border bg-card-elevated p-5 shadow-md ${className}`}>
      {/* Clinical ECG Blueprint Grid Overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: `linear-gradient(var(--signal-grid) 1px, transparent 1px), linear-gradient(90deg, var(--signal-grid) 1px, transparent 1px)`,
          backgroundSize: "18px 18px",
        }}
      />

      {/* Header Info */}
      <div className="relative z-10 flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary" />
          </span>
          <span className="text-xs font-mono font-medium tracking-wider text-muted-foreground uppercase">
            Live Telemetry • Channel A1
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] text-status-ok bg-status-ok-bg border border-status-ok-border px-2.5 py-0.5 rounded-full font-semibold">
          <span>72 BPM</span>
          <span className="text-muted-foreground">•</span>
          <span>99% SpO₂</span>
        </div>
      </div>

      {/* ECG Medical Waveform SVG */}
      <div className="relative z-10 h-28 w-full flex items-center">
        <svg
          viewBox="0 0 600 120"
          className="w-full h-full text-signal-ecg"
          preserveAspectRatio="none"
          fill="none"
        >
          {/* Subtle ghost trace line */}
          <path
            d="M0,60 L70,60 L85,45 L100,75 L115,60 L140,60 L155,20 L168,110 L182,5 L195,85 L210,60 L240,60 L260,52 L280,68 L300,60 L370,60 L385,45 L400,75 L415,60 L440,60 L455,20 L468,110 L482,5 L495,85 L510,60 L540,60 L560,52 L580,68 L600,60"
            stroke="var(--signal-grid)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Active Calibrated ECG Trace */}
          <path
            d="M0,60 L70,60 L85,45 L100,75 L115,60 L140,60 L155,20 L168,110 L182,5 L195,85 L210,60 L240,60 L260,52 L280,68 L300,60 L370,60 L385,45 L400,75 L415,60 L440,60 L455,20 L468,110 L482,5 L495,85 L510,60 L540,60 L560,52 L580,68 L600,60"
            stroke="url(#ecgGradient)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <defs>
            <linearGradient id="ecgGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--signal-ecg)" stopOpacity="0.45" />
              <stop offset="45%" stopColor="var(--signal-ecg)" stopOpacity="0.95" />
              <stop offset="100%" stopColor="var(--signal-ir)" stopOpacity="0.9" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Footer Metrics */}
      <div className="relative z-10 grid grid-cols-3 gap-2 pt-2 border-t border-border text-center font-mono text-[10px]">
        <div>
          <span className="text-muted-foreground block">QRS Duration</span>
          <span className="text-foreground font-semibold">88 ms</span>
        </div>
        <div>
          <span className="text-muted-foreground block">QT Interval</span>
          <span className="text-foreground font-semibold">395 ms</span>
        </div>
        <div>
          <span className="text-muted-foreground block">Rhythm Quality</span>
          <span className="text-status-ok font-semibold">Optimal 98%</span>
        </div>
      </div>
    </div>
  );
}
