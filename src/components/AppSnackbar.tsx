import { useEffect, useRef } from "react";
import { useT } from "../i18n/useT";
import { patchPad } from "../services/storage";
import { sequencer } from "../services/sequencer";
import { useElementEvent } from "../m3e/useElementEvent";
import { useAppStore } from "../store/useAppStore";

type SnackbarElement = HTMLElement & { open: boolean; ariaLive: string; isActionTaken: boolean };

type Props = {
  /** Re-read the project after an undo that wrote through the storage service. */
  onRefresh: () => void | Promise<void>;
};

/**
 * Visual result message. Mounted only while a notice exists so each message
 * gets a fresh element; `App` owns the persistent live region that announces it.
 */
export function AppSnackbar({ onRefresh }: Props) {
  const t = useT();
  const notice = useAppStore((state) => state.notice);
  const dismissNotice = useAppStore((state) => state.dismissNotice);
  const ref = useRef<SnackbarElement | null>(null);

  const noticeId = notice?.id;
  const action = notice?.action;
  useElementEvent(ref, "toggle", (element) => {
    // The action button closes the snackbar before the close event runs, so the
    // press has to be read off the element rather than from a separate handler.
    if (!element.open && element.isActionTaken && action) {
      if (action.kind === "undoSequenceClear") void sequencer.undoClear();
      if (action.kind === "undoStepEdit") void sequencer.undoEdit();
      // The sequencer carries its own snapshot to its subscribers; a pad row
      // lives in App's state, so the undo has to ask for a re-read.
      if (action.kind === "undoPadReset") void patchPad(action.padId, action.patch).then(() => onRefresh());
      // A paste carries the sample id as well as the seven parameters, because
      // it replaced both; putting back only the parameters would leave the
      // wrong sample under the right numbers.
      if (action.kind === "undoPadPaste") void patchPad(action.padId, action.patch).then(() => onRefresh());
    }
    // The element closing must only clear the notice it was showing. A new
    // notice can replace this one while the old close event is still queued;
    // clearing unconditionally swallowed the confirmation of a delete.
    if (!element.open && useAppStore.getState().notice?.id === noticeId) dismissNotice();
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
      className={action ? "snackbar-actionable" : undefined}
      dismissible
      action={action ? t("snackbar.undo") : ""}
      duration={action ? 9000 : 6000}
      close-label={t("dialog.close")}
      aria-live="off"
      role="presentation"
    >
      {t(notice.key, notice.params)}
    </m3e-snackbar>
  );
}
