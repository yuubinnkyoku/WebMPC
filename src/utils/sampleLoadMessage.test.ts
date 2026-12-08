import { describe, expect, it } from "vitest";
import { formatSampleLoadFailureMessage, formatSampleName } from "./sampleLoadMessage";

describe("sample load failure messages", () => {
  it("formats sample names for error messages", () => {
    expect(formatSampleName("  kick.wav  ")).toBe("kick.wav");
    expect(formatSampleName("   ")).toBe("Unnamed sample");
  });

  it("returns no message when every sample loaded", () => {
    expect(formatSampleLoadFailureMessage("load", [])).toBeUndefined();
  });

  it("uses singular copy for one failed sample", () => {
    expect(formatSampleLoadFailureMessage("load", ["kick.wav"])).toBe("Unable to load 1 sample: kick.wav");
  });

  it("falls back for blank failed sample names", () => {
    expect(formatSampleLoadFailureMessage("load", ["   "])).toBe("Unable to load 1 sample: Unnamed sample");
  });

  it("limits long failed sample lists", () => {
    expect(formatSampleLoadFailureMessage("upload", ["a.wav", "b.wav", "c.wav", "d.wav", "e.wav"])).toBe(
      "Unable to upload missing sample file data for 5 samples: a.wav, b.wav, c.wav, and 2 more"
    );
  });
});
