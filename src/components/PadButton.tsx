import { useRef } from "react";
import type { PointerEvent } from "react";
import type { Pad, Sample } from "../types/models";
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
  const gesture = useRef<{ id: number; x: number; y: number; cancelled: boolean } | null>(null);

  function press(event: PointerEvent<HTMLButtonElement>) {
    if (typeof event.currentTarget.setPointerCapture === "function") {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, cancelled: false };
    onSelect();
    void onTrigger();
  }

  // A scroll that starts on a pad still fires the pad (touchstart latency is
  // the point of a sampler). Once the finger travels far enough that the
  // browser is scrolling, cut the voice instead of letting a 3 s sample run.
  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = gesture.current;
    if (!current || current.cancelled || event.pointerType !== "touch" || event.pointerId !== current.id) return;
    if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > 10) {
      current.cancelled = true;
      onCancel();
    }
  }

  function cancel(event: PointerEvent<HTMLButtonElement>) {
    const current = gesture.current;
    gesture.current = null;
    // A move past the threshold already stopped the voice; cancel is the same
    // gesture ending, not a second abort.
    if (!current?.cancelled) onCancel();
    release(event);
  }

  function release(event: PointerEvent<HTMLButtonElement>) {
    gesture.current = null;
    if (
      typeof event.currentTarget.hasPointerCapture === "function" &&
      typeof event.currentTarget.releasePointerCapture === "function" &&
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    onStop();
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
      className={`pad ${selected ? "selected" : ""} ${active ? "active" : ""}`}
      onClick={(event) => {
        if (event.detail === 0) {
          onSelect();
          void onTrigger();
        }
      }}
      onPointerCancel={cancel}
      onPointerDown={press}
      onPointerMove={move}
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
    </button>
  );
}
