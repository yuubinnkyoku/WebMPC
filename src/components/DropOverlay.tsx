import { useT } from "../i18n/useT";
import type { DropTarget } from "./useFileDrop";

/**
 * The screen while files are dragged over the app.
 *
 * It used to say "audio lands on the pad under the pointer" while outlining
 * nothing: the scrim dimmed every pad and the card sat in the middle of the
 * pattern grid, so the sentence described something the picture hid. The pad
 * under the pointer is now outlined above the scrim and named in the card, and
 * the font and hint change with it, so what will happen is visible before the
 * file is let go.
 */
export function DropOverlay({ target }: { target?: DropTarget }) {
  const t = useT();
  return (
    <div className="drop-overlay" data-anchor={target?.anchor ?? "center"} aria-hidden="true">
      {target ? (
        <span
          className="drop-target-ring"
          style={{
            left: `${target.rect.x}px`,
            top: `${target.rect.y}px`,
            width: `${target.rect.width}px`,
            height: `${target.rect.height}px`
          }}
        ></span>
      ) : null}
      <div className="drop-card">
        <m3e-icon name="upload"></m3e-icon>
        <strong>{target ? t("drop.titlePad", { pad: target.label }) : t("drop.title")}</strong>
        <span>{target ? t("drop.hintPad") : t("drop.hint")}</span>
      </div>
    </div>
  );
}
