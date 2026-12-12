import { useCallback, useEffect, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { SegmentedControl } from "../m3e/controls";
import { audioEngine } from "../services/audio";
import { shouldWarnSilentPad, triggerPad } from "../services/padTrigger";
import { useAppStore } from "../store/useAppStore";
import type { Bank, Pad, Sample } from "../types/models";
import { ActiveInputs } from "../utils/activeInputs";
import { BANKS } from "../utils/banks";
import { getKeyboardPadIndex, getKeyboardPadLabel } from "../utils/keyboardPads";
import { copyPadSound, pastePadSound } from "./padSoundTransfer";
import { getPadColumnPosition, getPadRowPosition } from "../utils/padLayout";
import { getNextPadIndex } from "../utils/padNavigation";
import { isModalSurfaceOpen, shouldIgnorePadKeyboardEventTarget } from "../utils/keyboardTarget";
import { getVisiblePads } from "../utils/visiblePads";
import { PadButton } from "./PadButton";
import { PanelHeader } from "./PanelHeader";

type Props = {
  pads: Pad[];
  samples: Sample[];
  /** Re-reads the project after a pasted sound is written. */
  onRefresh?: () => void | Promise<void>;
};

/** A modal surface owns the keyboard; pad shortcuts must not play behind it. */
function hasOpenDialog(): boolean {
  return isModalSurfaceOpen();
}

export function PadGrid({ pads, samples, onRefresh }: Props) {
  const t = useT();
  const activeKeyboardPads = useRef(new ActiveInputs<Pad>());
  const gridRef = useRef<HTMLDivElement>(null);
  const selectedBank = useAppStore((state) => state.selectedBank);
  const audioReady = useAppStore((state) => state.audio.ready);
  const selectedPadIndex = useAppStore((state) => state.selectedPadIndex);
  const triggeredPads = useAppStore((state) => state.triggeredPads);
  const setSelectedBank = useAppStore((state) => state.setSelectedBank);
  const setSelectedPadIndex = useAppStore((state) => state.setSelectedPadIndex);
  const flashPad = useAppStore((state) => state.flashPad);
  const setError = useAppStore((state) => state.setError);
  const showNotice = useAppStore((state) => state.showNotice);
  // The key listener is bound once per visible pad set; keep the refresh
  // callback current without rebinding it on every render.
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const visiblePads = useMemo(() => getVisiblePads(pads, selectedBank), [pads, selectedBank]);
  // The surface is drawn bottom-up like the instrument, so the rendered order
  // is a grid placement and never a reorder of the pad list itself.
  const renderedPads = useMemo(
    () =>
      visiblePads.map((pad) => ({
        pad,
        row: getPadRowPosition(pad.padIndex, visiblePads.length),
        column: getPadColumnPosition(pad.padIndex)
      })),
    [visiblePads]
  );
  // One tab stop for the whole pad surface; the selected pad is the entry point.
  const rovingPadIndex = visiblePads.some((pad) => pad.padIndex === selectedPadIndex)
    ? selectedPadIndex
    : visiblePads[0]?.padIndex;

  const onGridKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.altKey || event.metaKey || rovingPadIndex === undefined) return;
      // Move from the pad that has focus, not from the selection: a pad can be
      // focused without being selected, and the arrow then jumped to a column
      // the user was not looking at.
      const focusedIndex = (event.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-pad-index]")?.dataset.padIndex;
      const origin = focusedIndex === undefined ? rovingPadIndex : Number(focusedIndex);
      const next = getNextPadIndex(origin, event.key, { ctrlKey: event.ctrlKey });
      if (next === undefined) return;
      event.preventDefault();
      setSelectedPadIndex(next);
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-pad-index="${next}"]`)?.focus();
    },
    [rovingPadIndex, setSelectedPadIndex]
  );

  const trigger = useCallback(async (pad: Pad) => {
    setSelectedPadIndex(pad.padIndex);
    if (!audioReady) {
      // A pad hit before the audio engine starts is the most common first
      // action; say why nothing was heard instead of failing silently.
      showNotice({ key: "snackbar.audioNeeded" });
      return;
    }
    if (!samples.some((sample) => sample.id === pad.sampleId)) {
      // An empty pad is the most obvious object on the working screen. Without
      // this, a press changed only the selection ring and read as broken. Said
      // once per pad: the notice covered the bottom of the step grid while a new
      // project, whose sixteen pads are all empty, was being programmed.
      if (shouldWarnSilentPad(pad.id)) showNotice({ key: "snackbar.padEmpty" });
      return;
    }
    try {
      flashPad(pad.bank, pad.padIndex);
      await triggerPad(pad, 1);
    } catch (error) {
      setError(toAppError(error, "error.pad.play"));
    }
  }, [audioReady, flashPad, samples, setError, setSelectedPadIndex, showNotice]);

  const stop = useCallback((pad: Pad) => {
    if (!pad.oneShot) {
      audioEngine.stopPad(pad);
    }
  }, []);

  useEffect(() => {
    function releaseActivePads() {
      activeKeyboardPads.current.drain().forEach(stop);
    }

    function onVisibilityChange() {
      if (document.visibilityState === "hidden") releaseActivePads();
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || shouldIgnorePadKeyboardEventTarget(event.target) || hasOpenDialog()) return;
      // Copying a pad's sound is two keys on the surface the sound lives on.
      // Typing the eight values back from the drawer took 40 gestures and the
      // panel covered the grid it was copied from.
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
        const key = event.key.toLowerCase();
        if (key === "c" || key === "v") {
          const selected = visiblePads.find((item) => item.padIndex === selectedPadIndex);
          if (!selected) return;
          event.preventDefault();
          if (key === "c") copyPadSound(selected);
          else void pastePadSound(selected, samples, () => onRefreshRef.current?.());
          return;
        }
      }
      // Ctrl+Z is undo on the step grid, and it used to play pad 13 as well:
      // one key, two actions. Any modifier that means "command" belongs to the
      // other surface, never to the keyboard pads.
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const padIndex = getKeyboardPadIndex(event.code);
      if (padIndex === undefined) return;
      const pad = visiblePads.find((item) => item.padIndex === padIndex);
      if (!pad) return;
      event.preventDefault();
      const previous = activeKeyboardPads.current.hold(event.code, pad);
      if (previous) stop(previous);
      setSelectedPadIndex(pad.padIndex);
      void trigger(pad);
    }

    function onKeyUp(event: KeyboardEvent) {
      // Releasing a key is not an instruction: a pad held while Ctrl goes down
      // must still release, so the modifiers are deliberately not checked here.
      const padIndex = getKeyboardPadIndex(event.code);
      if (padIndex === undefined) return;
      const pad = activeKeyboardPads.current.release(event.code);
      if (!pad) return;
      event.preventDefault();
      stop(pad);
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseActivePads);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      releaseActivePads();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseActivePads);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [samples, selectedPadIndex, setSelectedPadIndex, stop, trigger, visiblePads]);

  return (
    <m3e-card variant="outlined" className="panel pad-panel">
      <PanelHeader title={t("pads.title")}>
        <SegmentedControl
          label={t("pads.bank")}
          value={selectedBank}
          options={BANKS.map((bank) => ({ value: bank, label: bank }))}
          onChange={(value) => setSelectedBank(value as Bank)}
        />
      </PanelHeader>
      <div slot="content" className="panel-stack">
        <div
          ref={gridRef}
          className="pad-grid"
          role="group"
          aria-label={t("pads.bankGrid", { bank: selectedBank })}
          aria-describedby="pad-grid-hint"
          onKeyDown={onGridKeyDown}
        >
          {renderedPads.map(({ pad, row, column }) => (
            <PadButton
              key={pad.id}
              pad={pad}
              sample={samples.find((sample) => sample.id === pad.sampleId)}
              selected={pad.padIndex === selectedPadIndex}
              active={Date.now() - (triggeredPads[`${pad.bank}:${pad.padIndex}`] ?? 0) < 180}
              shortcut={getKeyboardPadLabel(pad.padIndex)}
              tabIndex={pad.padIndex === rovingPadIndex ? 0 : -1}
              gridRow={row}
              gridColumn={column}
              onSelect={() => setSelectedPadIndex(pad.padIndex)}
              onTrigger={() => trigger(pad)}
              onStop={() => stop(pad)}
              onCancel={() => audioEngine.stopPad(pad)}
            />
          ))}
        </div>
        {audioReady ? (
          <details className="pad-hints">
            <summary>{t("pads.shortcutsSummary")}</summary>
            <p className="supporting-text" id="pad-grid-hint">
              {t("pads.hintReady")}
            </p>
          </details>
        ) : (
          /* Before audio starts the only thing to say is "start audio", and a
             disclosure that opens onto the sentence it already shows is a
             control that does nothing. The sentence stays a plain paragraph,
             keeping the id the grid describes itself with. */
          <p className="supporting-text pad-audio-hint" id="pad-grid-hint">
            {t("pads.hintNoAudio")}
          </p>
        )}
      </div>
    </m3e-card>
  );
}
