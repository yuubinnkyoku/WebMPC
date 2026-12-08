import { useEffect, useRef } from "react";
import type { RefObject } from "react";

/** Subscribes to an event dispatched by a custom element and reads the live element. */
export function useElementEvent<T extends HTMLElement>(ref: RefObject<T | null>, type: string, handler: (element: T) => void) {
  const savedHandler = useRef(handler);

  useEffect(() => {
    savedHandler.current = handler;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const listener = () => savedHandler.current(element);
    element.addEventListener(type, listener);
    return () => element.removeEventListener(type, listener);
  }, [ref, type]);
}
