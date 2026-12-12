import { useRef, useState } from "react";
import type { PointerEvent } from "react";
import type { Pad, Sample } from "../types/models";
import { getPadLevelPercent } from "../utils/padDefaults";
import { formatPadAriaLabel, formatPadMidiLabel, formatPadSampleLabel } from "../utils/padLabel";

type Props = {
  pad: Pad;
  sample?: Sample;
  selected: boolean;
  active: boolean;
  shortcut?: string;
  tabIndex: number;
  /** 1-based grid placement; the surface draws pad 13-16 on top. */
  gridRow: number;
  gridColumn: number;
  onSelect: () => void;
  onTrigger: () => void;
  onStop: () => void;
  onCancel: () => void;
};

export function PadButton({ pad, sample, selected, active, shortcut, tabIndex, gridRow, gridColumn, onSelect, onTrigger, onStop, onCancel }: Props) {
  const sampleName = formatPadSampleLabel(sample);
  const midiLabel = formatPadMidiLabel(pad);
  // The pad is the only surface a player looks at while playing, and it said
  // nothing about level: gain 1.5 and gain 0 rendered identically. The bar is
  // the pad's share of the gain range, wide open at the field's 1.5 maximum; a
  // muted pad keeps the empty track in the error role, so "turned down to
  // nothing" is a shape and not just a colour. The exact value stays in the
  // drawer's field and in the pad's accessible name: an 85 px pad with three
  // lines of text has no room for a fourth, and a corner tag landed on the
  // keyboard badge.
  const level = getPadLevelPercent(pad.gain);
  const muted = pad.gain <= 0;
  // A pad can be held by more than one contact at once — two fingers on the same
  // pad, which is how a thumb and an index sustain one note. One pointer id per
  // pad meant the second contact fired the sample again and the first release
  // cut the voice the other contact was still holding.
  const contacts = useRef(new Set<number>());
  const [held, setHeld] = useState(false);

  function press(event: PointerEvent<HTMLButtonElement>) {
    if (typeof event.currentTarget.setPointerCapture === "function") {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (contacts.current.has(event.pointerId)) return;
    contacts.current.add(event.pointerId);
    if (contacts.current.size === 1) {
      setHeld(true);
      onSelect();
      void onTrigger();
    }
  }

  function cancel(event: PointerEvent<HTMLButtonElement>) {
    // The browser cancels every contact when it takes the gesture over for a
    // scroll or a zoom; the voice ends once, not once per contact.
    releaseCapture(event);
    contacts.current.delete(event.pointerId);
    if (contacts.current.size > 0) return;
    setHeld(false);
    onCancel();
  }

  function release(event: PointerEvent<HTMLButtonElement>) {
    releaseCapture(event);
    if (!contacts.current.delete(event.pointerId)) return;
    if (contacts.current.size > 0) return;
    setHeld(false);
    onStop();
  }

  function releaseCapture(event: PointerEvent<HTMLButtonElement>) {
    if (
      typeof event.currentTarget.hasPointerCapture === "function" &&
      typeof event.currentTarget.releasePointerCapture === "function" &&
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  return (
    <button
      type="button"
      data-pad-index={pad.padIndex}
      style={{ gridRowStart: gridRow + 1, gridColumnStart: gridColumn + 1 }}
      tabIndex={tabIndex}
      aria-label={formatPadAriaLabel(pad, sample, shortcut)}
      // A 84 px pad clips a long file name after two lines with no way to read
      // the rest; the row header in the pattern already carried the full name.
      title={sample ? sampleName : undefined}
      aria-current={selected ? "true" : undefined}
      className={`pad ${selected ? "selected" : ""} ${active ? "active" : ""} ${held ? "held" : ""}`}
      onClick={(event) => {
        if (event.detail === 0) {
          onSelect();
          void onTrigger();
        }
      }}
      onPointerCancel={cancel}
      onPointerDown={press}
      onPointerUp={release}
      onContextMenu={(event) => {
        event.preventDefault();
        onSelect();
      }}
    >
      <span className="pad-index">
        {pad.padIndex + 1}
        {shortcut ? <kbd>{shortcut}</kbd> : null}
      </span>
      <span className="pad-name">{sampleName}</span>
      <span className="pad-note">{midiLabel}</span>
      {sample ? (
        <span
          className={`pad-level ${muted ? "muted" : ""}`}
          data-pad-gain={pad.gain}
          aria-hidden="true"
          style={{ ["--pad-level" as string]: `${level}%` }}
        />
      ) : null}
    </button>
  );
}
