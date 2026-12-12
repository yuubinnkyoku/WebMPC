import { describe, expect, it } from "vitest";
import { isModalSurfaceOpen, MODAL_SURFACE_SELECTOR, shouldIgnorePadKeyboardEventTarget } from "./keyboardTarget";

describe("pad keyboard event targets", () => {
  it("ignores text entry controls", () => {
    expect(shouldIgnorePadKeyboardEventTarget({ tagName: "INPUT" })).toBe(true);
    expect(shouldIgnorePadKeyboardEventTarget({ tagName: "select" })).toBe(true);
    expect(shouldIgnorePadKeyboardEventTarget({ tagName: "TEXTAREA" })).toBe(true);
  });

  it("keeps pad shortcuts working while a button has focus", () => {
    expect(shouldIgnorePadKeyboardEventTarget({ tagName: "BUTTON" })).toBe(false);
  });

  it("ignores contenteditable targets", () => {
    expect(shouldIgnorePadKeyboardEventTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
  });

  it("allows ordinary document targets", () => {
    expect(shouldIgnorePadKeyboardEventTarget(null)).toBe(false);
    expect(shouldIgnorePadKeyboardEventTarget({ tagName: "DIV" })).toBe(false);
    expect(shouldIgnorePadKeyboardEventTarget({})).toBe(false);
  });
});

describe("modal surfaces", () => {
  // The drawer traps focus but is not a dialog, so the pad shortcuts only asked
  // about m3e-dialog[open] and every letter key played a pad behind it.
  it("covers both dialogs and declared modal surfaces", () => {
    expect(MODAL_SURFACE_SELECTOR).toContain("m3e-dialog[open]");
    expect(MODAL_SURFACE_SELECTOR).toContain('[data-modal-surface="open"]');
  });

  it("reports an open surface and nothing else", () => {
    const open = { querySelector: () => ({}) } as unknown as ParentNode;
    const closed = { querySelector: () => null } as unknown as ParentNode;
    expect(isModalSurfaceOpen(open)).toBe(true);
    expect(isModalSurfaceOpen(closed)).toBe(false);
    expect(isModalSurfaceOpen(null)).toBe(false);
  });
});
