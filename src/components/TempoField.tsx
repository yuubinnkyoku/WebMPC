import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n/useT";
import { TextField } from "../m3e/controls";
import { sequencer } from "../services/sequencer";
import { parseRequiredNumberInput } from "../utils/numberInput";

type Props = {
  projectId: string;
  /** The stored tempo, which is the one value the field must never invent. */
  bpm: number;
  /** Writes the tempo; the project is named because unmount flushes can outlive it. */
  onChange: (bpm: number, projectId: string) => void;
};

/** Long enough to keep a half-typed number out of IndexedDB, short enough that a
 * closed laptop does not lose the tempo the pattern was already playing at. */
const COMMIT_DELAY_MS = 450;

/**
 * The tempo field.
 *
 * There were two of them — one in the app bar above 720 px, one in the pattern
 * card below it — with the same label, the same range, and different behaviour:
 * the app bar wrote the value 450 ms after the last keystroke, the card wrote it
 * only on blur. Typing 96 on a phone left the field reading 96, the sequencer
 * playing at 96, and IndexedDB still holding 120, so a reload put the pattern
 * back at the old tempo. Both surfaces now render this field, so the duplicate
 * cannot drift again.
 */
export function TempoField({ projectId, bpm, onChange }: Props) {
  const t = useT();
  const [draft, setDraft] = useState(String(bpm));
  const [bpmError, setBpmError] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  // Read by the unmount flush, which must not re-run when a prop changes.
  const latest = useRef({ projectId, stored: bpm, pending: undefined as number | undefined, onChange });
  latest.current.projectId = projectId;
  latest.current.stored = bpm;
  latest.current.onChange = onChange;

  useEffect(() => {
    setDraft(String(bpm));
    setBpmError(false);
    return () => {
      if (timer.current !== undefined) window.clearTimeout(timer.current);
    };
  }, [projectId, bpm]);

  useEffect(
    () => () => {
      // A resize moves this control between the app bar and the card. Leaving it
      // with a value nobody wrote would be the same loss the phone field had.
      const pending = latest.current.pending;
      if (timer.current !== undefined) window.clearTimeout(timer.current);
      if (pending === undefined || pending === latest.current.stored) return;
      latest.current.onChange(pending, latest.current.projectId);
    },
    []
  );

  function commit() {
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current);
      timer.current = undefined;
    }
    const stored = latest.current.stored;
    const next = parseRequiredNumberInput(draft);
    if (next === undefined || next < 20 || next > 300) {
      // An empty or out-of-range draft cannot be saved. Restore the stored value
      // so the field never looks erased, and put the live tempo back with it.
      setBpmError(true);
      setDraft(String(stored));
      sequencer.setBpm(stored);
      latest.current.pending = undefined;
      return;
    }
    setBpmError(false);
    latest.current.pending = undefined;
    if (next !== stored) onChange(next, projectId);
  }

  function applyLive(value: string) {
    setDraft(value);
    const next = parseRequiredNumberInput(value);
    if (next === undefined || next < 20 || next > 300) {
      setBpmError(true);
      return;
    }
    setBpmError(false);
    sequencer.setBpm(next);
    if (next === latest.current.stored) {
      latest.current.pending = undefined;
      if (timer.current !== undefined) {
        window.clearTimeout(timer.current);
        timer.current = undefined;
      }
      return;
    }
    latest.current.pending = next;
    if (timer.current !== undefined) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      latest.current.pending = undefined;
      onChange(next, projectId);
    }, COMMIT_DELAY_MS);
  }

  return (
    <TextField
      label={t("project.bpm")}
      type="number"
      min={20}
      max={300}
      value={draft}
      error={bpmError}
      errorText={t("project.bpmError")}
      onChange={applyLive}
      onBlur={commit}
      onKeyDown={(event) => {
        // Enter commits without leaving the field. Blurring it dropped the focus
        // ring onto BODY and sent the next Tab back to the top of the page, on
        // the control a keyboard user visits most.
        if (event.key === "Enter") {
          commit();
          return;
        }
        // type="number" still accepts e, +, - and . and empties the field when a
        // letter slips in; a BPM is a whole number, so the key is refused before
        // the browser can wipe the value.
        if (event.key.length === 1 && !/[0-9]/.test(event.key) && !event.ctrlKey && !event.metaKey) {
          event.preventDefault();
        }
      }}
    />
  );
}
