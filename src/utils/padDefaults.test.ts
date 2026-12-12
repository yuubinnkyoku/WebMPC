import { describe, expect, it } from "vitest";
import type { Pad } from "../types/models";
import {
  buildPadResetPatch,
  formatPadGainDb,
  getModifiedPadParameters,
  getPadLevelPercent,
  PAD_DEFAULTS,
  snapshotPadParameters
} from "./padDefaults";

function pad(overrides: Partial<Pad> = {}): Pad {
  return {
    id: "pad-1",
    projectId: "project-1",
    bank: "A",
    padIndex: 0,
    midiNote: 36,
    gain: PAD_DEFAULTS.gain,
    pan: PAD_DEFAULTS.pan,
    pitch: PAD_DEFAULTS.pitch,
    startMs: PAD_DEFAULTS.startMs,
    endMs: PAD_DEFAULTS.endMs,
    chokeGroup: PAD_DEFAULTS.chokeGroup,
    oneShot: PAD_DEFAULTS.oneShot,
    updatedAt: 0,
    ...overrides
  };
}

describe("getModifiedPadParameters", () => {
  it("reports nothing for a factory pad", () => {
    expect(getModifiedPadParameters(pad())).toEqual([]);
  });

  it("reports every parameter that moved", () => {
    const tuned = pad({
      gain: 0.55,
      pan: -0.6,
      pitch: 7,
      startMs: 60,
      endMs: 120,
      chokeGroup: "A",
      oneShot: false
    });
    expect(getModifiedPadParameters(tuned)).toEqual(["gain", "pan", "pitch", "startMs", "endMs", "chokeGroup", "oneShot"]);
  });

  it("treats a float that is one ulp away from the default as unchanged", () => {
    // 0.05 steps arrive as 0.44999999999999996, not 0.45.
    expect(getModifiedPadParameters(pad({ gain: 1 + Number.EPSILON }))).toEqual([]);
    expect(getModifiedPadParameters(pad({ pan: -0 + Number.EPSILON }))).toEqual([]);
  });

  it("reads an empty choke group as the default and a real one as a change", () => {
    expect(getModifiedPadParameters(pad({ chokeGroup: "" }))).toEqual([]);
    expect(getModifiedPadParameters(pad({ chokeGroup: "1" }))).toEqual(["chokeGroup"]);
  });

  it("ignores the MIDI note, which maps a controller rather than a sound", () => {
    expect(getModifiedPadParameters(pad({ midiNote: 60 }))).toEqual([]);
    expect(getModifiedPadParameters(pad({ midiNote: undefined }))).toEqual([]);
  });
});

describe("reset and undo patches", () => {
  it("resets every parameter to its factory value", () => {
    expect(buildPadResetPatch()).toEqual({
      gain: 1,
      pan: 0,
      pitch: 0,
      startMs: 0,
      endMs: undefined,
      chokeGroup: undefined,
      oneShot: true
    });
  });

  it("round-trips: snapshot, reset, restore", () => {
    const tuned = pad({ gain: 0.8, pan: -0.4, pitch: 5, startMs: 30, endMs: 400, chokeGroup: "B", oneShot: false });
    const before = snapshotPadParameters(tuned);
    const afterReset = { ...tuned, ...buildPadResetPatch() };
    expect(getModifiedPadParameters(afterReset)).toEqual([]);
    const restored = { ...afterReset, ...before };
    expect(snapshotPadParameters(restored)).toEqual(before);
    expect(getModifiedPadParameters(restored)).toEqual(getModifiedPadParameters(tuned));
  });

  it("clears an optional trim end rather than writing zero", () => {
    // 0 would be rejected by the trim validator ("end must be after start").
    expect(buildPadResetPatch().endMs).toBeUndefined();
    expect(buildPadResetPatch().chokeGroup).toBeUndefined();
  });
});

describe("pad level", () => {
  it("maps the gain range onto a 0-100 bar", () => {
    expect(getPadLevelPercent(1.5)).toBe(100);
    expect(getPadLevelPercent(1)).toBe(67);
    expect(getPadLevelPercent(0.75)).toBe(50);
    expect(getPadLevelPercent(0)).toBe(0);
  });

  it("draws nothing for values that cannot be heard", () => {
    expect(getPadLevelPercent(-1)).toBe(0);
    expect(getPadLevelPercent(Number.NaN)).toBe(0);
    expect(getPadLevelPercent(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("formats decibels with the sign that tells +3 from -3", () => {
    expect(formatPadGainDb(1)).toEqual({ muted: false, value: "0" });
    expect(formatPadGainDb(1.5)).toEqual({ muted: false, value: "+3.5" });
    expect(formatPadGainDb(0.5)).toEqual({ muted: false, value: "−6.0" });
    expect(formatPadGainDb(0.05)).toEqual({ muted: false, value: "−26.0" });
  });

  it("never announces two settable gains the same way", () => {
    // Every step of the 0-1.5 field, 0.05 at a time. Whole decibels gave nine
    // pairs the same reading; 0.95 and 1.05 both said "0".
    const labels = new Set<string>();
    for (let step = 1; step <= 30; step += 1) {
      const { muted, value } = formatPadGainDb(step * 0.05);
      expect(muted).toBe(false);
      labels.add(value);
    }
    expect(labels.size).toBe(30);
  });

  it("says muted instead of a number for silence", () => {
    expect(formatPadGainDb(0)).toEqual({ muted: true, value: "" });
    expect(formatPadGainDb(Number.NaN)).toEqual({ muted: true, value: "" });
  });
});
