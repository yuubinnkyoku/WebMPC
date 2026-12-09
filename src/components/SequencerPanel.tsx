import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { ConfirmDialog } from "../m3e/controls";
import { sequencer } from "../services/sequencer";
import { ensureSequencePattern, getSequenceEvents } from "../services/storage";
import { useAppStore } from "../store/useAppStore";
import type { Pad, Project, Sample } from "../types/models";
import { findSequenceEvent } from "../utils/sequencer";
import { getVisiblePads } from "../utils/visiblePads";
import { PanelHeader } from "./PanelHeader";

type Props = {
  project: Project;
  pads: Pad[];
  samples: Sample[];
};

export function SequencerPanel({ project, pads, samples }: Props) {
  const t = useT();
  const selectedBank = useAppStore((state) => state.selectedBank);
  const audioReady = useAppStore((state) => state.audio.ready);
  const setError = useAppStore((state) => state.setError);
  const showNotice = useAppStore((state) => state.showNotice);
  const snapshot = useSyncExternalStore(sequencer.subscribe, sequencer.getSnapshot);
  const gridRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeCell, setActiveCell] = useState({ row: 0, step: 0 });
  const [confirmClear, setConfirmClear] = useState(false);
  const padsRef = useRef(pads);
  const projectRef = useRef(project);
  padsRef.current = pads;
  projectRef.current = project;

  const visiblePads = useMemo(() => getVisiblePads(pads, selectedBank), [pads, selectedBank]);
  const steps = useMemo(() => Array.from({ length: snapshot.stepCount }, (_, index) => index), [snapshot.stepCount]);
  const sampleById = useMemo(() => new Map(samples.map((sample) => [sample.id, sample])), [samples]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    // The right-edge fade is a cue for hidden steps, so it may only appear when
    // the grid really overflows, and must clear once the end is reached.
    const sync = () => {
      const overflow = element.scrollWidth > element.clientWidth + 1;
      const atEnd = element.scrollLeft + element.clientWidth >= element.scrollWidth - 1;
      element.dataset.overflow = overflow ? "true" : "false";
      element.dataset.atEnd = atEnd ? "true" : "false";
    };
    sync();
    element.addEventListener("scroll", sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(element);
    return () => {
      element.removeEventListener("scroll", sync);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    setActiveCell((current) => {
      const row = Math.min(current.row, Math.max(0, visiblePads.length - 1));
      const step = Math.min(current.step, Math.max(0, snapshot.stepCount - 1));
      return row === current.row && step === current.step ? current : { row, step };
    });
  }, [snapshot.stepCount, visiblePads.length]);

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
  }, [project.id, setError, t]);

  useEffect(() => {
    sequencer.setPads(pads);
  }, [pads]);

  useEffect(() => {
    sequencer.setBpm(project.bpm);
  }, [project.bpm]);

  useEffect(() => {
    const handler = (error: unknown) => setError(toAppError(error, "error.sequence.start"));
    sequencer.onError = handler;
    return () => {
      if (sequencer.onError === handler) sequencer.onError = undefined;
    };
  }, [setError, t]);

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
        nextRow = Math.min(visiblePads.length - 1, row + 1);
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
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-row="${nextRow}"][data-step="${nextStep}"]`)?.focus();
  }, [snapshot.stepCount, visiblePads.length]);

  const togglePlayback = useCallback(() => {
    try {
      sequencer.togglePlayback();
    } catch (error) {
      setError(toAppError(error, "error.sequence.start"));
    }
  }, [setError]);

  const ready = snapshot.projectId === project.id;
  // Arming is independent of the transport, but nothing is captured until it
  // plays. Saying "Recording" while stopped promised a take that could not exist.
  const armedIdle = snapshot.recording && !snapshot.playing;

  return (
    <>
      <m3e-card variant="outlined" className="panel sequence-panel">
        <PanelHeader title={t("sequencer.title")}>
          <m3e-button variant="filled" disabled={!ready || !audioReady} onClick={togglePlayback}>
            <m3e-icon slot="icon" name={snapshot.playing ? "stop" : "play_arrow"}></m3e-icon>
            {snapshot.playing ? t("sequencer.stop") : t("sequencer.play")}
          </m3e-button>
          <m3e-button variant="tonal" toggle selected={snapshot.recording} className={snapshot.recording ? "recording" : undefined} disabled={!ready || !audioReady} onClick={() => sequencer.setRecording(!snapshot.recording)}>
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
        </PanelHeader>
        <div slot="content" className="panel-stack">
          {/* The reason Play is disabled has to sit with the disabled buttons;
              the audio card is a full screen away when the sequencer is in view. */}
          {audioReady ? null : <p className="supporting-text">{t("sequencer.hintNoAudio")}</p>}
          <p className="supporting-text" aria-live="polite">
            {t("sequencer.summary", { bpm: snapshot.bpm, steps: snapshot.stepCount, bank: selectedBank, hits: snapshot.events.length })}
            {snapshot.recording ? ` · ${armedIdle ? t("sequencer.armedIdle") : t("sequencer.armed")}` : ""}
          </p>
          <div className="sequence-scroll" ref={scrollRef}>
            <div
              ref={gridRef}
              className="sequence-grid"
              role="grid"
              aria-label={t("sequencer.grid")}
              aria-rowcount={visiblePads.length + 1}
              aria-colcount={snapshot.stepCount + 1}
              style={{ "--sequence-step-count": snapshot.stepCount } as CSSProperties}
              onKeyDown={moveCellFocus}
            >
              <div className="sequence-row" role="row" aria-rowindex={1}>
                <span className="sequence-corner" role="columnheader" aria-label={t("sequencer.padColumn")} />
                {steps.map((step) => (
                  <span
                    key={step}
                    role="columnheader"
                    aria-label={t("sequencer.stepColumn", { step: step + 1 })}
                    className={`sequence-step-number${step % 4 === 0 ? " beat" : ""}${snapshot.position === step ? " current" : ""}`}
                  >
                    {step + 1}
                  </span>
                ))}
              </div>
              {visiblePads.map((pad, row) => {
                const sampleName = sampleById.get(pad.sampleId ?? "")?.name;
                return (
                  <div key={pad.id} className="sequence-row" role="row" aria-rowindex={row + 2}>
                    <span className="sequence-pad-label" role="rowheader" title={sampleName ?? t("sequencer.noSample")}>
                      <span className="sequence-pad-label-text">
                        {pad.padIndex + 1} {sampleName ?? t("sequencer.empty")}
                      </span>
                    </span>
                    {steps.map((step) => {
                      const event = findSequenceEvent(snapshot.events, pad.id, step);
                      return (
                        <button
                          key={step}
                          type="button"
                          role="gridcell"
                          aria-selected={Boolean(event)}
                          aria-current={snapshot.position === step ? "true" : undefined}
                          className={`sequence-cell${step % 4 === 0 ? " beat" : ""}${event ? " filled" : ""}${snapshot.position === step ? " current" : ""}`}
                          aria-label={
                            event
                              ? t("sequencer.cellAriaOn", { pad: pad.padIndex + 1, step: step + 1 })
                              : t("sequencer.cellAria", { pad: pad.padIndex + 1, step: step + 1 })
                          }
                          title={t("sequencer.cellTitle", { pad: pad.padIndex + 1, step: step + 1 })}
                          data-row={row}
                          data-step={step}
                          tabIndex={activeCell.row === row && activeCell.step === step ? 0 : -1}
                          disabled={!ready}
                          onFocus={() => setActiveCell({ row, step })}
                          onClick={() => void sequencer.toggleStep(pad, step)}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
          {audioReady ? <p className="supporting-text sequence-hint">{t("sequencer.hintReady")}</p> : null}
        </div>
      </m3e-card>
      {confirmClear ? (
        <ConfirmDialog
          open
          title={t("sequencer.clearTitle")}
          message={t("sequencer.clearMessage")}
          confirmLabel={t("sequencer.clear")}
          onCancel={() => setConfirmClear(false)}
          onConfirm={async () => {
            setConfirmClear(false);
            await sequencer.clear();
            if (sequencer.getSnapshot().events.length === 0) {
              showNotice({ key: "snackbar.sequenceCleared" });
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
