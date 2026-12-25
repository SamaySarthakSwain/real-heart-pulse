import { describe, expect, it } from "vitest";
import { parseLine, DEFAULT_PARSER_OPTIONS } from "./packetParser";
import { validatePacket } from "../validation/sensorValidator";
import { toCSV, toJSON } from "../export/exporters";
import { RingBuffer } from "../../utils/buffers";

const noScale = { ...DEFAULT_PARSER_OPTIONS, plotterScaleBpm: 1, plotterScaleSpo2: 1 };

describe("packet parser", () => {
  it("parses JSON packets", () => {
    const result = parseLine(
      '{"timestamp":123456,"ecg":2048,"ppgIR":52341,"ppgRed":48213,"bpm":76,"spo2":98}',
      noScale,
    );
    expect(result.format).toBe("json");
    expect(result.packet).toEqual({
      timestamp: 123456,
      ecg: 2048,
      ppgIR: 52341,
      ppgRed: 48213,
      bpm: 76,
      spo2: 98,
      fingerPresent: true,
    });
  });

  it("parses CSV packets", () => {
    const result = parseLine("1234,2048,52341,48213,76,98", noScale);
    expect(result.packet).toEqual({
      timestamp: 1234,
      ecg: 2048,
      ppgIR: 52341,
      ppgRed: 48213,
      bpm: 76,
      spo2: 98,
      fingerPresent: true,
    });
  });

  it("parses the MAX30102 raw-values firmware line", () => {
    const result = parseLine("IR=52341\tRED=48213", noScale);
    expect(result.packet).toEqual({ ppgIR: 52341, ppgRed: 48213, fingerPresent: true });
  });

  it("marks fingerPresent false when optical level is ambient air", () => {
    const result = parseLine("IR=35\tRED=28", noScale);
    expect(result.packet).toEqual({ ppgIR: 35, ppgRed: 28, fingerPresent: false });
  });

  it("marks fingerPresent false when IR is low even if RED has ambient bleed (IR=7, RED=1587)", () => {
    expect(parseLine("RED=1587\tIR=7", noScale).packet?.fingerPresent).toBe(false);
    expect(parseLine("IR=7\tRED=1587", noScale).packet?.fingerPresent).toBe(false);
    expect(parseLine('{"ppgRed":1587,"ppgIR":7,"finger":1}', noScale).packet?.fingerPresent).toBe(false);
  });

  it("supports low-RED and swapped-channel MAX30102 contact", () => {
    expect(parseLine("IR=450\tRED=80", noScale).packet?.fingerPresent).toBe(true);
    expect(parseLine("IR=120\tRED=3000", noScale).packet?.fingerPresent).toBe(true);
    // Real user hardware reading (IR=4141, RED=179154) must stay true even if firmware prints Finger:0
    expect(
      parseLine("IR_Signal:4141, Red_Signal:179154, Finger:0, BPM:78, SpO2:98", noScale).packet
        ?.fingerPresent,
    ).toBe(true);
  });

  it("parses space-separated pairs, trailing units, and stray UART control bytes", () => {
    const res = parseLine("\x00\uFFFDIR:52341 RED:48213 BPM:76bpm SpO2:98% Temp:36.8°C", noScale);
    expect(res.packet).toEqual({
      ppgIR: 52341,
      ppgRed: 48213,
      bpm: 76,
      spo2: 98,
      temperature: 36.8,
      fingerPresent: true,
    });
  });

  it("parses the SpO2 firmware plotter line and rescales BPM/SpO2", () => {
    const scale2 = { ...DEFAULT_PARSER_OPTIONS, plotterScaleBpm: 2, plotterScaleSpo2: 2 };
    const result = parseLine("IR_Signal:120, Threshold:80, Beat:0, BPM:38, SpO2:49", scale2);
    expect(result.packet?.bpm).toBe(76);
    expect(result.packet?.spo2).toBe(98);
    expect(result.packet?.beat).toBe(false);
  });

  it("does not invent missing fields", () => {
    const result = parseLine('{"ecg":2048}', noScale);
    expect(result.packet).toEqual({ ecg: 2048 });
    expect(result.packet?.bpm).toBeUndefined();
  });

  it("rejects malformed and status lines", () => {
    expect(parseLine("{oops", noScale).packet).toBeUndefined();
    expect(parseLine("Waiting for finger...", noScale).packet).toBeUndefined();
    expect(parseLine("", noScale).packet).toBeUndefined();
    expect(parseLine("1,2,3", noScale).error).toBeTruthy();
  });

  it("rejects non numeric values", () => {
    expect(parseLine("BPM:abc", noScale).packet).toBeUndefined();
  });

  it("parses exact firmware.ino snprintf packets (finger on and finger off)", () => {
    const fingerOn =
      "ECG:2048, IR_Signal:52341, Red_Signal:48213, Finger:1, HR_Raw:76, HR_Valid:1, BPM:76.0, SpO2_Raw:98, SpO2_Valid:1, SpO2:98.0, BMI_AX:0.02, BMI_AY:-0.01, BMI_AZ:0.99, BMI_GX:0.4, BMI_GY:-0.2, BMI_GZ:0.1, AccMag:0.99, LM35:36.6, BMI_Temp:31.2, Motion:STABLE, LeadsOff:0";
    const resOn = parseLine(fingerOn, noScale);
    expect(resOn.packet).toMatchObject({
      ecg: 2048,
      ppgIR: 52341,
      ppgRed: 48213,
      fingerPresent: true,
      bpm: 76,
      spo2: 98,
      temperature: 36.6,
      chipTemperature: 31.2,
      ecgLeadOff: false,
    });
    expect(validatePacket(resOn.packet).ok).toBe(true);

    const fingerOff =
      "ECG:0, IR_Signal:0, Red_Signal:0, Finger:0, HR_Raw:0, HR_Valid:0, BPM:0.0, SpO2_Raw:0, SpO2_Valid:0, SpO2:0.0, BMI_AX:0.00, BMI_AY:0.00, BMI_AZ:1.00, BMI_GX:0.0, BMI_GY:0.0, BMI_GZ:0.0, AccMag:1.00, LM35:0.0, BMI_Temp:30.5, Motion:STABLE, LeadsOff:1";
    const resOff = parseLine(fingerOff, noScale);
    expect(resOff.packet?.fingerPresent).toBe(false);
    expect(resOff.packet?.ecgLeadOff).toBe(true);
    const cleaned = { ...resOff.packet };
    delete cleaned.bpm;
    delete cleaned.spo2;
    delete cleaned.temperature;
    expect(validatePacket(cleaned).ok).toBe(true);
  });
});

describe("validator", () => {
  it("accepts plausible packets", () => {
    expect(validatePacket({ bpm: 76, spo2: 98 }).ok).toBe(true);
  });

  it("drops out-of-range values instead of clamping", () => {
    const result = validatePacket({ bpm: 900, spo2: 97 });
    expect(result.packet?.bpm).toBeUndefined();
    expect(result.packet?.spo2).toBe(97);
    expect(result.errors.length).toBe(1);
  });

  it("rejects packets with no usable measurement", () => {
    expect(validatePacket({ timestamp: 1 }).ok).toBe(false);
    expect(validatePacket({ bpm: Number.NaN }).ok).toBe(false);
    expect(validatePacket(undefined).ok).toBe(false);
  });
});

describe("ring buffer", () => {
  it("stays bounded and keeps the newest samples", () => {
    const buffer = new RingBuffer(3);
    [1, 2, 3, 4].forEach((v, i) => buffer.push(v, i));
    expect(buffer.size).toBe(3);
    expect(buffer.toArray()).toEqual([2, 3, 4]);
    buffer.resize(2);
    expect(buffer.toArray()).toEqual([3, 4]);
    buffer.clear();
    expect(buffer.size).toBe(0);
  });
});

describe("export", () => {
  const rows = [
    { t: 1, ecg: 2048, bpm: 76 },
    { t: 2, ppgIR: 52341 },
  ];

  it("writes empty cells for missing measurements", () => {
    expect(toCSV(rows).split("\n")).toEqual([
      "timestamp,ecg,ppgIR,ppgRed,bpm,spo2,signalQuality,temperature,accelX,accelY,accelZ,gyroX,gyroY,gyroZ",
      "1,2048,,,76,,,,,,,,,",
      "2,,52341,,,,,,,,,,,",
    ]);
  });

  it("writes null for missing measurements in JSON", () => {
    const parsed = JSON.parse(toJSON(rows));
    expect(parsed.samples[0].spo2).toBeNull();
    expect(parsed.samples[0].ecg).toBe(2048);
  });
});
