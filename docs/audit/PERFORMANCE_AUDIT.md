# Performance Audit

## Key Bottlenecks Identified

1. **`RiskPanel` Per-Packet `analyseRisk()` Recomputation (Critical):**
   - `RiskPanel.tsx:180` includes `ecgSamples` in `useMemo` dependencies alongside `tick`. Because `ecgSamples` increments on every packet, `buffers.ecg.toArray()` + `extractEcgFeatures()` runs at packet rate (10–100+ Hz) instead of once every 2 seconds.
2. **`Dashboard` Per-Packet Full-Tree Re-Renders (High):**
   - `Dashboard.tsx:60` calls `useSensorStore()` without a selector, subscribing the entire Dashboard (and all 5 `WaveformChart` wrappers, `MetricCard`s, `PipelineFlow`, `AutoDiagnosticSessionCard`) to every store update.
   - `Dashboard.tsx:62-67` spawns 6 separate `400ms` `setInterval` timers (`useFreshness`), causing 15 extra re-renders/sec.
3. **`AutoDiagnosticSessionCard` 1-Hz Full-Buffer Copy (High):**
   - `AutoDiagnosticSessionCard.tsx:147-160` calls `buffers.ecg.toArray()` and `buffers.ecg.timeArray()` (up to 5,000 samples each) every 1 second to scan for new points instead of reading only the tail via `RingBuffer` index/tail helpers.
4. **`sensorStore` `rawLog` Allocation Churn (Medium):**
   - `sensorStore.ts:335` copies `[entry, ...state.rawLog].slice(0, 200)` on every incoming line.
5. **`WaveformChart` 60 FPS `shadowBlur` + Idle Animation (Medium):**
   - Runs `requestAnimationFrame` at 60 FPS even when `document.hidden` is true or when no data is present, and applies `ctx.shadowBlur = 10` on every frame.
6. **`sessionRows` Heap Growth (Medium):**
   - `MAX_SESSION_ROWS = 500_000` allows ~150–250 MB of heap allocation during long recordings.
