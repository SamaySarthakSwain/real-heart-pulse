import { describe, expect, it } from "vitest";
import {
  runEdgeOfflineDiagnostics,
  runEdgeOnnxDiagnostics,
} from "./edgeOfflineEngine";

function makeSyntheticEcg(length = 600): number[] {
  const out: number[] = [];
  for (let i = 0; i < length; i++) {
    const phase = (i % 80) / 80;
    const pWave = 40 * Math.exp(-Math.pow((phase - 0.15) / 0.03, 2));
    const qDip = -45 * Math.exp(-Math.pow((phase - 0.36) / 0.01, 2));
    const rPeak = 450 * Math.exp(-Math.pow((phase - 0.4) / 0.012, 2));
    const sDip = -70 * Math.exp(-Math.pow((phase - 0.44) / 0.01, 2));
    const tWave = 75 * Math.exp(-Math.pow((phase - 0.65) / 0.04, 2));
    out.push(2048 + pWave + qDip + rPeak + sDip + tWave);
  }
  return out;
}

describe("edgeOfflineEngine safety gates", () => {
  it("rejects short buffers as WAITING_DATA without fabricating high confidence", () => {
    const res = runEdgeOfflineDiagnostics([2048, 2049, 2047]);
    expect(res.sqi_assessment.decision).toBe("WAITING_DATA");
    expect(res.confidence).toBe(0);
    expect(res.detailed_analysis).toHaveLength(0);
  });

  it("rejects constant flatline signals cleanly in heuristic path", () => {
    const flat = new Array<number>(500).fill(2048);
    const res = runEdgeOfflineDiagnostics(flat);
    expect(res.sqi_assessment.decision).toBe("SIGNAL_QUALITY_REJECTED");
    expect(res.confidence).toBe(0);
    expect(res.detailed_analysis).toHaveLength(0);
  });

  it("rejects flatline signals before ONNX WASM inference", async () => {
    const flat = new Array<number>(1000).fill(0);
    const res = await runEdgeOnnxDiagnostics(flat, 100);
    expect(res.sqi_assessment.decision).toBe("SIGNAL_QUALITY_REJECTED");
    expect(res.confidence).toBe(0);
  });

  it("detects clean periodic QRS waveform without rejecting it", () => {
    const sig = makeSyntheticEcg(600);
    const res = runEdgeOfflineDiagnostics(sig);
    expect(res.sqi_assessment.decision).toBe("ACCEPT_CLEAN_SIGNAL");
    expect(res.confidence).toBeGreaterThan(0.5);
    expect(res.detailed_analysis.length).toBe(5);
  });
});
