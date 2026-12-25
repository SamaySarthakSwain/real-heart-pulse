import { useEffect, useRef, useState } from "react";
import type { RingBuffer } from "@/utils/buffers";
import { useSensorStore } from "@/store/sensorStore";

interface Props {
  buffer: RingBuffer;
  color: string;
  label: string;
  windowSeconds: number;
  height?: number;
  paused?: boolean;
  emptyMessage: string;
  hasData: boolean;
  fillWidth?: boolean;
  gradcamAttribution?: number[] | null;
  enableAiVision?: boolean;
}

/**
 * Hospital-Grade Real-Time Animated Waveform Chart
 * - Reverse-scans RingBuffer (O(window) instead of O(capacity))
 * - Preserves min/max peak envelopes when decimating dense signals
 * - Reacts to Light/Dark theme toggles without restarting rAF loops
 * - Throttles idle draws (~15fps) when waiting for sensor contact
 */
export function WaveformChart({
  buffer,
  color,
  label,
  windowSeconds,
  height = 180,
  paused = false,
  emptyMessage,
  hasData,
  fillWidth = false,
  gradcamAttribution = null,
  enableAiVision = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<number>(0);

  const minSmoothedRef = useRef<number>(0);
  const maxSmoothedRef = useRef<number>(100);
  const scaleInitializedRef = useRef<boolean>(false);
  const sweepPosRef = useRef<number>(0);
  const lastIdleDrawRef = useRef<number>(0);

  const hasDataRef = useRef<boolean>(hasData);
  const gradcamRef = useRef<number[] | null>(gradcamAttribution);
  const aiVisionRef = useRef<boolean>(enableAiVision);
  const renderErrorReportedRef = useRef<boolean>(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    hasDataRef.current = hasData;
    if (!hasData) {
      scaleInitializedRef.current = false;
    } else if (renderError) {
      renderErrorReportedRef.current = false;
      setRenderError(null);
    }
  }, [hasData, renderError]);

  useEffect(() => {
    gradcamRef.current = gradcamAttribution;
  }, [gradcamAttribution]);

  useEffect(() => {
    aiVisionRef.current = enableAiVision;
  }, [enableAiVision]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const readThemeColors = () => {
      const styles = getComputedStyle(canvas);
      return {
        gridColor: styles.getPropertyValue("--signal-grid").trim() || "rgba(148, 163, 184, 0.15)",
        rawStroke: styles.getPropertyValue(color).trim() || "#0D6E6B",
        isDark: document.documentElement.classList.contains("dark"),
      };
    };

    let theme = readThemeColors();
    const observer =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => {
            theme = readThemeColors();
          })
        : null;
    observer?.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    const draw = () => {
      if (typeof document !== "undefined" && document.hidden) {
        if (!paused) frameRef.current = requestAnimationFrame(draw);
        return;
      }

      const wallNow = Date.now();
      const activeData = hasDataRef.current && buffer.size > 1;
      // Throttle idle baseline animation to ~15 FPS so waiting charts cost minimal CPU/GPU
      if (!activeData && wallNow - lastIdleDrawRef.current < 66) {
        if (!paused) frameRef.current = requestAnimationFrame(draw);
        return;
      }
      if (!activeData) lastIdleDrawRef.current = wallNow;

      try {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const width = canvas.clientWidth;
        if (width <= 0) {
          if (!paused) frameRef.current = requestAnimationFrame(draw);
          return;
        }

        const targetW = Math.min(4096, Math.max(1, Math.floor(width * dpr)));
        const targetH = Math.min(2048, Math.max(1, Math.floor(height * dpr)));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        const { gridColor, rawStroke, isDark } = theme;

        // 1. Hospital Calibrated Grid
        ctx.strokeStyle = gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const vSpacing = width / 12;
        for (let x = 0; x <= width; x += vSpacing) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
        }
        const hSpacing = height / 5;
        for (let y = 0; y <= height; y += hSpacing) {
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
        }
        ctx.stroke();

        // Sweeper highlight
        sweepPosRef.current = (sweepPosRef.current + (activeData ? 0.9 : 0.4)) % width;
        const sweepGradient = ctx.createLinearGradient(
          sweepPosRef.current - 40,
          0,
          sweepPosRef.current,
          0,
        );
        sweepGradient.addColorStop(0, "rgba(255, 255, 255, 0)");
        sweepGradient.addColorStop(1, "rgba(255, 255, 255, 0.04)");
        ctx.fillStyle = sweepGradient;
        ctx.fillRect(sweepPosRef.current - 40, 0, 40, height);

        const size = buffer.size;
        const windowMs = Math.max(100, windowSeconds * 1000);

        if (activeData) {
          const lastBufferTime = buffer.timeAt(size - 1);
          const elapsedSinceLast = Math.max(0, wallNow - lastBufferTime);
          const renderNow = lastBufferTime + Math.min(elapsedSinceLast, 3000);

          let targetMin = Infinity;
          let targetMax = -Infinity;
          const reversedRaw: Array<{ t: number; v: number }> = [];

          // Reverse-scan from newest sample and stop as soon as we pass windowMs + 200ms
          for (let i = size - 1; i >= 0; i--) {
            const t = buffer.timeAt(i);
            if (!Number.isFinite(t)) continue;
            if (renderNow - t > windowMs + 200) break;
            const v = buffer.at(i);
            if (!Number.isFinite(v)) continue;
            if (v < targetMin) targetMin = v;
            if (v > targetMax) targetMax = v;
            reversedRaw.push({ t, v });
          }

          reversedRaw.reverse();
          // Enforce monotonic ordering forward
          const rawPoints: Array<{ t: number; v: number }> = [];
          let lastT = -Infinity;
          for (let i = 0; i < reversedRaw.length; i++) {
            const p = reversedRaw[i]!;
            const monoT = p.t < lastT ? lastT : p.t;
            lastT = monoT;
            rawPoints.push({ t: monoT, v: p.v });
          }

          // Decimate if >600 points (preserving local min/max peaks)
          let validPoints = rawPoints;
          if (rawPoints.length > 600) {
            const bucketSize = Math.ceil(rawPoints.length / 300);
            const decimated: Array<{ t: number; v: number }> = [];
            for (let b = 0; b < rawPoints.length; b += bucketSize) {
              const end = Math.min(rawPoints.length, b + bucketSize);
              let minPt = rawPoints[b]!;
              let maxPt = rawPoints[b]!;
              for (let k = b + 1; k < end; k++) {
                const p = rawPoints[k]!;
                if (p.v < minPt.v) minPt = p;
                if (p.v > maxPt.v) maxPt = p;
              }
              if (minPt.t <= maxPt.t) {
                decimated.push(minPt);
                if (maxPt !== minPt) decimated.push(maxPt);
              } else {
                decimated.push(maxPt);
                if (minPt !== maxPt) decimated.push(minPt);
              }
            }
            validPoints = decimated;
          }

          if (validPoints.length >= 2 && Number.isFinite(targetMin) && Number.isFinite(targetMax)) {
            if (
              !scaleInitializedRef.current ||
              !Number.isFinite(minSmoothedRef.current) ||
              !Number.isFinite(maxSmoothedRef.current)
            ) {
              minSmoothedRef.current = targetMin;
              maxSmoothedRef.current = targetMax;
              scaleInitializedRef.current = true;
            } else {
              minSmoothedRef.current += (targetMin - minSmoothedRef.current) * 0.14;
              maxSmoothedRef.current += (targetMax - maxSmoothedRef.current) * 0.14;
            }

            const currentMin = minSmoothedRef.current;
            const minSpan = fillWidth ? 2 : 20;
            const currentMax = Math.max(maxSmoothedRef.current, currentMin + minSpan);
            const span = currentMax - currentMin || 1;

            const timeMin = validPoints[0]!.t;
            const timeMax = validPoints[validPoints.length - 1]!.t;
            const timeSpanMs = fillWidth ? Math.max(timeMax - timeMin, 100) : windowMs;
            const paddingY = 12;
            const drawHeight = height - paddingY * 2;

            const screenPoints: Array<{ x: number; y: number }> = [];
            for (let i = 0; i < validPoints.length; i++) {
              const pt = validPoints[i]!;
              const x = fillWidth
                ? ((pt.t - timeMin) / timeSpanMs) * width
                : width - ((renderNow - pt.t) / timeSpanMs) * width;
              const y = height - paddingY - ((pt.v - currentMin) / span) * drawHeight;
              if (Number.isFinite(x) && Number.isFinite(y)) {
                screenPoints.push({ x, y });
              }
            }

            const n = screenPoints.length;
            const gradcam = gradcamRef.current;
            const camLen = gradcam?.length || 0;
            const showAi = aiVisionRef.current && camLen > 0;

            if (n >= 2) {
              const fillGradient = ctx.createLinearGradient(0, paddingY, 0, height);
              fillGradient.addColorStop(0, hexToRgba(rawStroke, 0.22));
              fillGradient.addColorStop(0.7, hexToRgba(rawStroke, 0.06));
              fillGradient.addColorStop(1, hexToRgba(rawStroke, 0.0));

              ctx.save();
              ctx.beginPath();
              ctx.moveTo(screenPoints[0]!.x, height);
              ctx.lineTo(screenPoints[0]!.x, screenPoints[0]!.y);

              for (let i = 0; i < n - 1; i++) {
                const p0 = screenPoints[i]!;
                const p1 = screenPoints[i + 1]!;
                const midX = (p0.x + p1.x) / 2;
                const midY = (p0.y + p1.y) / 2;
                ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
              }
              ctx.lineTo(screenPoints[n - 1]!.x, screenPoints[n - 1]!.y);
              ctx.lineTo(screenPoints[n - 1]!.x, height);
              ctx.closePath();
              ctx.fillStyle = fillGradient;
              ctx.fill();
              ctx.restore();
            }

            ctx.save();
            ctx.lineCap = "round";
            ctx.lineJoin = "round";

            let runStyle = "";
            let runColor = rawStroke;
            let runWidth = 2.2;
            let runStarted = false;
            let prevEndX = screenPoints[0]?.x ?? 0;
            let prevEndY = screenPoints[0]?.y ?? 0;

            const flushRun = () => {
              if (!runStarted) return;
              ctx.strokeStyle = runColor;
              ctx.lineWidth = runWidth;
              ctx.stroke();
              runStarted = false;
            };

            for (let i = 0; i < n - 1; i++) {
              const p0 = screenPoints[i]!;
              const p1 = screenPoints[i + 1]!;

              let segColor = rawStroke;
              let segWidth = 2.2;

              if (showAi && gradcam) {
                const camIdx = Math.floor((i / n) * camLen);
                const attr = gradcam[camIdx] ?? 0;
                if (attr > 0.65) {
                  segColor = "#ef4444";
                  segWidth = 2.8;
                } else if (attr > 0.35) {
                  segColor = "#f59e0b";
                  segWidth = 2.4;
                }
              }

              const styleKey = `${segColor}|${segWidth}`;
              if (styleKey !== runStyle) {
                flushRun();
                runStyle = styleKey;
                runColor = segColor;
                runWidth = segWidth;
                ctx.beginPath();
                ctx.moveTo(prevEndX, prevEndY);
                runStarted = true;
              }

              const midX = (p0.x + p1.x) / 2;
              const midY = (p0.y + p1.y) / 2;
              ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
              prevEndX = midX;
              prevEndY = midY;
              if (i === n - 2) {
                ctx.lineTo(p1.x, p1.y);
              }
            }
            flushRun();
            ctx.restore();

            // Leading-Edge Animated Beacon (no expensive shadowBlur)
            const latestPoint = screenPoints[n - 1]!;
            if (latestPoint && latestPoint.x <= width + 5) {
              const pulse = (Math.sin(wallNow * 0.007) + 1) / 2;
              const radarRadius = 4 + pulse * 6;

              ctx.save();
              ctx.beginPath();
              ctx.arc(latestPoint.x, latestPoint.y, radarRadius, 0, Math.PI * 2);
              ctx.strokeStyle = hexToRgba(rawStroke, 0.45 * (1 - pulse));
              ctx.lineWidth = 1.5;
              ctx.stroke();

              ctx.beginPath();
              ctx.arc(latestPoint.x, latestPoint.y, 3.5, 0, Math.PI * 2);
              ctx.fillStyle = isDark ? "#FFFFFF" : rawStroke;
              ctx.fill();
              ctx.restore();
            }
          }
        } else {
          // Idle Medical Baseline Animation (Waiting for Contact)
          const midY = height / 2;
          ctx.save();
          ctx.strokeStyle = hexToRgba(rawStroke, 0.25);
          ctx.lineWidth = 1.2;
          ctx.setLineDash([6, 6]);

          ctx.beginPath();
          for (let x = 0; x <= width; x += 12) {
            const wavePhase = (x - (wallNow * 0.04) % width) / 40;
            const yOffset = Math.sin(wavePhase) * (x > width * 0.3 && x < width * 0.7 ? 3 : 0);
            if (x === 0) ctx.moveTo(x, midY + yOffset);
            else ctx.lineTo(x, midY + yOffset);
          }
          ctx.stroke();
          ctx.restore();
        }
      } catch (err) {
        if (!renderErrorReportedRef.current) {
          renderErrorReportedRef.current = true;
          const msg = err instanceof Error ? err.message : String(err);
          setRenderError(msg);
          useSensorStore.getState().recordError("GRAPH_RENDER_ERROR", `${label}: ${msg}`, true);
        }
      }

      if (!paused) frameRef.current = requestAnimationFrame(draw);
    };

    frameRef.current = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frameRef.current);
      observer?.disconnect();
    };
  }, [buffer, color, height, label, windowSeconds, paused, fillWidth]);

  return (
    <div className="relative overflow-hidden rounded-xl bg-background/40">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`${label} waveform from the ESP32`}
        style={{ width: "100%", height }}
      />
      {!hasData && !renderError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-surface-inset/55 select-none">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-card-elevated/95 border border-border-strong shadow-xs">
            <span className="h-2 w-2 rounded-full bg-status-idle" />
            <p className="text-xs font-medium text-foreground/85">{emptyMessage}</p>
          </div>
        </div>
      )}
      {renderError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-status-critical-bg p-3 text-center">
          <p className="text-xs font-semibold text-status-critical">{label} render error</p>
          <p className="text-[11px] font-mono text-muted-foreground">{renderError}</p>
        </div>
      )}
    </div>
  );
}

function hexToRgba(colorStr: string, alpha: number): string {
  if (!colorStr) return `rgba(56, 189, 248, ${alpha})`;
  if (colorStr.startsWith("#")) {
    const hex = colorStr.replace("#", "");
    if (hex.length === 3) {
      const r = parseInt(hex[0]! + hex[0]!, 16);
      const g = parseInt(hex[1]! + hex[1]!, 16);
      const b = parseInt(hex[2]! + hex[2]!, 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    if (hex.length >= 6) {
      const r = parseInt(hex.substring(0, 2), 16);
      const g = parseInt(hex.substring(2, 4), 16);
      const b = parseInt(hex.substring(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  const rgbMatch = colorStr.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${alpha})`;
  }
  return `rgba(56, 189, 248, ${alpha})`;
}
