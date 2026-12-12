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

  it("stays at the grid edges vertically", () => {
    // Pad 1 is the lower-left pad, so Down from it stays; pads 13-16 are the top row.
    expect(getNextPadIndex(0, "ArrowDown")).toBe(0);
    expect(getNextPadIndex(3, "ArrowDown")).toBe(0);
    expect(getNextPadIndex(13, "ArrowUp")).toBe(15);
    expect(getNextPadIndex(15, "ArrowUp")).toBe(15);
    // Pad 5 sits one rendered row above pad 1.
    expect(getNextPadIndex(0, "ArrowUp")).toBe(4);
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
