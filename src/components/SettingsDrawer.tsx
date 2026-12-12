import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useT } from "../i18n/useT";

type DrawerElement = HTMLElement & { end: boolean };

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
};

/**
 * The modal end drawer that holds everything not needed while playing: the
 * project list, audio setup, MIDI, sync, and preferences. Those cards used to
 * push the pad surface 3 500 px down the page.
 *
 * The drawer container animates the panel itself, so this wrapper only keeps
 * the `end` attribute in sync with React state, restores focus to whatever
 * opened it, and closes on Escape.
 */
export function SettingsDrawer({ open, onClose, title, children }: Props) {
  const t = useT();
  const ref = useRef<DrawerElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (open && !element.end) element.end = true;
    if (!open && element.end) element.end = false;
    // Focus is trapped in the panel, but the document-level pad shortcuts only
    // knew about dialogs: with the drawer open, Q and 2 still played and
    // selected the pads behind it. The flag marks the surface as modal for
    // those listeners, which cannot see React state.
    element.dataset.modalSurface = open ? "open" : "closed";
  }, [open]);

  // Focus moves into the panel so the first Tab reaches its controls rather
  // than the page behind it, and returns to the trigger on close.
  useEffect(() => {
    if (open) {
      restoreFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const timer = window.setTimeout(() => headingRef.current?.focus(), 60);
      return () => window.clearTimeout(timer);
    }
    const target = restoreFocus.current;
    if (target?.isConnected) target.focus();
    return undefined;
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handler = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // A dialog opened from the drawer owns Escape: the project-delete
      // confirmation used to have its Escape swallowed here, so the first press
      // closed the drawer and left the dialog behind with no backdrop left to
      // dismiss it, and the second press finally reached the dialog.
      if (document.querySelector("m3e-dialog[open]")) return;
      event.preventDefault();
      onCloseRef.current();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open]);

  return (
    <m3e-drawer-container ref={ref} end-divider end-mode="over" className="settings-drawer-container">
      <div slot="end" id="settings-drawer" className="settings-drawer" ref={panelRef} aria-hidden={open ? undefined : "true"}>
        <div className="settings-drawer-header">
          <h2 className="settings-drawer-title" ref={headingRef} tabIndex={-1}>
            {title}
          </h2>
          <m3e-icon-button aria-label={t("app.closeSettings")} title={t("app.closeSettings")} onClick={onClose}>
            <m3e-icon name="close"></m3e-icon>
          </m3e-icon-button>
        </div>
        <div className="settings-drawer-body">{children}</div>
      </div>
    </m3e-drawer-container>
  );
}
