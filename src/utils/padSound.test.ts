import { describe, expect, it } from "vitest";
import type { Pad } from "../types/models";
import { PAD_DEFAULTS } from "./padDefaults";
import { formatPadSoundLabel, packPadSound, resolvePadSound } from "./padSound";

function makePad(overrides: Partial<Pad> = {}): Pad {
  return {
    id: "pad_a1",
    projectId: "project_1",
    bank: "A",
    padIndex: 0,
    midiNote: 36,
    gain: 1,
    pan: 0,
    pitch: 0,
    startMs: 0,
    endMs: undefined,
    chokeGroup: undefined,
    oneShot: true,
    updatedAt: 0,
    ...overrides
  };
}

describe("pad sound clipboard", () => {
  it("carries the sample and the seven sound parameters, never the MIDI note", () => {
    const pad = makePad({ sampleId: "sample_1", gain: 0.65, pan: -0.5, pitch: 3, startMs: 120, endMs: 300, chokeGroup: "1", oneShot: false });
    const sound = packPadSound(pad);

    expect(sound).toEqual({ sampleId: "sample_1", gain: 0.65, pan: -0.5, pitch: 3, startMs: 120, endMs: 300, chokeGroup: "1", oneShot: false });
    expect("midiNote" in sound).toBe(false);
  });

  it("omits a sample id the pad does not have", () => {
    expect(packPadSound(makePad()).sampleId).toBeUndefined();
  });

  it("keeps the trim when the copied sample still exists", () => {
    const sound = packPadSound(makePad({ sampleId: "sample_1", startMs: 120, endMs: 300 }));
    expect(resolvePadSound(sound, new Set(["sample_1"]))).toEqual(sound);
  });

  it("drops the sample and its trim when the copied sample is gone", () => {
    // A dangling reference would be pasted onto the target and then rejected by
    // the same app's importer; the trim belongs to the sample that left.
    const sound = packPadSound(makePad({ sampleId: "sample_gone", startMs: 120, endMs: 300, gain: 0.5 }));
    const resolved = resolvePadSound(sound, new Set(["sample_1"]));
    expect(resolved.sampleId).toBeUndefined();
    expect(resolved.startMs).toBe(PAD_DEFAULTS.startMs);
    expect(resolved.endMs).toBe(PAD_DEFAULTS.endMs);
    expect(resolved.gain).toBe(0.5);
  });

  it("labels a pad the way the grid does", () => {
    expect(formatPadSoundLabel(makePad({ bank: "B", padIndex: 5 }))).toBe("B6");
  });
});
