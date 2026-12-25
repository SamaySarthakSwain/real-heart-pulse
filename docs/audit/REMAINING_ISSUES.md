# Remaining Issues & Hardware Verification Checklist

## Unresolved / Hardware-Dependent Items
1. **ESP32 Firmware Compilation & Flashing (`firmware/firmware.ino` & `src/pages/Firmware.tsx`):**
   - Both sketches were hardened in Phase 3 (bounded 4-sample FIFO drain, stack `char[384]` packet formatting, headless OLED/MAX30102 boot fallback, `Wire.setTimeOut(50)`, `isfinite()` BMI323 guards, `ADC_11db` attenuation, `getFIFOIR()`/`getFIFORed()`, `pinMode(ECG_LO_N, INPUT)`, throttled `finger:0` emission, and 50 Hz ECG / 20 Hz IMU emission).
   - `arduino-cli` / `platformio` is not installed on this Windows host, so **compile and upload via Arduino IDE** is required to verify on hardware.
2. **Backend Database Mode:**
   - MongoDB (`pymongo`) is not installed/running on this host; `cardiac_ml_studio` is operating cleanly in **Local JSON Sync** mode (`cardiac_ml_studio/data/patient_history.json`).
3. **Minor Non-Blocking UI Polish Items Observed in Browser QA:**
   - At `1280×800`, the fixed bottom-right `HEART Copilot` button overlaps the `Export Clinical PDF` button when scrolled directly over `Session Recording`.
   - Brief mid-transition contrast lag on `/dashboard` card bodies during the ~1s Light↔Dark theme switch.
   - Brief initial hydration frame where Transport Type `<select>` appears blank before settling on `USB Serial`.
4. **Physical Hardware Bench Testing (ESP32 + MAX30102 + AD8232 + BMI323 + LM35):**
   - Software stress tests verified 10,000+ simulated serial lines, malformed packets, `NaN`/`Infinity`, and finger contact/removal gating.
   - **Requires physical hardware testing:**
     - Real USB Web Serial plug/unplug recovery with the physical ESP32 COM port.
     - 15+ minute continuous bench run with real finger placement, movement artefacts, and firm vs. light pressure on the MAX30102.
     - Verifying whether your specific MAX30102 hardware unit ever outputs ambient bleed `>= 400` on **both** IR and RED simultaneously when uncovered (if so, raise `MAX30102_IR_FINGER_THRESHOLD` / `MAX30102_RED_FINGER_THRESHOLD` in `src/services/parser/packetParser.ts`).
