import { LocalizedError } from "../i18n/translate";
import type { Pad, SequenceEvent } from "../types/models";
import {
  findSequenceEvent,
  getPlayheadStep,
  getSequenceGateSeconds,
  getStepDurationSeconds,
  groupSequenceEventsByStep,
  isSequencePadPlayable,
  nextStepVelocity,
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
    // Re-anchor the cursor instead of stopping: a tempo change during playback
    // used to jump the playhead back to step 1 and drop the pattern's phase.
    const stepDuration = getStepDurationSeconds(nextBpm);
    // Re-anchor the last scheduled step (not the cursor) so the playhead keeps
    // showing the step that is sounding and the next one follows a beat later.
    const currentStep = Math.max(0, this.nextStep - 1);
    this.startTime = audioEngine.now() - currentStep * stepDuration;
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
    this.update({ playing: true, position: 0 });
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

  async toggleStep(pad: Pad, step: number): Promise<void> {
    const { projectId, patternId } = this.snapshot;
    if (!projectId || !patternId) return;
    const existing = findSequenceEvent(this.snapshot.events, pad.id, step);
    try {
      if (existing) {
        await deleteSequenceEvent(existing.id);
        this.applyEvents(removeSequenceEvent(this.snapshot.events, pad.id, step));
      } else {
        const saved = await saveSequenceEvent({
          projectId,
          patternId,
          padId: pad.id,
          step,
          velocity: 1,
          lengthSteps: 1
        });
        this.applyEvents(upsertSequenceEvent(this.snapshot.events, saved));
      }
    } catch (error) {
      this.reportError(error, "Unable to update the sequence step.");
    }
  }

  /**
   * Shift-click places a step at the next strength, or moves one that is already
   * set up a level. Placing a step by hand always wrote velocity 1, so a pattern
   * programmed on screen could not carry a single accent; the recorder kept what
   * the pad reported, and nothing could set it afterwards.
   */
  async cycleStepVelocity(pad: Pad, step: number): Promise<void> {
    const { projectId, patternId } = this.snapshot;
    if (!projectId || !patternId) return;
    const existing = findSequenceEvent(this.snapshot.events, pad.id, step);
    try {
      const saved = await saveSequenceEvent({
        projectId,
        patternId,
        padId: pad.id,
        step,
        velocity: nextStepVelocity(existing?.velocity),
        lengthSteps: existing?.lengthSteps ?? 1
      });
      this.applyEvents(upsertSequenceEvent(this.snapshot.events, saved));
    } catch (error) {
      this.reportError(error, "Unable to change the step strength.");
    }
  }

  async clear(): Promise<void> {
    const { projectId } = this.snapshot;
    if (!projectId) return;
    // Clearing is the one action that destroys a whole session's work, and it
    // was two taps with no way back. The rows are held here so the confirmation
    // can offer the only recovery the app has.
    const removed = [...this.snapshot.events];
    try {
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
    const position = getPlayheadStep(elapsed, getStepDurationSeconds(this.snapshot.bpm), this.snapshot.stepCount);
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
