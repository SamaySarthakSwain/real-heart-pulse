# Graph Stability Audit

## Inspected Charts
1. `WaveformChart` (ECG, PPG IR, PPG Red, BPM Trend, SpO₂ Trend) — `src/components/dashboard/charts/WaveformChart.tsx`
2. `LongitudinalTrajectoryPanel` — `src/components/dashboard/reports/LongitudinalTrajectoryPanel.tsx`
3. `RiskPanel` probability bars — `src/components/dashboard/analysis/RiskPanel.tsx`

## Findings

| ID | Chart / Component | Issue | Root Cause | Severity |
|---|---|---|---|---|
| GS-1 | All `WaveformChart` instances | Single chart error crashes entire app | No React `ErrorBoundary` around charts; `hexToRgba()` corrupts `rgba(...)` strings (`rgba(r,g,b,a, 0.22)`), and `canvas.width = width * dpr` is unguarded. | **Critical** |
| GS-2 | `WaveformChart` | Graphs drop samples / vanish mid-monitoring | `if (!Number.isFinite(v) || v <= 0) continue;` drops valid `0` ADC troughs and negative baseline-centered `ppgWave` values. | **High** |
| GS-3 | `WaveformChart` | Restarting `rAF` loop on `hasData` flip & excessive GPU `shadowBlur` | `hasData` is in `useEffect` deps; toggling finger contact destroys and recreates `rAF` loops on 4 charts simultaneously. Continuous 60 FPS `shadowBlur = 10` even when `document.hidden` or idle. | **High** |
| GS-4 | `WaveformChart` | Non-monotonic timestamps / huge point counts in `120s` trend | No guard against out-of-order timestamps or `ctx.quadraticCurveTo` with >2,000 points per frame. | **Medium** |
| GS-5 | `Dashboard` | 15+ full-page React re-renders/sec | 6 `useFreshness()` intervals (400ms each) + `useSensorStore()` without selector re-render every `WaveformChart` wrapper on every packet. | **High** |
