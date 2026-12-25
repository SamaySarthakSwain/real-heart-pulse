# Signal Processing Audit

## Audited Modules
- `src/services/analysis/features.ts` (`extractEcgFeatures`, `stats`)
- `src/services/analysis/heartRisk.ts` (`analyseRisk`)
- `src/services/analysis/edgeOfflineEngine.ts` (`runEdgeOnnxDiagnostics`, `preprocessWindow100Hz`)
- `src/services/diagnostics/diagnosticSessionManager.ts` (`evaluateAndArchiveSession`)

## Findings

| ID | Module | Issue | Root Cause | Severity |
|---|---|---|---|---|
| SP-ALG-1 | `features.ts` | Single `NaN`/`Infinity` ECG sample poisons entire `integrated` array & QRS/HRV output | `extractEcgFeatures` does not sanitize `values` or `times` before computing `squared` and `running` moving-window sum. One `NaN` turns `running` into `NaN` for all subsequent indices. | **High** |
| SP-ALG-2 | `features.ts` | Non-monotonic timestamps can produce invalid `fs` or negative `rr` | `durationMs = times[n-1] - times[0]` assumes monotonic timestamps; `rr` outliers or `<= 0` intervals need strict physiological bounds (240ms–2000ms, i.e., 30–250 BPM). | **Medium** |
| SP-ALG-3 | `RiskPanel.tsx` | Main-thread freeze during live ECG streaming | `useMemo(() => analyseRisk(...), [tick, ecgSamples])` recomputes Pan-Tompkins + HRV on 5,000 samples on **every** incoming packet instead of throttled 2s intervals. | **Critical** |
| SP-ALG-4 | `edgeOfflineEngine.ts` | `isFlatlineSignal` & `preprocessWindow100Hz` | Properly guards flatline and clamps `[-6, 6]`, though `preprocessWindow100Hz` should also guard against `NaN` inputs before `runSum`. | **Low** |
