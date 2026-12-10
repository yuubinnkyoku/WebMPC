import { describe, expect, it } from "vitest";
import { focusScrollDelta, keyboardInset } from "./visualViewport";

describe("visual viewport", () => {
  it("derives the keyboard inset from either resize model", () => {
    expect(keyboardInset(844, { height: 340, offsetTop: 0 })).toBe(504);
    expect(keyboardInset(844, { height: 844, offsetTop: 0 })).toBe(0);
    expect(keyboardInset(844, { height: 794, offsetTop: 0 })).toBe(0);
    expect(keyboardInset(844, { height: 340, offsetTop: 120 })).toBe(384);
  });

  it("leaves a visible control alone", () => {
    const viewport = { height: 340, offsetTop: 0 };
    expect(focusScrollDelta({ top: 120, bottom: 168, height: 48 }, viewport)).toBe(0);
  });

  it("centres a control left below the fold", () => {
    const viewport = { height: 340, offsetTop: 0 };
    // Target top = 0 + (340 - 28) / 2 = 156.
    expect(focusScrollDelta({ top: 361, bottom: 389, height: 28 }, viewport)).toBe(205);
  });

  it("respects a panned visual viewport", () => {
    const viewport = { height: 340, offsetTop: 200 };
    // Visible 200..540; target top = 200 + (340 - 28) / 2 = 356.
    expect(focusScrollDelta({ top: 540, bottom: 568, height: 28 }, viewport)).toBe(184);
  });

  it("ignores non-finite metrics", () => {
    expect(keyboardInset(Number.NaN, { height: 340, offsetTop: 0 })).toBe(0);
  });
});
