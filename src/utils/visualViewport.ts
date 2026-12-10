export type ViewportMetrics = {
  height: number;
  offsetTop: number;
};

/**
 * How much of the layout viewport is hidden by the on-screen keyboard. Browsers
 * either resize the layout viewport (`resizes-content`) or leave it and shrink
 * the visual viewport (`resizes-visual`); this covers both. Insets below 100 px
 * are browser-chrome jitter (URL bar), not a keyboard, and are ignored.
 */
export function keyboardInset(innerHeight: number, viewport: ViewportMetrics): number {
  if (!Number.isFinite(innerHeight) || !Number.isFinite(viewport.height) || !Number.isFinite(viewport.offsetTop)) return 0;
  const inset = Math.round(innerHeight - viewport.height - viewport.offsetTop);
  return inset >= 100 ? inset : 0;
}

/**
 * How far to scroll so that `rect` sits in the middle of the visible area.
 * Returns 0 when the control is already fully visible.
 */
export function focusScrollDelta(
  rect: { top: number; bottom: number; height: number },
  viewport: ViewportMetrics,
  margin = 8
): number {
  const top = viewport.offsetTop;
  const bottom = top + viewport.height;
  if (rect.top >= top + margin && rect.bottom <= bottom - margin) return 0;
  const target = top + (viewport.height - rect.height) / 2;
  return Math.round(rect.top - target);
}

/**
 * Keeps the focused text control inside the visible area when the keyboard
 * opens, and publishes the keyboard height as `--app-keyboard-inset` so fixed
 * surfaces (the snackbar) can move above it. Returns a cleanup function.
 */
export function installVisualViewportHandling(): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  let frame = 0;

  const sync = () => {
    frame = 0;
    document.documentElement.style.setProperty("--app-keyboard-inset", `${keyboardInset(window.innerHeight, viewport)}px`);
    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return;
    if (!["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName)) return;
    const rect = active.getBoundingClientRect();
    const delta = focusScrollDelta({ top: rect.top, bottom: rect.bottom, height: rect.height }, viewport);
    if (delta !== 0) window.scrollBy({ top: delta, behavior: "auto" });
  };

  const schedule = () => {
    if (frame === 0) frame = window.requestAnimationFrame(sync);
  };

  sync();
  viewport.addEventListener("resize", schedule);
  return () => {
    viewport.removeEventListener("resize", schedule);
    if (frame !== 0) window.cancelAnimationFrame(frame);
    document.documentElement.style.removeProperty("--app-keyboard-inset");
  };
}
