import { describe, expect, it } from "vitest";
import { getPadColumnPosition, getPadRowPosition } from "./padLayout";

describe("padLayout", () => {
  it("draws the last row on top so pad 1 is the lower-left pad", () => {
    // Row 0 of the surface holds pads 13-16, the bottom row holds pads 1-4.
    expect(getPadRowPosition(12, 16)).toBe(0);
    expect(getPadRowPosition(15, 16)).toBe(0);
    expect(getPadRowPosition(8, 16)).toBe(1);
    expect(getPadRowPosition(4, 16)).toBe(2);
    expect(getPadRowPosition(0, 16)).toBe(3);
    expect(getPadRowPosition(3, 16)).toBe(3);
  });

  it("keeps pad 1 in the left column", () => {
    expect(getPadColumnPosition(0)).toBe(0);
    expect(getPadColumnPosition(3)).toBe(3);
    expect(getPadColumnPosition(12)).toBe(0);
  });

  it("keeps leftover pads in the bottom-left corner", () => {
    // A partial last row (8 pads) still starts at pad 1 at the bottom.
    expect(getPadRowPosition(0, 8)).toBe(1);
    expect(getPadRowPosition(7, 8)).toBe(0);
  });
});
