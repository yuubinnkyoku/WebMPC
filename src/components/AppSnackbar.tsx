import { useEffect, useRef } from "react";
import { useT } from "../i18n/useT";
import { useElementEvent } from "../m3e/useElementEvent";
import { useAppStore } from "../store/useAppStore";

type SnackbarElement = HTMLElement & { open: boolean; ariaLive: string };

/**
 * Visual result message. Mounted only while a notice exists so each message
 * gets a fresh element; `App` owns the persistent live region that announces it.
 */
export function AppSnackbar() {
  const t = useT();
  const notice = useAppStore((state) => state.notice);
  const dismissNotice = useAppStore((state) => state.dismissNotice);
  const ref = useRef<SnackbarElement | null>(null);

  useElementEvent(ref, "toggle", (element) => {
    if (!element.open) dismissNotice();
  });

  // m3e-snackbar sets `aria-live="polite"` in connectedCallback. The persistent
  // hidden live region in `App` announces the notice, so this one stays silent.
  useEffect(() => {
    if (ref.current) ref.current.ariaLive = "off";
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") dismissNotice();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dismissNotice]);

  if (!notice) return null;

  return (
    <m3e-snackbar
      ref={ref}
      open
      dismissible
      duration={6000}
      close-label={t("dialog.close")}
      aria-live="off"
    >
      {t(notice.key, notice.params)}
    </m3e-snackbar>
  );
}
