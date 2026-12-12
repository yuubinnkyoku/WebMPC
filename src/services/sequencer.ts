import { LocalizedError } from "../i18n/translate";
import type { Pad, SequenceEvent } from "../types/models";
import {
  findSequenceEvent,
  getPlayheadStep,
  getSequenceGateSeconds,
  getStepDurationSeconds,
  groupSequenceEventsByStep,
  isSequencePadPlayable,
  shiftStepVelocity,
  normalizeLengthSteps,
  normalizeSequenceVelocity,
  normalizeStepCount,
  planSequenceSteps,
  quantizeSequenceStep,
  removeSequenceEvent,
  upsertSequenceEvent,
  SEQUENCER_LOOKAHEAD_SECONDS,
  SEQUENCER_MAX_STEPS_PER_TICK,
  SEQUENCER_START_DELAY_SECONDS,
  SEQUENCER_STEP_COUNT,
  SEQUENCER_TICK_MS
} from "../utils/sequencer";
import { audioEngine } from "./audio";
import { clearSequenceEvents, deleteSequenceEvent, getSequenceEvents, saveSequenceEvent } from "./storage";

export type SequencerSnapshot = {
  projectId?: string;
  patternId?: string;
  playing: boolean;
  recording: boolean;
  position: number;
  bpm: number;
  stepCount: number;
  events: SequenceEvent[];
};

type ConfigureInput = {
  projectId: string;
  patternId: string;
  bpm: number;
  stepCount?: number;
  pads: Pad[];
  events: SequenceEvent[];
};

export class SequencerService {
  private snapshot: SequencerSnapshot = {
    playing: false,
    recording: false,
    position: -1,
    bpm: 120,
    stepCount: SEQUENCER_STEP_COUNT,
    events: []
  };
  private listeners = new Set<(snapshot: SequencerSnapshot) => void>();
  private padsById = new Map<string, Pad>();
  private eventsByStep = new Map<number, SequenceEvent[]>();
  /** What the last clear removed, for the snackbar's one-step undo. */
  private clearedEvents: SequenceEvent[] | null = null;
  /** The cells the last step edit replaced, so one undo puts them back. */
  private lastStepEdit: { cells: { padId: string; step: number; velocity?: number; lengthSteps?: number }[] } | null = null;
  /** Cells touched by the edit in flight, and whether a drag is collecting them. */
  private pendingEdit: { padId: string; step: number; velocity?: number; lengthSteps?: number }[] | null = null;
  private painting = false;
  private startTime = 0;
  private nextStep = 0;
  private timer?: number;
  private positionFrame?: number;
  private activeGates = new Map<string, { pad: Pad; until: number }>();

  onError?: (error: unknown) => void;

  subscribe = (listener: (snapshot: SequencerSnapshot) => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): SequencerSnapshot => this.snapshot;

  configure(input: ConfigureInput): void {
    const projectChanged = this.snapshot.projectId !== input.projectId;
    const bpm = normalizeBpm(input.bpm);
    if (this.snapshot.playing && (projectChanged || bpm !== this.snapshot.bpm)) {
      this.stop();
    }
    const stepCount = normalizeStepCount(input.stepCount ?? SEQUENCER_STEP_COUNT);
    this.padsById = new Map(input.pads.map((pad) => [pad.id, pad]));
    this.eventsByStep = groupSequenceEventsByStep(input.events, stepCount);
    this.update({
      projectId: input.projectId,
      patternId: input.patternId,
      bpm,
      stepCount,
      events: input.events,
      playing: projectChanged ? false : this.snapshot.playing,
      recording: projectChanged ? false : this.snapshot.recording,
      position: projectChanged ? -1 : this.snapshot.position
    });
  }

  setPads(pads: Pad[]): void {
    this.padsById = new Map(pads.map((pad) => [pad.id, pad]));
  }

  /** Re-reads the pattern after a cascade (sample deletion) without stopping. */
  async reloadEvents(): Promise<void> {
    const { projectId } = this.snapshot;
    if (!projectId) return;
    const events = await getSequenceEvents(projectId);
    if (this.snapshot.projectId !== projectId) return;
    this.applyEvents(events);
  }

  setBpm(bpm: number): void {
    const nextBpm = normalizeBpm(bpm);
    if (nextBpm === this.snapshot.bpm) return;
    if (!this.snapshot.playing) {
      this.update({ bpm: nextBpm });
      return;
    }
    // Audio that is already queued cannot be retimed. At 120 -> 240 BPM the next
    // step was scheduled 65 ms out at the old spacing and landed early, out of
    // order, or after the screen had already moved past it. Drop the queue, keep
    // the step that is sounding, and re-anchor the grid to it so the new spacing
    // begins at the next step.
    audioEngine.cancelScheduled(false);
    const stepDuration = getStepDurationSeconds(nextBpm);
    const currentStep = Math.max(0, this.snapshot.position);
    this.startTime = audioEngine.now() - currentStep * stepDuration;
    this.nextStep = currentStep + 1;
    this.update({ bpm: nextBpm });
  }

  unload(): void {
    this.stop();
    this.padsById.clear();
    this.eventsByStep.clear();
    this.update({
      projectId: undefined,
      patternId: undefined,
      events: [],
      position: -1,
      recording: false
    });
  }

  start(): void {
    if (this.snapshot.playing) return;
    if (!this.snapshot.projectId) {
      throw new LocalizedError("error.sequence.noProject");
    }
    if (!audioEngine.state.ready) {
      throw new LocalizedError("error.sequence.audio");
    }
    this.startTime = audioEngine.now() + SEQUENCER_START_DELAY_SECONDS;
    this.nextStep = 0;
    this.eventsByStep = groupSequenceEventsByStep(this.snapshot.events, this.snapshot.stepCount);
    // The preroll is 60 ms; lighting step 1 before it starts made the playhead
    // run a sixteenth ahead of the sound on every start.
    this.update({ playing: true, position: -1 });
    this.timer = window.setInterval(() => this.tick(), SEQUENCER_TICK_MS);
    this.scheduleFrame();
    this.tick();
  }

  stop(): void {
    if (this.timer !== undefined) {
      window.clearInterval(this.timer);
      this.timer = undefined;
    }
    if (this.positionFrame !== undefined) {
      if (typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(this.positionFrame);
      this.positionFrame = undefined;
    }
    // The queue, not just the gates: pressing stop used to leave up to a
    // lookahead window of already-scheduled hits sounding while the screen said
    // stopped.
    audioEngine.cancelScheduled();
    this.releaseActiveGates();
    if (!this.snapshot.playing && this.snapshot.position === -1) return;
    this.update({ playing: false, position: -1 });
  }

  togglePlayback(): void {
    if (this.snapshot.playing) {
      this.stop();
    } else {
      this.start();
    }
  }

  setRecording(recording: boolean): void {
    this.update({ recording });
  }

  /** Quantizes a live pad hit to the nearest step and stores it while recording. */
  noteLiveHit(pad: Pad, velocity = 1): void {
    if (!this.snapshot.playing || !this.snapshot.recording) return;
    const stepDuration = getStepDurationSeconds(this.snapshot.bpm);
    const elapsed = audioEngine.now() - this.startTime;
    const step = quantizeSequenceStep(elapsed, stepDuration, this.snapshot.stepCount);
    void this.recordEvent(pad, step, velocity);
  }

  /** Returns whether the press took a hit away, so the caller can offer it back. */
  async toggleStep(pad: Pad, step: number): Promise<{ removed: boolean }> {
    const existing = findSequenceEvent(this.snapshot.events, pad.id, step);
    await this.writeStep(pad, step, existing ? null : 1);
    this.commitEdit();
    return { removed: Boolean(existing) };
  }

  /**
   * Sets one cell to a strength, or clears it with `null`. Used by the drag
   * that paints a run and by the strength keys; it writes nothing when the cell
   * already holds that state, so dragging across a filled run costs no writes.
   */
  async setStep(pad: Pad, step: number, velocity: number | null): Promise<void> {
    const existing = findSequenceEvent(this.snapshot.events, pad.id, step);
    if (velocity === null && !existing) return;
    if (velocity !== null && existing && Math.abs(existing.velocity - velocity) < 0.001) return;
    await this.writeStep(pad, step, velocity);
    if (!this.painting) this.commitEdit();
  }

  /**
   * Shift makes a step stronger and Alt makes it weaker, both stopping at the
   * end of the range instead of wrapping. The old single-direction cycle turned
   * a full hit into the softest one, so "make this louder" could destroy an
   * accent. An empty cell takes the end the key is heading for.
   */
  async nudgeStepVelocity(pad: Pad, step: number, direction: 1 | -1): Promise<void> {
    const existing = findSequenceEvent(this.snapshot.events, pad.id, step);
    await this.writeStep(pad, step, shiftStepVelocity(existing?.velocity, direction));
    this.commitEdit();
  }

  /** Starts collecting a drag so the whole run comes back with one undo. */
  beginPaint(): void {
    this.painting = true;
    this.pendingEdit = [];
  }

  /** Ends the drag; a run that touched nothing leaves the previous undo alone. */
  endPaint(): void {
    this.painting = false;
    this.commitEdit();
  }

  /** Puts back the cells the last edit touched, in one step. */
  async undoEdit(): Promise<boolean> {
    const edit = this.lastStepEdit;
    this.lastStepEdit = null;
    if (!edit?.cells.length) {
      // Clearing a pattern is the largest edit the grid can make, and it already
      // held its rows for an undo — but that undo lived only in the snackbar, so
      // Ctrl+Z, the one key that takes something back, did nothing after the one
      // action that loses the most. Whichever came last wins.
      if (this.clearedEvents?.length) {
        await this.undoClear();
        return true;
      }
      return false;
    }
    const { projectId, patternId } = this.snapshot;
    if (!projectId || !patternId) return false;
    try {
      for (const cell of edit.cells) {
        const current = findSequenceEvent(this.snapshot.events, cell.padId, cell.step);
        if (cell.velocity === undefined) {
          if (current) {
            await deleteSequenceEvent(current.id);
            this.applyEvents(removeSequenceEvent(this.snapshot.events, cell.padId, cell.step));
          }
          continue;
        }
        const saved = await saveSequenceEvent({
          projectId,
          patternId,
          padId: cell.padId,
          step: cell.step,
          velocity: cell.velocity,
          lengthSteps: cell.lengthSteps ?? 1
        });
        this.applyEvents(upsertSequenceEvent(this.snapshot.events, saved));
      }
      return true;
    } catch (error) {
      this.reportError(error, "Unable to undo the step change.");
      return false;
    }
  }

  get canUndo(): boolean {
    return (this.lastStepEdit?.cells.length ?? 0) > 0 || (this.clearedEvents?.length ?? 0) > 0;
  }

  /**
   * Writes one cell and records what was there. Every path that changes a step
   * goes through here, because the grid could take a hit away with one click and
   * had no way back while clearing the whole pattern did.
   */
  private async writeStep(pad: Pad, step: number, velocity: number | null): Promise<void> {
    const { projectId, patternId } = this.snapshot;
    if (!projectId || !patternId) return;
    const existing = findSequenceEvent(this.snapshot.events, pad.id, step);
    if (!this.pendingEdit) this.pendingEdit = [];
    if (!this.pendingEdit.some((cell) => cell.padId === pad.id && cell.step === step)) {
      this.pendingEdit.push({
        padId: pad.id,
        step,
        velocity: existing?.velocity,
        lengthSteps: existing?.lengthSteps
      });
    }
    try {
      if (velocity === null) {
        if (existing) {
          await deleteSequenceEvent(existing.id);
          this.applyEvents(removeSequenceEvent(this.snapshot.events, pad.id, step));
        }
        return;
      }
      const saved = await saveSequenceEvent({
        projectId,
        patternId,
        padId: pad.id,
        step,
        velocity,
        lengthSteps: existing?.lengthSteps ?? 1
      });
      this.applyEvents(upsertSequenceEvent(this.snapshot.events, saved));
    } catch (error) {
      this.reportError(error, "Unable to update the sequence step.");
    }
  }

  private commitEdit(): void {
    const cells = this.pendingEdit ?? [];
    this.pendingEdit = null;
    if (cells.length === 0) return;
    this.lastStepEdit = { cells };
  }

  async clear(): Promise<void> {
    const { projectId } = this.snapshot;
    if (!projectId) return;
    // Clearing is the one action that destroys a whole session's work, and it
    // was two taps with no way back. The rows are held here so the confirmation
    // can offer the only recovery the app has.
    const removed = [...this.snapshot.events];
    try {
      // A clear is newer than any step edit, so the older undo must not answer
      // the next Ctrl+Z.
      this.lastStepEdit = null;
      await clearSequenceEvents(projectId);
      this.clearedEvents = removed;
      this.applyEvents([]);
    } catch (error) {
      this.reportError(error, "Unable to clear the sequence.");
    }
  }

  /** Puts back the pattern the last clear removed. One level, like the snackbar. */
  async undoClear(): Promise<void> {
    const events = this.clearedEvents;
    this.clearedEvents = null;
    if (!events?.length) return;
    try {
      for (const event of events) {
        await saveSequenceEvent({
          projectId: event.projectId,
          patternId: event.patternId,
          padId: event.padId,
          step: event.step,
          velocity: event.velocity,
          lengthSteps: event.lengthSteps
        });
      }
      await this.reloadEvents();
    } catch (error) {
      this.reportError(error, "Unable to restore the cleared sequence.");
    }
  }

  private async recordEvent(pad: Pad, step: number, velocity: number): Promise<void> {
    const { projectId, patternId, stepCount } = this.snapshot;
    if (!projectId || !patternId) return;
    try {
      const saved = await saveSequenceEvent({
        projectId,
        patternId,
        padId: pad.id,
        step,
        velocity: normalizeSequenceVelocity(velocity),
        lengthSteps: normalizeLengthSteps(1, stepCount)
      });
      this.applyEvents(upsertSequenceEvent(this.snapshot.events, saved));
    } catch (error) {
      this.reportError(error, "Unable to record the pad hit.");
    }
  }

  private applyEvents(events: SequenceEvent[]): void {
    this.eventsByStep = groupSequenceEventsByStep(events, this.snapshot.stepCount);
    this.update({ events });
  }

  private tick(): void {
    if (!this.snapshot.playing) return;
    const stepDuration = getStepDurationSeconds(this.snapshot.bpm);
    const now = audioEngine.now();
    const { steps, nextStep } = planSequenceSteps({
      startTime: this.startTime,
      nextStep: this.nextStep,
      horizon: now + SEQUENCER_LOOKAHEAD_SECONDS,
      stepDuration,
      stepCount: this.snapshot.stepCount,
      maxSteps: SEQUENCER_MAX_STEPS_PER_TICK,
      now
    });
    this.nextStep = nextStep;
    for (const step of steps) {
      for (const event of this.eventsByStep.get(step.patternStep) ?? []) {
        const pad = this.padsById.get(event.padId);
        if (!pad || !isSequencePadPlayable(pad)) continue;
        const gateSeconds = pad.oneShot ? undefined : getSequenceGateSeconds(event, stepDuration);
        if (gateSeconds !== undefined) {
          this.activeGates.set(pad.id, { pad, until: step.time + gateSeconds });
        }
        void audioEngine.playPad(pad, event.velocity, { when: step.time, gateSeconds }).catch(() => undefined);
      }
    }
  }

  /** The playhead follows the audio clock, not one timer per step. */
  private frame = (): void => {
    if (!this.snapshot.playing) return;
    const elapsed = audioEngine.now() - this.startTime;
    // Nothing is lit during the preroll: `getPlayheadStep` folds a negative
    // elapsed time onto step 1, which drew the first highlight 60 ms early.
    const position = elapsed < 0 ? -1 : getPlayheadStep(elapsed, getStepDurationSeconds(this.snapshot.bpm), this.snapshot.stepCount);
    if (position !== this.snapshot.position) this.update({ position });
    this.scheduleFrame();
  };

  private scheduleFrame(): void {
    // jsdom has no rAF; the sequencer tests exercise the scheduler without it.
    if (typeof window.requestAnimationFrame !== "function") return;
    this.positionFrame = window.requestAnimationFrame(this.frame);
  }

  private releaseActiveGates(): void {
    const now = audioEngine.now();
    for (const { pad, until } of this.activeGates.values()) {
      if (until > now) {
        audioEngine.stopPad(pad);
      }
    }
    this.activeGates.clear();
  }

  private reportError(error: unknown, fallback: string): void {
    this.onError?.(error instanceof Error ? error : new Error(fallback));
  }

  private update(patch: Partial<SequencerSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }
}

function normalizeBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 120;
  return Math.max(20, Math.min(300, bpm));
}

export const sequencer = new SequencerService();
