const TEXT_ENTRY_TAGS = new Set(["INPUT", "SELECT", "TEXTAREA"]);

type KeyboardTargetLike = {
  tagName?: unknown;
  isContentEditable?: unknown;
};

export function shouldIgnorePadKeyboardEventTarget(target: EventTarget | KeyboardTargetLike | null): boolean {
  if (!target || typeof target !== "object") return false;
  const tagName = "tagName" in target && typeof target.tagName === "string" ? target.tagName.toUpperCase() : undefined;
  return (tagName !== undefined && TEXT_ENTRY_TAGS.has(tagName)) || ("isContentEditable" in target && target.isContentEditable === true);
}

/**
 * A modal surface owns the keyboard. The dialogs used to be the only modal
 * thing in the app, so the pad shortcuts only checked for `m3e-dialog[open]`;
 * the settings drawer then let every letter key through to the pads behind it
 * while focus was correctly trapped inside the panel. Any surface that traps
 * focus publishes `data-modal-surface="open"` and is covered here.
 */
export const MODAL_SURFACE_SELECTOR = 'm3e-dialog[open], [data-modal-surface="open"]';

export function isModalSurfaceOpen(root: ParentNode | null = typeof document === "undefined" ? null : document): boolean {
  return root ? root.querySelector(MODAL_SURFACE_SELECTOR) !== null : false;
}
