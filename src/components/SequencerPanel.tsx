import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { KeyboardEvent } from "react";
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
        if (!cancelled) setError(error instanceof Error ? error.message : t("error.sequence.load"));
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
    const handler = (message: string) => setError(message);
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
      setError(error instanceof Error ? error.message : t("error.sequence.start"));
    }
  }, [setError, t]);

  const ready = snapshot.projectId === project.id;

  return (
    <>
      <m3e-card variant="outlined" className="panel">
        <PanelHeader title={t("sequencer.title")}>
          <m3e-button variant="filled" disabled={!ready || !audioReady} onClick={togglePlayback}>
            <m3e-icon slot="icon" name={snapshot.playing ? "stop" : "play_arrow"}></m3e-icon>
            {snapshot.playing ? t("sequencer.stop") : t("sequencer.play")}
          </m3e-button>
          <m3e-button variant="tonal" toggle selected={snapshot.recording} disabled={!ready || !audioReady} onClick={() => sequencer.setRecording(!snapshot.recording)}>
            <m3e-icon slot="icon" name="fiber_manual_record"></m3e-icon>
            {t("sequencer.record")}
          </m3e-button>
          <m3e-button variant="text" disabled={!ready || snapshot.events.length === 0} onClick={() => setConfirmClear(true)}>
            <m3e-icon slot="icon" name="delete"></m3e-icon>
            {t("sequencer.clear")}
          </m3e-button>
        </PanelHeader>
        <div slot="content" className="panel-stack">
          <p className="supporting-text" aria-live="polite">
            {t("sequencer.summary", { bpm: snapshot.bpm, steps: snapshot.stepCount, bank: selectedBank, hits: snapshot.events.length })}
            {snapshot.recording ? ` · ${t("sequencer.armed")}` : ""}
          </p>
          <div className="sequence-scroll">
            <div
              ref={gridRef}
              className="sequence-grid"
              role="group"
              aria-label={t("sequencer.grid")}
              style={{ gridTemplateColumns: `minmax(96px, 1.2fr) repeat(${snapshot.stepCount}, minmax(48px, 1fr))` }}
              onKeyDown={moveCellFocus}
            >
              <span className="sequence-corner" aria-hidden="true" />
              {steps.map((step) => (
                <span
                  key={step}
                  className={`sequence-step-number${step % 4 === 0 ? " beat" : ""}${snapshot.position === step ? " current" : ""}`}
                >
                  {step + 1}
                </span>
              ))}
              {visiblePads.map((pad, row) => {
                const sampleName = sampleById.get(pad.sampleId ?? "")?.name;
                return (
                  <Fragment key={pad.id}>
                    <span className="sequence-pad-label" title={sampleName ?? t("sequencer.noSample")}>
                      {pad.padIndex + 1} {sampleName ?? t("sequencer.empty")}
                    </span>
                    {steps.map((step) => {
                      const event = findSequenceEvent(snapshot.events, pad.id, step);
                      return (
                        <button
                          key={step}
                          type="button"
                          className={`sequence-cell${event ? " filled" : ""}${snapshot.position === step ? " current" : ""}`}
                          aria-label={t("sequencer.cellAria", { pad: pad.padIndex + 1, step: step + 1 })}
                          aria-pressed={Boolean(event)}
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
                  </Fragment>
                );
              })}
            </div>
          </div>
          <p className="supporting-text sequence-hint">
            {audioReady
              ? t("sequencer.hintReady")
              : t("sequencer.hintNoAudio")}
          </p>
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
