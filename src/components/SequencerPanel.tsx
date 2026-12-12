import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { ConfirmDialog } from "../m3e/controls";
import { sequencer } from "../services/sequencer";
import { ensureSequencePattern, getSequenceEvents } from "../services/storage";
import { useAppStore } from "../store/useAppStore";
import type { Pad, Project, Sample } from "../types/models";
import { PAD_LAYOUT_ROW_COLUMNS } from "../utils/padLayout";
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
  const focusCell = useCallback((row: number, step: number) => setActiveCell({ row, step }), []);
  const [confirmClear, setConfirmClear] = useState(false);
  const [transportAnnouncement, setTransportAnnouncement] = useState("");
  const announcedTransport = useRef<string | null>(null);
  const padsRef = useRef(pads);
  const projectRef = useRef(project);
  padsRef.current = pads;
  projectRef.current = project;

  const visiblePads = useMemo(() => getVisiblePads(pads, selectedBank), [pads, selectedBank]);
  // The matrix rows follow the pad surface: the row holding pads 13-16 is drawn
  // on top and pad 1 sits on the bottom row.
  const rows = useMemo(() => {
    const rowCount = Math.max(1, Math.ceil(visiblePads.length / PAD_LAYOUT_ROW_COLUMNS));
    return Array.from({ length: rowCount }, (_, rowPosition) => {
      const firstPadIndex = (rowCount - 1 - rowPosition) * PAD_LAYOUT_ROW_COLUMNS;
      return visiblePads.filter(
        (pad) =>
          pad.padIndex >= firstPadIndex && pad.padIndex < firstPadIndex + PAD_LAYOUT_ROW_COLUMNS
      );
    });
  }, [visiblePads]);
  const steps = useMemo(() => Array.from({ length: snapshot.stepCount }, (_, index) => index), [snapshot.stepCount]);
  const sampleById = useMemo(() => new Map(samples.map((sample) => [sample.id, sample])), [samples]);
  // The grid shows one bank, so the count next to it has to be that bank's: a
  // project-wide total reads "25 hits" over a bank holding 24.
  const bankHits = useMemo(() => {
    const ids = new Set(visiblePads.map((pad) => pad.id));
    return snapshot.events.filter((event) => ids.has(event.padId)).length;
  }, [snapshot.events, visiblePads]);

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
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-row="${nextRow}"][data-step="${nextStep}"]`)?.focus();
  }, [snapshot.stepCount, rows.length]);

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

  // Announce the changed verb, not the whole summary: the summary is a long
  // context line that was re-read on every Play/Stop and could mask the Clear
  // confirmation that followed it.
  useEffect(() => {
    const next = !snapshot.playing
      ? t("sequencer.stopped")
      : snapshot.recording
        ? armedIdle
          ? t("sequencer.recordArmed")
          : t("sequencer.recording")
        : t("sequencer.playing");
    if (announcedTransport.current === null) {
      announcedTransport.current = next;
      return;
    }
    if (announcedTransport.current === next) return;
    announcedTransport.current = next;
    setTransportAnnouncement("");
    const timer = window.setTimeout(() => setTransportAnnouncement(next), 50);
    return () => window.clearTimeout(timer);
  }, [armedIdle, snapshot.playing, snapshot.recording, t]);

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
          {/* Until the pattern arrives the grid is empty, so the hit count would
              read "0 hits" and look like a lost take. Say it is loading. */}
          <p className="supporting-text">
            {ready ? (
              <>
                {t("sequencer.summary", { bpm: snapshot.bpm, steps: snapshot.stepCount, bank: selectedBank, hits: bankHits })}
                {` · ${snapshot.playing ? t("sequencer.playing") : t("sequencer.stopped")}`}
                {snapshot.recording ? ` · ${armedIdle ? t("sequencer.armedIdle") : t("sequencer.armed")}` : ""}
              </>
            ) : (
              t("sequencer.loading")
            )}
          </p>
          <span className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
            {transportAnnouncement}
          </span>
          {audioReady ? <p className="supporting-text sequence-hint">{t("sequencer.hintReady")}</p> : null}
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
                    aria-label={t("sequencer.stepColumn", { step: step + 1 })}
                    className={`sequence-step-number${step % 4 === 0 ? " beat" : ""}${snapshot.position === step ? " current" : ""}`}
                  >
                    {step + 1}
                  </span>
                ))}
              </div>
              {rows.map((rowPads, row) => {
                const pad = rowPads[0];
                if (!pad) return null;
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
                        <StepCell
                          key={step}
                          pad={pad}
                          row={row}
                          step={step}
                          set={Boolean(event)}
                          current={snapshot.position === step}
                          beat={step % 4 === 0}
                          focusable={activeCell.row === row && activeCell.step === step}
                          disabled={!ready}
                          label={
                            event
                              ? t("sequencer.cellAriaOn", { pad: pad.padIndex + 1, step: step + 1 })
                              : t("sequencer.cellAria", { pad: pad.padIndex + 1, step: step + 1 })
                          }
                          onFocus={focusCell}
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
          message={t("sequencer.clearMessage", { hits: snapshot.events.length })}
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

type StepCellProps = {
  pad: Pad;
  row: number;
  step: number;
  set: boolean;
  current: boolean;
  beat: boolean;
  focusable: boolean;
  disabled: boolean;
  label: string;
  onFocus: (row: number, step: number) => void;
};

/**
 * One step. Extracted and memoised because the transport advances eight times a
 * second: re-rendering the 256 inline cells rewrote 66 DOM nodes per tick, and
 * only the two columns whose highlight moved actually change.
 */
const StepCell = memo(function StepCell({ pad, row, step, set, current, beat, focusable, disabled, label, onFocus }: StepCellProps) {
  return (
    <button
      type="button"
      role="gridcell"
      aria-selected={set}
      aria-current={current ? "true" : undefined}
      className={`sequence-cell${beat ? " beat" : ""}${set ? " filled" : ""}${current ? " current" : ""}`}
      aria-label={label}
      data-row={row}
      data-step={step}
      tabIndex={focusable ? 0 : -1}
      disabled={disabled}
      onFocus={() => onFocus(row, step)}
      onClick={() => void sequencer.toggleStep(pad, step)}
    />
  );
});
