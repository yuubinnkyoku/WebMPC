import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { ConfirmDialog, TextField } from "../m3e/controls";
import { sequencer } from "../services/sequencer";
import { ensureSequencePattern, getSequenceEvents } from "../services/storage";
import { shouldWarnSilentPad } from "../services/padTrigger";
import { useAppStore } from "../store/useAppStore";
import type { Pad, Project, Sample } from "../types/models";
import { sortPadsForSurface } from "../utils/padLayout";
import { countBankHits, countDormantHits, countOtherBankHits, findSequenceEvent, getOtherBankHitSteps, getStepLevelPercent, getStepVelocityPercent } from "../utils/sequencer";
import { useMediaQuery } from "../utils/useMediaQuery";
import { parseRequiredNumberInput } from "../utils/numberInput";
import { isModalSurfaceOpen, shouldIgnorePadKeyboardEventTarget } from "../utils/keyboardTarget";
import { getVisiblePads } from "../utils/visiblePads";
import { PanelHeader } from "./PanelHeader";
import { useSequencerTransport } from "./useSequencerTransport";
import { useTouchActivation } from "./useTouchActivation";

type Props = {
  project: Project;
  pads: Pad[];
  samples: Sample[];
  /** The header sits a screen away; the stage layout moves the verbs to the app bar. */
  showTransport?: boolean;
  /** Tempo is edited here, beside the grid it governs. */
  onBpmChange?: (bpm: number) => void;
};

export function SequencerPanel({ project, pads, samples, showTransport = true, onBpmChange }: Props) {
  const t = useT();
  const selectedBank = useAppStore((state) => state.selectedBank);
  // The row and the pad are the same object seen twice. With sixteen rows beside
  // sixteen pads the numbers alone were the only link, so the row of the pad in
  // hand now carries its own mark.
  const selectedPadIndex = useAppStore((state) => state.selectedPadIndex);
  const audioReady = useAppStore((state) => state.audio.ready);
  const showNotice = useAppStore((state) => state.showNotice);
  const setError = useAppStore((state) => state.setError);
  const { snapshot, ready, armedIdle, togglePlayback, toggleRecording, confirmClear, setConfirmClear, announcement } = useSequencerTransport(project.id);
  const gridRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeCell, setActiveCell] = useState({ row: 0, step: 0 });
  // The app bar carries the tempo field wherever it fits; the card carries it
  // otherwise, so the control is never more than one surface away.
  const compact = useMediaQuery("(max-width: 720px)");
  const [draftBpm, setDraftBpm] = useState(String(project.bpm));
  const [bpmError, setBpmError] = useState(false);
  const focusCell = useCallback((row: number, step: number) => setActiveCell({ row, step }), []);
  // A step on a pad with no sample is saved, counts as a hit, and plays
  // nothing. Say so once per entry instead of letting the silence read as a
  // broken transport.
  // A drag that ends over a cell still fires one click there; that click is the
  // paint's echo, not a second instruction. It is swallowed once, and only
  // within a moment of the release, so a deliberate second press on the same
  // cell is never lost.
  const paintedAt = useRef({ time: 0 });

  const toggleStepWithHint = useCallback(
    (pad: Pad, step: number, set: boolean, modifiers: { shiftKey: boolean; altKey: boolean }) => {
      if (paintedAt.current.time && Date.now() - paintedAt.current.time < 400) {
        paintedAt.current.time = 0;
        return;
      }
      // Shift raises the strength and Alt lowers it; both stop at the end of the
      // range. Shift used to cycle upward and wrap, so "louder" on a full hit
      // wrote the softest one.
      if (modifiers.shiftKey || modifiers.altKey) {
        void sequencer.nudgeStepVelocity(pad, step, modifiers.altKey ? -1 : 1);
        return;
      }
      if (!set && !pad.sampleId && shouldWarnSilentPad(pad.id)) {
        showNotice({ key: "sequencer.stepWithoutSample", params: { pad: pad.padIndex + 1 } });
      }
      void sequencer.toggleStep(pad, step).then((result) => {
        // A hit is one stray click away from gone. Clearing the whole pattern
        // offered a way back; taking one step away did not.
        if (result.removed) {
          showNotice({
            key: "snackbar.stepRemoved",
            params: { pad: pad.padIndex + 1, step: step + 1 },
            action: { kind: "undoStepEdit" }
          });
        }
      });
    },
    [showNotice]
  );

  /**
   * Dragging across the grid paints the state of the cell it started from: an
   * empty cell fills the run, a filled one clears it. Filling eight steps was
   * eight separate presses. Only a mouse paints — on a touch screen the same
   * drag has to keep scrolling the grid, or the steps past step 4 are
   * unreachable on a phone.
   */
  const dragStart = useRef<{ pad: Pad; step: number; set: boolean } | null>(null);
  const paint = useRef<{ enabled: boolean } | null>(null);

  // Nothing is written on the press: a press that does not move is a plain
  // click, and the click handler owns that. Writing here made every mouse click
  // a paint, so the click was swallowed and the removal never offered itself
  // back.
  const startPaint = useCallback((pad: Pad, step: number, set: boolean, event: PaintStart) => {
    if (event.pointerType !== "mouse" || event.button !== 0 || event.shiftKey || event.altKey) return;
    dragStart.current = { pad, step, set };
  }, []);

  const movePaint = useCallback((pad: Pad, step: number) => {
    const start = dragStart.current;
    if (!start) return;
    if (!paint.current) {
      // The first other cell the pointer reached: this is a drag, not a click.
      paint.current = { enabled: !start.set };
      sequencer.beginPaint();
      void sequencer.setStep(start.pad, start.step, start.set ? null : 1);
    }
    if (pad.id === start.pad.id && step === start.step) return;
    void sequencer.setStep(pad, step, paint.current.enabled ? 1 : null);
  }, []);

  useEffect(() => {
    function finish() {
      dragStart.current = null;
      if (!paint.current) return;
      paint.current = null;
      // The click that follows a drag is the paint's echo, not a second edit.
      paintedAt.current.time = Date.now();
      sequencer.endPaint();
    }
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    return () => {
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
  }, []);

  // The grid could lose a hit to one stray click with no way back, while
  // clearing the whole pattern offered an undo. One key now takes back the last
  // step edit wherever the focus sits on the surface.
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key.toLowerCase() !== "z" || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (shouldIgnorePadKeyboardEventTarget(event.target) || isModalSurfaceOpen()) return;
      event.preventDefault();
      void sequencer.undoEdit();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  const padsRef = useRef(pads);
  const projectRef = useRef(project);

  padsRef.current = pads;
  projectRef.current = project;

  const visiblePads = useMemo(() => getVisiblePads(pads, selectedBank), [pads, selectedBank]);
  // One row per pad, ordered the way the surface draws them: the row holding
  // pads 13-16 comes first and pad 1 is last.
  const rows = useMemo(() => sortPadsForSurface(visiblePads), [visiblePads]);
  const steps = useMemo(() => Array.from({ length: snapshot.stepCount }, (_, index) => index), [snapshot.stepCount]);
  const sampleById = useMemo(() => new Map(samples.map((sample) => [sample.id, sample])), [samples]);
  // The grid shows one bank, so the count next to it has to be that bank's: a
  // project-wide total reads "25 hits" over a bank holding 24. The rest of the
  // pattern is counted apart from it, because it still plays: a grid showing no
  // hit over a project holding eight of them in other banks read "0 hits" while
  // all eight sounded.
  const bankHits = useMemo(() => countBankHits(snapshot.events, visiblePads), [snapshot.events, visiblePads]);
  const dormantHits = useMemo(() => countDormantHits(snapshot.events, visiblePads), [snapshot.events, visiblePads]);
  const otherHits = useMemo(() => countOtherBankHits(snapshot.events, visiblePads), [snapshot.events, visiblePads]);
  const otherBankSteps = useMemo(() => getOtherBankHitSteps(snapshot.events, visiblePads), [snapshot.events, visiblePads]);

  // Geometry is measured on resize only and cached, because the transport reads
  // it eight times a second: a getBoundingClientRect per step would force a
  // layout of all 256 cells on every tick.
  const metrics = useRef({ gutter: 0, stepWidth: 0, viewport: 0, content: 0 });

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const measure = () => {
      const gutter = element.querySelector<HTMLElement>(".sequence-corner")?.offsetWidth ?? 0;
      const numbers = element.querySelectorAll<HTMLElement>(".sequence-step-number");
      const stepWidth = numbers.length > 1 ? numbers[1].offsetLeft - numbers[0].offsetLeft : 0;
      metrics.current = {
        gutter,
        stepWidth,
        viewport: element.clientWidth,
        content: element.scrollWidth
      };
    };
    // The right-edge fade is a cue for hidden steps, so it may only appear when
    // the grid really overflows, and must clear once the end is reached.
    const sync = () => {
      const overflow = element.scrollWidth > element.clientWidth + 1;
      const atEnd = element.scrollLeft + element.clientWidth >= element.scrollWidth - 1;
      element.dataset.overflow = overflow ? "true" : "false";
      element.dataset.atEnd = atEnd ? "true" : "false";
    };
    const update = () => {
      sync();
      measure();
    };
    update();
    element.addEventListener("scroll", sync, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      element.removeEventListener("scroll", sync);
      observer.disconnect();
    };
  }, [snapshot.stepCount]);

  // Follow the playhead. The grid needs 864px, so on a phone the pane shows 4 of
  // 16 steps: without this the transport would run three quarters of the loop
  // with nothing moving on screen. The move is one column wide per step and
  // instant, so it can never lag behind the transport, and the sticky row gutter
  // is added to the left edge so the column does not slide under it.
  useEffect(() => {
    if (!snapshot.playing) return;
    const element = scrollRef.current;
    const { gutter, stepWidth, viewport, content } = metrics.current;
    if (!element || stepWidth <= 0 || content <= viewport + 1) return;
    const left = gutter + snapshot.position * stepWidth;
    const margin = 8;
    const maxScroll = content - viewport;
    const current = element.scrollLeft;
    if (left + stepWidth > current + viewport - margin) {
      element.scrollLeft = Math.min(maxScroll, left + stepWidth - viewport + margin);
    } else if (left < current + gutter + margin) {
      element.scrollLeft = Math.max(0, left - gutter - margin);
    }
  }, [snapshot.position, snapshot.playing]);

  useEffect(() => {
    setActiveCell((current) => {
      const row = Math.min(current.row, Math.max(0, rows.length - 1));
      const step = Math.min(current.step, Math.max(0, snapshot.stepCount - 1));
      return row === current.row && step === current.step ? current : { row, step };
    });
  }, [snapshot.stepCount, rows.length]);

  // Light the pads the transport is playing. A sequenced hit went straight to
  // the audio engine, so the pad surface stayed dark through a whole bar: the
  // only cue that anything was sounding was the thin column under the playhead,
  // and nothing at all for the hits this grid does not draw.
  const flashPad = useAppStore((state) => state.flashPad);
  const flashedStep = useRef(-1);
  useEffect(() => {
    if (!snapshot.playing) {
      flashedStep.current = -1;
      return;
    }
    const step = snapshot.position;
    if (step < 0 || step === flashedStep.current) return;
    flashedStep.current = step;
    const playable = new Map(visiblePads.map((pad) => [pad.id, pad]));
    for (const event of snapshot.events) {
      if (event.step !== step) continue;
      const pad = playable.get(event.padId);
      if (pad) flashPad(pad.bank, pad.padIndex);
    }
  }, [snapshot.position, snapshot.playing, snapshot.events, visiblePads, flashPad]);

  useEffect(() => {
    sequencer.stop();
    let cancelled = false;
    void (async () => {
      try {
        const pattern = await ensureSequencePattern(project.id);
        const events = await getSequenceEvents(project.id);
        if (cancelled) return;
        sequencer.configure({
          projectId: project.id,
          patternId: pattern.id,
          bpm: projectRef.current.bpm,
          stepCount: pattern.stepCount,
          pads: padsRef.current,
          events
        });
      } catch (error) {
        if (!cancelled) setError(toAppError(error, "error.sequence.load"));
      }
    })();
    return () => {
      cancelled = true;
    };
    // `t` is deliberately absent: a language change re-ran this effect,
    // stopped the transport, and cleared an unrelated error.
  }, [project.id, setError]);

  useEffect(() => {
    sequencer.setPads(pads);
  }, [pads]);

  useEffect(() => {
    sequencer.setBpm(project.bpm);
    // Another tab or an import can change the tempo under this field.
    setDraftBpm(String(project.bpm));
    setBpmError(false);
  }, [project.bpm]);

  function commitBpm() {
    const bpm = parseRequiredNumberInput(draftBpm);
    if (bpm === undefined || bpm < 20 || bpm > 300) {
      // An empty or out-of-range draft cannot be saved. Restore the stored
      // value so the field never looks erased, and say why nothing changed.
      setBpmError(true);
      setDraftBpm(String(project.bpm));
      // The live tempo followed the digits while they were in range; put it
      // back now that the field falls back to the stored value.
      sequencer.setBpm(project.bpm);
      return;
    }
    setBpmError(false);
    if (bpm !== project.bpm) onBpmChange?.(bpm);
  }

  /** See AppBarTransport: the pattern follows the digits, the project follows
      the blur, so the field can never show a tempo the transport is not using. */
  function applyLiveBpm(value: string) {
    const next = parseRequiredNumberInput(value);
    if (next === undefined || next < 20 || next > 300) return;
    sequencer.setBpm(next);
  }

  useEffect(() => {
    const handler = (error: unknown) => setError(toAppError(error, "error.sequence.start"));
    sequencer.onError = handler;
    return () => {
      if (sequencer.onError === handler) sequencer.onError = undefined;
    };
  }, [setError]);

  useEffect(
    () => () => {
      sequencer.unload();
    },
    []
  );

  const moveCellFocus = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const cell = (event.target as HTMLElement).closest<HTMLElement>("[data-step]");
    if (!cell) return;
    const row = Number(cell.dataset.row);
    const step = Number(cell.dataset.step);
    let nextRow = row;
    let nextStep = step;
    switch (event.key) {
      case "ArrowRight":
        nextStep = Math.min(snapshot.stepCount - 1, step + 1);
        break;
      case "ArrowLeft":
        nextStep = Math.max(0, step - 1);
        break;
      case "ArrowDown":
        nextRow = Math.min(rows.length - 1, row + 1);
        break;
      case "ArrowUp":
        nextRow = Math.max(0, row - 1);
        break;
      case "Home":
        nextStep = 0;
        break;
      case "End":
        nextStep = snapshot.stepCount - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setActiveCell({ row: nextRow, step: nextStep });
    const target = gridRef.current?.querySelector<HTMLButtonElement>(`[data-row="${nextRow}"][data-step="${nextStep}"]`);
    target?.focus();
    // The grid scrolls inside its own strip on a narrow window, and focusing a
    // cell does not scroll that strip: at 390 px steps 4, 8, 12 and 15 were
    // focused with 9-17 px of their ring outside the visible edge.
    target?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [snapshot.stepCount, rows.length]);

  return (
    <>
      <m3e-card variant="outlined" className="panel sequence-panel">
        {/* In the stage layout the same three verbs sit in the app bar, one
            sticky tap away from wherever the grid is scrolled to. Repeating them
            here made the card taller without adding a reachable action. */}
        <PanelHeader title={t("sequencer.title")}>
          {showTransport ? (
            <>
              <m3e-button variant="filled" disabled={!ready || !audioReady} onClick={togglePlayback}>
                <m3e-icon slot="icon" name={snapshot.playing ? "stop" : "play_arrow"}></m3e-icon>
                {snapshot.playing ? t("sequencer.stop") : t("sequencer.play")}
              </m3e-button>
              <m3e-button variant="tonal" toggle selected={snapshot.recording} className={snapshot.recording ? "recording" : undefined} disabled={!ready || !audioReady} onClick={toggleRecording}>
                <m3e-icon slot="icon" name="fiber_manual_record"></m3e-icon>
                {snapshot.recording
                  ? armedIdle
                    ? t("sequencer.recordArmed")
                    : t("sequencer.recording")
                  : t("sequencer.record")}
              </m3e-button>
              <m3e-button variant="text" disabled={!ready || snapshot.events.length === 0} onClick={() => setConfirmClear(true)}>
                <m3e-icon slot="icon" name="delete"></m3e-icon>
                {t("sequencer.clear")}
              </m3e-button>
            </>
          ) : (
            // The stage layout moved Play and Record to the app bar and dropped
            // the whole group, which took Clear with it: the confirm dialog
            // stayed in the code and no control opened it, so a recorded
            // pattern could not be erased at all.
            <m3e-button variant="text" disabled={!ready || snapshot.events.length === 0} onClick={() => setConfirmClear(true)}>
              <m3e-icon slot="icon" name="delete"></m3e-icon>
              {t("sequencer.clear")}
            </m3e-button>
          )}
        </PanelHeader>
        <div slot="content" className="panel-stack">
          {/* The app bar has no room for the tempo field on a phone, so the
              card carries it here, on its own row: inside the header the tall
              field pushed the card title out of line with the others. */}
          {compact && onBpmChange ? (
            <div className="sequence-tempo">
              <TextField
                label={t("project.bpm")}
                type="number"
                min={20}
                max={300}
                value={draftBpm}
                error={bpmError}
                errorText={t("project.bpmError")}
                onChange={(value) => {
                  setDraftBpm(value);
                  applyLiveBpm(value);
                }}
                onBlur={commitBpm}
                onKeyDown={(event) => {
                  // Enter commits without leaving the field; blurring it dropped
                  // the focus ring onto BODY. See AppBarTransport.
                  if (event.key === "Enter") {
                    commitBpm();
                    return;
                  }
                  if (event.key.length === 1 && !/[0-9]/.test(event.key) && !event.ctrlKey && !event.metaKey) {
                    event.preventDefault();
                  }
                }}
              />
            </div>
          ) : null}
          {/* One status line, directly above the grid it describes. The same
              sentence used to be printed again in the app bar. */}
          <p className="supporting-text" role="status">
            {ready
              ? [
                  // The mode word names recording. Before this, the status line
                  // said "playing" while the only sign of an armed transport was
                  // a 14 px dot in the app bar, and the pad surface did not
                  // change at all: a person could overwrite a pattern with their
                  // own playing without noticing.
                  snapshot.recording
                    ? armedIdle
                      ? t("sequencer.armedIdle")
                      : t("sequencer.recording")
                    : snapshot.playing
                      ? t("sequencer.playing")
                      : t("sequencer.stopped"),
                  snapshot.recording && !armedIdle ? t("sequencer.armed") : "",
                  t("sequencer.toolbarCounts", { steps: snapshot.stepCount, bank: selectedBank, hits: bankHits, others: otherHits }),
                  dormantHits > 0 ? t("sequencer.dormantHits", { hits: dormantHits }) : ""
                ]
                  .filter(Boolean)
                  .join(" · ")
              : t("sequencer.loading")}
          </p>
          {/* The reason Play is disabled has to sit with the disabled buttons;
              the audio card is a full screen away when the sequencer is in view. */}
          {audioReady ? null : <p className="supporting-text sequence-audio-hint">{t("sequencer.hintNoAudio")}</p>}
          <span className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
            {announcement}
          </span>
          <div className="sequence-scroll" ref={scrollRef}>
            <div
              ref={gridRef}
              className="sequence-grid"
              role="grid"
              aria-label={t("sequencer.grid")}
              aria-busy={ready ? undefined : "true"}
              aria-rowcount={rows.length + 1}
              aria-colcount={snapshot.stepCount + 1}
              style={{ "--sequence-step-count": snapshot.stepCount } as CSSProperties}
              onKeyDown={moveCellFocus}
            >
              <div className="sequence-row" role="row" aria-rowindex={1}>
                <span className="sequence-corner" role="columnheader">
                  <span className="visually-hidden">{t("sequencer.padColumn")}</span>
                </span>
                {steps.map((step) => (
                  <span
                    key={step}
                    role="columnheader"
                    aria-label={
                      otherBankSteps.has(step)
                        ? `${t("sequencer.stepColumn", { step: step + 1 })} ${t("sequencer.stepOtherBank")}`
                        : t("sequencer.stepColumn", { step: step + 1 })
                    }
                    className={`sequence-step-number${step % 4 === 0 ? " beat" : ""}${step === 0 ? " bar-start" : ""}${step === snapshot.stepCount - 1 ? " bar-end" : ""}${snapshot.position === step ? " current" : ""}${otherBankSteps.has(step) ? " other-bank" : ""}`}
                  >
                    {step + 1}
                  </span>
                ))}
              </div>
              {rows.map((pad, row) => {
                const sampleName = sampleById.get(pad.sampleId ?? "")?.name;
                return (
                  <div key={pad.id} className={`sequence-row${pad.padIndex === selectedPadIndex ? " selected" : ""}`} role="row" aria-rowindex={row + 2}>
                    <span className="sequence-pad-label" role="rowheader" title={sampleName ?? t("sequencer.noSample")}>
                      <span className="sequence-pad-label-text">
                        {pad.padIndex + 1} {sampleName ?? t("sequencer.empty")}
                      </span>
                    </span>
                    {steps.map((step) => {
                      const event = findSequenceEvent(snapshot.events, pad.id, step);
                      const level = event ? getStepLevelPercent(event.velocity) : 0;
                      const strength = event ? getStepVelocityPercent(event.velocity) : 0;
                      const dormant = Boolean(event) && !sampleName;
                      return (
                        <StepCell
                          key={step}
                          pad={pad}
                          row={row}
                          step={step}
                          set={Boolean(event)}
                          level={level}
                          dormant={dormant}
                          current={snapshot.position === step}
                          beat={step % 4 === 0}
                          barStart={step === 0}
                          barEnd={step === snapshot.stepCount - 1}
                          focusable={activeCell.row === row && activeCell.step === step}
                          disabled={!ready}
                          label={
                            event
                              ? t(dormant ? "sequencer.cellAriaDormant" : "sequencer.cellAriaOn", {
                                  pad: pad.padIndex + 1,
                                  step: step + 1,
                                  level: strength
                                })
                              : t("sequencer.cellAria", { pad: pad.padIndex + 1, step: step + 1 })
                          }
                          title={
                            event
                              ? t(dormant ? "sequencer.cellTitleDormant" : "sequencer.cellTitleOn", {
                                  pad: pad.padIndex + 1,
                                  step: step + 1,
                                  level: strength
                                })
                              : undefined
                          }
                          onFocus={focusCell}
                          onToggle={toggleStepWithHint}
                          onPaintStart={startPaint}
                          onPaintMove={movePaint}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </m3e-card>
      {confirmClear ? (
        <ConfirmDialog
          open
          title={t("sequencer.clearTitle")}
          message={t("sequencer.clearMessage", { hits: snapshot.events.length, others: otherHits })}
          confirmLabel={t("sequencer.clear")}
          onCancel={() => setConfirmClear(false)}
          onConfirm={async () => {
            setConfirmClear(false);
            await sequencer.clear();
            if (sequencer.getSnapshot().events.length === 0) {
              showNotice({ key: "snackbar.sequenceCleared", action: { kind: "undoSequenceClear" } });
              const grid = gridRef.current;
              const cell = grid?.querySelector<HTMLButtonElement>('[data-step][tabindex="0"]') ?? grid?.querySelector<HTMLButtonElement>("[data-step]");
              cell?.focus();
            }
          }}
        />
      ) : null}
    </>
  );
}

type StepCellProps = {
  pad: Pad;
  row: number;
  step: number;
  set: boolean;
  /** Fill percentage from the recorded velocity; 0 when the step is off. */
  level: number;
  /** A hit on a pad with no sample: drawn, counted, and silent. */
  dormant: boolean;
  current: boolean;
  beat: boolean;
  /** Step 1 opens the bar; step 16 closes it. */
  barStart: boolean;
  barEnd: boolean;
  focusable: boolean;
  disabled: boolean;
  label: string;
  /** The same reading as the accessible name, for a pointer that cannot hear it. */
  title?: string;
  onFocus: (row: number, step: number) => void;
  onToggle: (pad: Pad, step: number, set: boolean, modifiers: ActivationModifiers) => void;
  onPaintStart: (pad: Pad, step: number, set: boolean, event: PaintStart) => void;
  onPaintMove: (pad: Pad, step: number) => void;
};

/** What the press carried: Shift and Alt choose a strength instead of a toggle. */
type ActivationModifiers = { shiftKey: boolean; altKey: boolean };
type PaintStart = ActivationModifiers & { pointerType: string; button: number };

/**
 * One step. Extracted and memoised because the transport advances eight times a
 * second: re-rendering the 256 inline cells rewrote 66 DOM nodes per tick, and
 * only the two columns whose highlight moved actually change.
 */
const StepCell = memo(function StepCell({ pad, row, step, set, level, dormant, current, beat, barStart, barEnd, focusable, disabled, label, title, onFocus, onToggle, onPaintStart, onPaintMove }: StepCellProps) {
  // A step must answer while a thumb rests on a pad: two-hand programming is
  // the point of a step sequencer, and a click-only cell is dead during any
  // multi-touch gesture.
  const activation = useTouchActivation((event) => onToggle(pad, step, set, event));
  return (
    <button
      type="button"
      role="gridcell"
      aria-selected={set}
      aria-current={current ? "true" : undefined}
      className={`sequence-cell${dormant ? " dormant" : ""}${beat ? " beat" : ""}${barStart ? " bar-start" : ""}${barEnd ? " bar-end" : ""}${set ? " filled" : ""}${current ? " current" : ""}`}
      aria-label={label}
      title={title}
      data-row={row}
      data-step={step}
      style={{ "--step-level": `${level}%` } as CSSProperties}
      tabIndex={focusable ? 0 : -1}
      disabled={disabled}
      onFocus={() => onFocus(row, step)}
      onPointerDown={(event) => onPaintStart(pad, step, set, event)}
      onPointerEnter={(event) => {
        if (event.buttons === 1) onPaintMove(pad, step);
      }}
      {...activation}
    />
  );
});
