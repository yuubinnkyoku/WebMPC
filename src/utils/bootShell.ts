/**
 * The static shell in `index.html` covers the page until React commits its first
 * render. Every path that leaves the app on screen — a normal mount and the
 * crash boundary — removes it, so it can never hide the UI it is standing in
 * for. Removing an absent element is a no-op, so calling it twice is safe.
 */
export function removeBootShell() {
  document.getElementById("boot")?.remove();
}
