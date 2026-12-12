import { useEffect } from "react";

type PaneSetter = (pane: "pads" | "pattern") => void;

/**
 * A breakpoint that hides the element holding focus takes the user's place with
 * it: the browser drops focus to the body, the grid's roving tabindex is lost,
 * and the next Tab starts at the top of the document instead of the cell that
 * was in hand. Three pivots do exactly that, and none of them is reachable by a
 * reload, which is why they survived every earlier pass:
 *
 *   1 279 / 1 280 — the stage shows one pane below 1 280 and both above it, so
 *   dragging the window one pixel hides all 256 cells of one panel;
 *   1 280 — the pane switch itself leaves the tab order;
 *   720 — the tempo field moves between the app bar and the pattern card.
 *
 * Restoring is deliberately narrow: only when the element was visible before the
 * resize, is hidden after it, and focus really fell to the body. A deliberate
 * click on empty space leaves focus on the body too, and stealing it back would
 * be worse than the loss.
 */
export function useFocusContinuity(setStagePane: PaneSetter) {
  useEffect(() => {
    let lastFocused: HTMLElement | null = null;
    let lastVisible = false;
    let frame = 0;

    function onFocusIn(event: FocusEvent) {
      const target = event.target;
      if (!(target instanceof HTMLElement) || target === document.body) return;
      lastFocused = target;
      // Recorded at focus time, not at resize time: the resize event fires after
      // the new layout is committed, so reading visibility there always says
      // "hidden" and the guard below could never tell a resize from a click on
      // empty space.
      lastVisible = target.getClientRects().length > 0;
    }

    function restore(element: HTMLElement) {
      const inPattern = element.closest(".sequence-panel");
      const inPads = element.closest(".stage-pads");
      const inBarTempo = element.closest(".app-bar-tempo");
      const inCardTempo = element.closest(".sequence-tempo");
      const inPaneSwitch = element.closest(".stage-pane-switch");
      // The pane has to come back before the element inside it can take focus,
      // so the focus call waits for the render that puts the panel on screen —
      // and keeps waiting for a few frames, because React commits that render in
      // a later task than the resize that caused it.
      const focusAfterRender = (selector: string, pane?: "pads" | "pattern") => {
        if (pane) setStagePane(pane);
        let attempts = 0;
        const attempt = () => {
          const target = document.querySelector<HTMLElement>(selector);
          if (target && target.getClientRects().length > 0) {
            target.focus();
            return;
          }
          if (attempts >= 12) return;
          attempts += 1;
          window.requestAnimationFrame(attempt);
        };
        window.requestAnimationFrame(attempt);
      };
      if (inPattern) focusAfterRender('.sequence-panel [data-step][tabindex="0"]', "pattern");
      else if (inPads) focusAfterRender('.pad-grid [data-pad-index][tabindex="0"]', "pads");
      else if (inBarTempo) focusAfterRender('.sequence-tempo input[type="number"]');
      else if (inCardTempo) focusAfterRender('.app-bar-tempo input[type="number"]');
      else if (inPaneSwitch) focusAfterRender('.sequence-panel [data-step][tabindex="0"]');
    }

    function onResize() {
      const element = lastFocused;
      if (!element || !lastVisible) return;
      if (frame) window.cancelAnimationFrame(frame);
      // Neither the media query nor the React render that reads it lands in the
      // frame the resize event fires in, so one frame is not enough: the element
      // is still visible when the event arrives and hidden a few frames later.
      // Poll until the question is answered — the element disappears, or the user
      // moves focus somewhere else first.
      let attempts = 0;
      const check = () => {
        frame = 0;
        const active = document.activeElement;
        if (active !== document.body && active !== element) {
          lastVisible = element.isConnected && element.getClientRects().length > 0;
          return;
        }
        // A field that leaves at a breakpoint is usually unmounted rather than
        // hidden, and focus falls to the body either way.
        if (!element.isConnected || element.getClientRects().length === 0) {
          lastVisible = false;
          restore(element);
          return;
        }
        if (attempts >= 20) return;
        attempts += 1;
        frame = window.requestAnimationFrame(check);
      };
      frame = window.requestAnimationFrame(check);
    }

    document.addEventListener("focusin", onFocusIn);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("resize", onResize);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [setStagePane]);
}
