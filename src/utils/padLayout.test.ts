import { describe, expect, it } from "vitest";
import { getPadColumnPosition, getPadRowPosition, sortPadsForSurface } from "./padLayout";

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

describe("sortPadsForSurface", () => {
  const pads = (count: number) => Array.from({ length: count }, (_, index) => ({ padIndex: index }));

  it("gives every pad a row, top row first", () => {
    // The step matrix builds one row per pad from this order. Grouping the pads
    // into drawn lines and keeping only the first of each left 12 of 16 pads
    // without a row, so their steps could not be programmed at all.
    expect(sortPadsForSurface(pads(16)).map((pad) => pad.padIndex + 1)).toEqual([
      13, 14, 15, 16,
      9, 10, 11, 12,
      5, 6, 7, 8,
      1, 2, 3, 4
    ]);
  });

  it("keeps every pad exactly once", () => {
    const order = sortPadsForSurface(pads(16)).map((pad) => pad.padIndex);
    expect(new Set(order).size).toBe(16);
    expect(order).toHaveLength(16);
  });

  it("puts a partial top row first", () => {
    expect(sortPadsForSurface(pads(6)).map((pad) => pad.padIndex + 1)).toEqual([5, 6, 1, 2, 3, 4]);
  });

  it("does not mutate the input", () => {
    const input = pads(16);
    const before = input.map((pad) => pad.padIndex);
    sortPadsForSurface(input);
    expect(input.map((pad) => pad.padIndex)).toEqual(before);
  });
});
