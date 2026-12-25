import { beforeEach, describe, expect, it, vi } from "vitest";
import { buffers, FINGER_OFF_DEBOUNCE_MS, sessionRows, useSensorStore } from "./sensorStore";
import { extractEcgFeatures } from "../services/analysis/features";
import { RingBuffer } from "../utils/buffers";

describe("live monitoring pipeline & stress tests", () => {
  beforeEach(() => {
    const store = useSensorStore.getState();
    store.clearWaveforms();
    store.clearSession();
    store.clearRawLog();
    store.clearErrorLog();
    store.resetStats();
    useSensorStore.setState({
      connectionState: "CONNECTED",
      dataState: "NO_DATA",
      fingerPresent: false,
      ecgLeadOff: true,
      paused: false,
      bpm: null,
      spo2: null,
      temperature: null,
      motionMagnitude: null,
    });
  });

  it("handles 10,000+ continuous packets without unbounded buffer growth or crashes", () => {
    const store = useSensorStore.getState();
    store.startSession();

    const start = performance.now();
    for (let i = 0; i < 10_000; i++) {
      const ecg = 1800 + Math.round(Math.sin(i * 0.25) * 400);
      const ir = 52000 + Math.round(Math.sin(i * 0.15) * 1200);
      const red = 48000 + Math.round(Math.sin(i * 0.15) * 900);
      store.ingestLine(
        `ECG:${ecg}, IR_Signal:${ir}, Red_Signal:${red}, Finger:1, BPM:74.5, SpO2:98.2, LeadsOff:0`,
      );
    }
    const elapsedMs = performance.now() - start;

    const after = useSensorStore.getState();
    expect(after.packetsProcessed).toBe(10_000);
    expect(buffers.ecg.size).toBeLessThanOrEqual(buffers.ecg.max);
    expect(buffers.ppgIR.size).toBeLessThanOrEqual(buffers.ppgIR.max);
    expect(buffers.ppgRed.size).toBeLessThanOrEqual(buffers.ppgRed.max);
    expect(after.rawLog.length).toBeLessThanOrEqual(100);
    expect(sessionRows.length).toBe(10_000);
    expect(elapsedMs).toBeLessThan(5000);
    store.stopSession();
  });

  it("rejects malformed, NaN, Infinity, and out-of-range packets without crashing", () => {
    const store = useSensorStore.getState();
    const badLines = [
      "",
      "   ",
      "MAX30102 ERROR!",
      "{broken json",
      '{"ecg": "NaN", "bpm": "Infinity"}',
      '{"bpm": 999, "spo2": 150, "temperature": -99}',
      "ECG:NaN, IR_Signal:Infinity, BPM:-50",
      "1,2,3",
    ];

    for (const line of badLines) {
      store.ingestLine(line);
    }

    const after = useSensorStore.getState();
    expect(after.packetsReceived).toBe(badLines.length);
    expect(after.packetsProcessed).toBe(0);
    expect(after.packetsRejected).toBe(badLines.length);
    expect(after.bpm).toBeNull();
    expect(after.spo2).toBeNull();
  });

  it("gates PPG & vitals cleanly across finger placement, ambient bleed, glitch hold, and removal", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-19T06:00:00Z"));
      const store = useSensorStore.getState();

      // 1. Ambient bleed (IR=7, RED=1587) must NOT register as finger contact when idle
      store.ingestLine("ECG:2048, IR_Signal:7, Red_Signal:1587, Finger:1, BPM:75, SpO2:98, LeadsOff:0");
      let s = useSensorStore.getState();
      expect(s.fingerPresent).toBe(false);
      expect(s.ppgIRCurrent).toBeNull();
      expect(s.ppgRedCurrent).toBeNull();
      expect(s.ppgIRRaw).toBe(7);
      expect(s.ppgRedRaw).toBe(1587);
      expect(s.bpm).toBeNull();
      expect(s.spo2).toBeNull();
      // ECG still works independently!
      expect(s.ecgCurrent).toBe(2048);

      // 2. Real finger placed on MAX30102
      store.ingestLine("ECG:2100, IR_Signal:52341, Red_Signal:48213, Finger:1, BPM:76, SpO2:98, LeadsOff:0");
      s = useSensorStore.getState();
      expect(s.fingerPresent).toBe(true);
      expect(s.ppgIRCurrent).toBe(52341);
      expect(s.ppgRedCurrent).toBe(48213);
      expect(s.bpm).toBe(76);
      expect(s.spo2).toBe(98);

      // 3. Brief single-sample dip (< FINGER_OFF_DEBOUNCE_MS) holds contact smoothly (no graph flash)
      vi.advanceTimersByTime(500);
      store.ingestLine("ECG:2055, IR_Signal:22, Red_Signal:18, Finger:0, BPM:0, SpO2:0, LeadsOff:0");
      s = useSensorStore.getState();
      expect(s.fingerPresent).toBe(true);
      expect(s.ppgIRCurrent).toBe(52341);
      expect(s.bpm).toBe(76);

      // 4. Sustained removal (>= FINGER_OFF_DEBOUNCE_MS) clears vitals & PPG cleanly
      vi.advanceTimersByTime(FINGER_OFF_DEBOUNCE_MS);
      store.ingestLine("ECG:2050, IR_Signal:22, Red_Signal:18, Finger:0, BPM:0, SpO2:0, LeadsOff:0");
      s = useSensorStore.getState();
      expect(s.fingerPresent).toBe(false);
      expect(s.ppgIRCurrent).toBeNull();
      expect(s.ppgRedCurrent).toBeNull();
      expect(s.bpm).toBeNull();
      expect(s.spo2).toBeNull();
      expect(s.ecgCurrent).toBe(2050);
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores 0-sentinel-only warmup packets without raising an error banner and clears stale errors on valid data", () => {
    const store = useSensorStore.getState();
    store.ingestLine('{"timestamp":1234,"bpm":0,"spo2":0,"temperature":0}');
    let s = useSensorStore.getState();
    expect(s.packetsReceived).toBe(1);
    expect(s.lastError).toBeNull();

    useSensorStore.setState({
      lastError: "Packet contained no usable measurements",
      lastErrorCategory: "INVALID_SENSOR_DATA",
    });
    expect(useSensorStore.getState().lastError).toBe("Packet contained no usable measurements");
    store.ingestLine("ECG:2048, IR_Signal:52341, Red_Signal:48213, Finger:1, BPM:74, SpO2:98, LeadsOff:0");
    s = useSensorStore.getState();
    expect(s.lastError).toBeNull();
    expect(s.lastErrorCategory).toBeNull();
  });

  it("preserves ecgLeadOff and fingerPresent across partial packets and keeps LM35 separate from BMI_Temp", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-19T06:05:00Z"));
      const store = useSensorStore.getState();

      // Packet with ECG + Finger + LM35 + BMI_Temp
      store.ingestLine("ECG:2048, LeadsOff:0, IR_Signal:52000, Red_Signal:48000, Finger:1, LM35:36.7, BMI_Temp:41.2, BPM:74, SpO2:98");
      let s = useSensorStore.getState();
      expect(s.ecgLeadOff).toBe(false);
      expect(s.fingerPresent).toBe(true);
      expect(s.temperature).toBe(36.7);

      // PPG-only packet must NOT flip ecgLeadOff to true!
      store.ingestLine('{"ppgIR":52100,"ppgRed":48100}');
      s = useSensorStore.getState();
      expect(s.ecgLeadOff).toBe(false);
      expect(s.fingerPresent).toBe(true);

      // ECG-only packet must NOT flip fingerPresent to false!
      store.ingestLine('{"ecg":2150,"leadoff":0}');
      s = useSensorStore.getState();
      expect(s.ecgLeadOff).toBe(false);
      expect(s.fingerPresent).toBe(true);

      // Firmware 0-sentinels for BPM/SpO2/LM35 after sustained removal must NOT inflate validationErrorCount
      vi.advanceTimersByTime(FINGER_OFF_DEBOUNCE_MS + 100);
      store.ingestLine("ECG:2040, LeadsOff:0, IR_Signal:15, Red_Signal:12, Finger:0, BPM:0, SpO2:0, LM35:0.0");
      s = useSensorStore.getState();
      expect(s.fingerPresent).toBe(false);
      expect(s.bpm).toBeNull();
      expect(s.spo2).toBeNull();
      expect(s.validationErrorCount).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("extractEcgFeatures stays finite when NaN/Infinity or out-of-order timestamps appear", () => {
    const values: number[] = [];
    const times: number[] = [];
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 400; i++) {
      // Simulate synthetic QRS-like spikes every 40 samples (~100 Hz -> 150 BPM)
      const isPeak = i % 40 === 0;
      values.push(i === 50 ? Number.NaN : i === 120 ? Number.POSITIVE_INFINITY : isPeak ? 3200 : 2000);
      times.push(i === 75 ? t0 : t0 + i * 10);
    }

    const feats = extractEcgFeatures(values, times);
    expect(feats.sampleCount).toBe(397);
    expect(Number.isFinite(feats.samplingHz ?? 0)).toBe(true);
    if (feats.heartRate !== null) expect(Number.isFinite(feats.heartRate)).toBe(true);
    if (feats.rmssd !== null) expect(Number.isFinite(feats.rmssd)).toBe(true);
  });

  it("RingBuffer.readSince returns only new monotonic entries without copying full buffer", () => {
    const rb = new RingBuffer(5);
    rb.push(10, 100);
    rb.push(20, 200);
    rb.push(30, 300);
    rb.push(40, 400);
    const tail = rb.readSince(200, 10);
    expect(tail.values).toEqual([30, 40]);
    expect(tail.times).toEqual([300, 400]);
  });
});
