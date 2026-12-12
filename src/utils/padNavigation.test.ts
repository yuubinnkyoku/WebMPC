import { describe, expect, it } from "vitest";
import { getNextPadIndex } from "./padNavigation";

describe("getNextPadIndex", () => {
  it("moves horizontally inside a row", () => {
    expect(getNextPadIndex(0, "ArrowRight")).toBe(1);
    expect(getNextPadIndex(1, "ArrowLeft")).toBe(0);
  });

  it("stays at the row edges instead of wrapping", () => {
    expect(getNextPadIndex(3, "ArrowRight")).toBe(3);
    expect(getNextPadIndex(4, "ArrowLeft")).toBe(4);
    expect(getNextPadIndex(15, "ArrowRight")).toBe(15);
  });

  it("moves vertically by one rendered row, which runs toward lower numbers", () => {
    // Pad 13-16 is the top row, so Down from pad 1 (bottom-left) leaves the grid.
    expect(getNextPadIndex(8, "ArrowDown")).toBe(4);
    expect(getNextPadIndex(4, "ArrowUp")).toBe(8);
  });

  it("leaves the grid vertically instead of sliding to another column", () => {
    // Pad 1-4 is the bottom row and pad 13-16 the top one. Clamping used to
    // keep the index inside the grid at the wrong column: Down from pad 4 went
    // to pad 1, Up from pad 13 to pad 16.
    expect(getNextPadIndex(0, "ArrowDown")).toBeUndefined();
    expect(getNextPadIndex(3, "ArrowDown")).toBeUndefined();
    expect(getNextPadIndex(12, "ArrowUp")).toBeUndefined();
    expect(getNextPadIndex(15, "ArrowUp")).toBeUndefined();
    // Pad 5 sits one rendered row above pad 1.
    expect(getNextPadIndex(0, "ArrowUp")).toBe(4);
    expect(getNextPadIndex(12, "ArrowDown")).toBe(8);
  });

  it("jumps to row edges with Home and End", () => {
    expect(getNextPadIndex(6, "Home")).toBe(4);
    expect(getNextPadIndex(6, "End")).toBe(7);
  });

  it("jumps to the grid edges with ctrl+Home and ctrl+End", () => {
    expect(getNextPadIndex(6, "Home", { ctrlKey: true })).toBe(0);
    expect(getNextPadIndex(6, "End", { ctrlKey: true })).toBe(15);
  });

  it("ignores keys it does not handle", () => {
    expect(getNextPadIndex(2, "Enter")).toBeUndefined();
    expect(getNextPadIndex(2, "PageDown")).toBeUndefined();
  });

  it("clamps an out-of-range current index", () => {
    expect(getNextPadIndex(99, "ArrowLeft")).toBe(14);
    expect(getNextPadIndex(-3, "ArrowRight")).toBe(1);
  });
});
