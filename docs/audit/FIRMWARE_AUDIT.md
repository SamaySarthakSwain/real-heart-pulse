# Firmware Audit (`firmware/firmware.ino`)

**Note:** `arduino-cli` and `pio` are not installed on this host, so firmware was audited statically and **not** modified without a compiler toolchain.

## Architecture Summary
- **MCU:** ESP32 (`Serial` at `115200` baud + optional `WebSocketsServer` on port `81`).
- **Sensors:** MAX30102 (I2C 100 Hz, sample average 4 -> ~25 sps, Maxim `spo2_algorithm`), AD8232 (GPIO 34 ADC + GPIO 32/33 LO+/LO-), BMI323 (I2C 20 Hz), LM35 (GPIO 35 ADC 4 Hz), SSD1306 OLED (10 FPS).
- **Packet Rate:** `SERIAL_INTERVAL_MS = 100` (10 packets/sec) emitting labeled key-value line:
  `ECG:..., IR_Signal:..., Red_Signal:..., Finger:..., HR_Raw:..., HR_Valid:..., BPM:..., SpO2_Raw:..., SpO2_Valid:..., SpO2:..., BMI_AX:..., ..., LeadsOff:...`

## Findings

| ID | Area | Issue | Evidence | Severity | Recommended Action |
|---|---|---|---|---|---|
| FW-1 | Heap Stability | Repeated `String` concatenation in `sendDashboardPacket()` at 10 Hz (`packet += ...`) & `String motionState` | `firmware/firmware.ino:349,1749-1899` | Medium | Replace dynamic `String packet` with fixed `char packet[384]` + `snprintf(...)` to prevent ESP32 heap fragmentation over multi-hour runs. |
| FW-2 | Finger Detection | Single-channel `ir < FINGER_THRESHOLD` (`400`) & interleaved status prints (`"Finger detected."`) | `firmware/firmware.ino:158,878-916` | Medium | Add hysteresis/debounce (e.g., 3 consecutive samples `>= 400` on **both** IR and RED) before printing status text or setting `fingerPresent = true`. Frontend now enforces dual-channel gating. |
| FW-3 | Boot Hang | `while (1)` infinite loop if OLED (`display.begin`) or MAX30102 (`initializeMAX30102`) fails at boot | `firmware/firmware.ino:2131-2134,2203-2212` | Low | Emit periodic JSON/status error telemetry over Serial so the web dashboard can show `SENSOR_INITIALIZATION_ERROR` instead of appearing dead. |
| FW-4 | BPM Range | `MAX_VALID_BPM = 110.0` caps valid HR at 110 BPM (rejects exercise/tachycardia 111–200 BPM) | `firmware/firmware.ino:208` | Low | Raise `MAX_VALID_BPM` to `180.0` if exercise/tachycardia monitoring is intended. |
