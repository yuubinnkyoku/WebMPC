import { useCallback, useRef } from "react";
import type { MouseEvent, PointerEvent } from "react";

/** How long after a handled touch the browser may still deliver its click. */
const CLICK_AFTER_TOUCH_MS = 700;

/** Both a pointer event and a mouse event carry the modifiers the action reads. */
type ActivationSource = { shiftKey: boolean; altKey: boolean };

/**
 * Chromium synthesises no click while a second touch point is down, so a control
 * that only listens for click is dead the moment a finger rests on a pad. That
 * is the ordinary playing pose on a phone: one thumb holding a pad while the
 * other reaches for Play, for Record, or for a step, and all three were
 * unresponsive with no message saying why.
 *
 * Touch therefore activates on pointerup, which the browser keeps dispatching
 * mid-gesture, and the click that follows a single-finger tap is dropped so the
 * action never runs twice. Mouse, pen, and keyboard keep the click path, and a
 * keyboard-generated click (detail 0) is never dropped.
 */
export function useTouchActivation(activate: (event: ActivationSource) => void) {
  const handledAt = useRef(0);

  const onPointerUp = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType !== "touch") return;
      handledAt.current = event.timeStamp;
      activate(event);
    },
    [activate]
  );

  const onClick = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      const age = event.timeStamp - handledAt.current;
      if (event.detail !== 0 && handledAt.current !== 0 && age >= 0 && age <= CLICK_AFTER_TOUCH_MS) {
        handledAt.current = 0;
        return;
      }
      activate(event);
    },
    [activate]
  );

  return { onPointerUp, onClick };
}
