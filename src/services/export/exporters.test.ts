import { describe, expect, it } from "vitest";
import { toCSV, toJSON } from "./exporters";
import type { SessionRow } from "@/store/sensorStore";

describe("telemetry exporters", () => {
  it("preserves empty cells for missing measurements instead of zero-filling", () => {
    const rows: SessionRow[] = [
      { t: 1700000000000, ecg: 2048, bpm: 72 },
    ];
    const csv = toCSV(rows);
    const lines = csv.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe("1700000000000,2048,,,72,,,,,,,,,");
  });

  it("serializes JSON with explicit null for unmeasured fields", () => {
    const rows: SessionRow[] = [{ t: 12345, spo2: 98 }];
    const parsed = JSON.parse(toJSON(rows));
    expect(parsed.sampleCount).toBe(1);
    expect(parsed.samples[0].ecg).toBeNull();
    expect(parsed.samples[0].spo2).toBe(98);
  });
});
