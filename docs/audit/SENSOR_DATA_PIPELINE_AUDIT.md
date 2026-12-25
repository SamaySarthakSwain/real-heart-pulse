# Sensor Data Pipeline Audit

## 1. End-to-End Data Flow
`ESP32 (UART 115200 / WS :81)` -> `SerialTransport` / `WebSocketTransport` -> `packetParser.parseLine()` -> `sensorValidator.validatePacket()` -> `sensorStore.ingestLine()` -> `RingBuffer`s + React Store -> `Dashboard` / `WaveformChart` / `RiskPanel` / `AutoDiagnosticSessionCard`

## 2. Findings

| ID | Stage | Issue | Root Cause | Severity |
|---|---|---|---|---|
| SP-1 | Serial Transport | Concurrent `connect()` race & `port.close()` while stream locked | `sensorStore.connect()` only checks `transport?.isConnected()`, not `CONNECTING` state. `SerialTransport.disconnect()` calls `teardown()` before `readLoop()` finishes `releaseLock()`. | High |
| SP-2 | Serial Transport | Missing `navigator.serial` `disconnect` event cleanup & `onData` isolation | If USB is unplugged mid-read or `onData()` throws, `readLoop` exits with generic error; `TextDecoder` buffer overflow (>8192) discards entire buffer silently. | Medium |
| SP-3 | WebSocket Transport | Unbounded line buffer & no connect timeout | `WebSocketTransport.onmessage` has no `MAX_BUFFER_BYTES` guard; `new WebSocket` lacks connection timeout and stale-socket guard in `onclose`. | High |
| SP-4 | Packet Parser | Non-printable / NUL bytes or inline status noise | Serial boot/debug lines (`Finger detected.`) are rejected cleanly, but `IR=7 RED=1587` previously triggered `fingerPresent=true` (fixed via dual-channel `inferFingerPresence`). | High (Fixed) |
| SP-5 | Sensor Store | `rawLog` O(N) array spread on every packet | `[entry, ...state.rawLog].slice(0, 200)` allocates 200-element arrays at 10–100 Hz continuously. | Medium |
| SP-6 | Sensor Store | Unbounded-scale `sessionRows` (`500_000` objects) | Recording long sessions allocates up to 500k 14-property objects in JS heap. | Medium |
| SP-7 | Error Categorization | Single `lastError` string only | No structured error categories (`SERIAL_CONNECTION_ERROR`, `SERIAL_PARSE_ERROR`, `PPG_SENSOR_ERROR`, etc.) with timestamps. | Medium |
