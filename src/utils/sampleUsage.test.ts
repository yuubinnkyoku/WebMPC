import { describe, expect, it } from "vitest";
import { getSampleUsage, summarizeSampleLibrary } from "./sampleUsage";
import type { Pad, Sample } from "../types/models";

function sample(id: string, name: string, size: number): Sample {
  return {
    id,
    projectId: "p1",
    hash: id.padEnd(64, "0"),
    name,
    mimeType: "audio/wav",
    size,
    durationMs: 900,
    createdAt: 1,
    updatedAt: 1
  };
}

function pad(bank: Pad["bank"], padIndex: number, sampleId?: string): Pad {
  return {
    id: `${bank}${padIndex}`,
    projectId: "p1",
    bank,
    padIndex,
    sampleId,
    gain: 1,
    pan: 0,
    pitch: 0,
    startMs: 0,
    oneShot: true,
    updatedAt: 1
  };
}

describe("getSampleUsage", () => {
  it("lists every pad that points at a sample, in bank then index order", () => {
    const samples = [sample("s1", "kick.wav", 100)];
    const pads = [pad("B", 1, "s1"), pad("A", 3, "s1"), pad("A", 0)];
    expect(getSampleUsage(samples, pads)).toEqual([
      { sample: samples[0], padLabels: ["A4", "B2"] }
    ]);
  });

  it("keeps a sample nothing points at, with no labels", () => {
    const usage = getSampleUsage([sample("s1", "orphan.wav", 10)], [pad("A", 0)]);
    expect(usage).toHaveLength(1);
    expect(usage[0].padLabels).toEqual([]);
  });

  it("ignores a pad that points at a sample from another project", () => {
    const usage = getSampleUsage([sample("s1", "kick.wav", 10)], [pad("A", 0, "missing")]);
    expect(usage[0].padLabels).toEqual([]);
  });

  it("orders the inventory by name so it does not jump while the selection moves", () => {
    const samples = [sample("s2", "snare.wav", 10), sample("s1", "kick.wav", 10)];
    expect(getSampleUsage(samples, []).map((usage) => usage.sample.name)).toEqual([
      "kick.wav",
      "snare.wav"
    ]);
  });
});

describe("summarizeSampleLibrary", () => {
  it("counts the unused bytes separately from the total", () => {
    const samples = [sample("s1", "kick.wav", 300), sample("s2", "orphan.wav", 700)];
    const summary = summarizeSampleLibrary(getSampleUsage(samples, [pad("A", 0, "s1")]));
    expect(summary).toEqual({ count: 2, bytes: 1000, unusedCount: 1, unusedBytes: 700 });
  });

  it("reports an empty library as zeros", () => {
    expect(summarizeSampleLibrary([])).toEqual({
      count: 0,
      bytes: 0,
      unusedCount: 0,
      unusedBytes: 0
    });
  });
});
