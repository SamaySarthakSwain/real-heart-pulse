# Final Test Results

## 1. TypeScript Check
- **Command:** `npx tsc --noEmit`
- **Result:** **PASSED** (`TSC_EXIT=0`, `0` errors)

## 2. Unit, Integration & Stress Tests (`Vitest`)
- **Command:** `npx vitest run`
- **Result:** **PASSED** (`VITEST_EXIT=0`, **7/7 test files passed**, **36/36 tests passed**)
  - `src/services/parser/packetParser.test.ts` — 17/17 passed
  - `src/store/monitoringPipeline.stress.test.ts` — 6/6 passed:
    - 10,000+ continuous packet throughput & bounded buffer test
    - Malformed, `NaN`, `Infinity`, and out-of-range rejection without crashes
    - PPG finger placement, ambient bleed (`IR=7, RED=1587`), and removal gating
    - Partial-packet preservation (`ecgLeadOff` on PPG-only, `fingerPresent` on ECG-only), `LM35` vs `BMI_Temp` separation, and `0`-sentinel non-flooding
    - `extractEcgFeatures` `NaN`/`Infinity` and non-monotonic timestamp resilience
    - `RingBuffer.readSince` tail accuracy
  - `src/services/analysis/edgeOfflineEngine.test.ts` — 4/4 passed
  - `src/services/analysis/heartRisk.test.ts` — 4/4 passed
  - `src/services/export/exporters.test.ts` — 2/2 passed
  - `src/services/gemini/geminiService.test.ts` — 1/1 passed
  - `src/store/patientStore.test.ts` — 2/2 passed

## 3. Production Build
- **Command:** `npm run build`
- **Result:** **PASSED** (`BUILD_EXIT=0`, `2277` modules transformed, built in `665ms` SSR / clean Nitro output)

## 4. FastAPI ML Backend Smoke Tests (`http://127.0.0.1:8000`)
- `GET /` → **HTTP 200** (V2 clinical models online)
- `GET /patient/history/PT-10492` → **HTTP 200** (Local JSON Sync mode; MongoDB offline)
- `POST /predict/ecg` (valid `1×1000` `signals`) → **HTTP 200** (`SIGNAL_QUALITY_REJECTED` cleanly returned by Neural SQI gate for synthetic sine input)
- `POST /predict/ecg` (`{"signals":[]}`) → **HTTP 400**
- `POST /predict/ecg` (malformed JSON `{bad`) → **HTTP 422**

## 5. End-to-End Live Browser Verification (`http://127.0.0.1:5174`)
- **Routes Verified (all HTTP `200`, `0` console errors, `0` uncaught page errors, `0` HTTP `>= 400` responses):** `/dashboard`, `/analysis`, `/hardware` (Hardware Setup, Firmware Sketch, Diagnostics tabs), `/settings`, `/patient`
- **Dashboard & Controls:**
  - `Show Raw` ↔ `Auto-Gate` PPG IR toggle switched cleanly and restored.
  - `Simulate 1-Min Test` advanced smoothly to `0:06` (`6s of 60s minimum`, `10%`) with no hang, crash, or `"Session Stopped"` popup.
  - `Cancel` stopped simulation and stayed cancelled after 3.2s (no auto-restart).
  - Obsidian Dark ↔ Washi Light toggle settled cleanly and legibly.
- **Hardware & Settings:**
  - `/hardware` confirmed updated AD8232 (`GPIO 34/32/33`), LM35 (`GPIO 35`), BMI323, SSD1306, Wi-Fi WebSocket `:81`, `10 Hz` rate, and default plotter scale `1`.
  - `/settings` showed `gemini-3.5-flash-lite` badge, `1` default scales, and `Test Sweet Voice` triggered speech toast without hanging disabled.
- **Minor Non-Blocking Visual Notes:**
  - Fixed `HEART Copilot` button overlaps the right-most `Export Clinical PDF` button at `1280×800` when scrolled to `Session Recording`.
  - Brief mid-transition contrast lag on `/dashboard` card bodies during the ~1s Light→Dark fade.
  - Brief initial hydration frame where Transport Type `<select>` looked blank before settling on `USB Serial`.
