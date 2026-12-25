import { cn } from "@/lib/utils";

export type PillTone = "ok" | "warn" | "error" | "info" | "idle";

const tones: Record<PillTone, { pill: string; dot: string; pulse: boolean }> = {
  ok: {
    pill: "border-status-ok-border bg-status-ok-bg text-status-ok",
    dot: "bg-status-ok",
    pulse: true,
  },
  warn: {
    pill: "border-status-warn-border bg-status-warn-bg text-status-warn",
    dot: "bg-status-warn",
    pulse: false,
  },
  error: {
    pill: "border-status-critical-border bg-status-critical-bg text-status-critical",
    dot: "bg-status-critical",
    pulse: false,
  },
  info: {
    pill: "border-status-info-border bg-status-info-bg text-status-info",
    dot: "bg-status-info",
    pulse: false,
  },
  idle: {
    pill: "border-status-idle-border bg-status-idle-bg text-status-idle",
    dot: "bg-status-idle",
    pulse: false,
  },
};

export function StatusPill({
  tone,
  children,
  className,
}: {
  tone: PillTone;
  children: React.ReactNode;
  className?: string;
}) {
  const { pill, dot, pulse } = tones[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5",
        "font-mono text-[10px] font-semibold tracking-widest uppercase",
        "transition-colors duration-200",
        pill,
        className,
      )}
      style={{ boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.12)" }}
    >
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full flex-shrink-0", dot, pulse && "animate-pulse-dot")}
      />
      {children}
    </span>
  );
}
