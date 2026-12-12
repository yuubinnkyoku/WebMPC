import type { Pad, SequenceEvent } from "../types/models";

export const SEQUENCER_STEP_COUNT = 16;
export const SEQUENCER_STEPS_PER_BEAT = 4;
export const SEQUENCER_LOOKAHEAD_SECONDS = 0.1;
export const SEQUENCER_TICK_MS = 25;
export const SEQUENCER_START_DELAY_SECONDS = 0.06;
export const SEQUENCER_MAX_STEPS_PER_TICK = 32;
/** A step later than this is dropped: playing it would arrive as a burst. */
export const SEQUENCER_LATE_TOLERANCE_SECONDS = 0.05;

export type PlannedSequenceStep = {
  absoluteStep: number;
  patternStep: number;
  time: number;
};

export type StepPlan = {
  steps: PlannedSequenceStep[];
  nextStep: number;
};

export function getStepDurationSeconds(bpm: number): number {
  const tempo = Number.isFinite(bpm) && bpm > 0 ? Math.min(300, Math.max(20, bpm)) : 120;
  return 60 / tempo / SEQUENCER_STEPS_PER_BEAT;
}

export function normalizeStepCount(value: number): number {
  if (!Number.isInteger(value) || value < 1) return SEQUENCER_STEP_COUNT;
  return Math.min(32, value);
}

export function normalizeSequenceVelocity(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0.05, Math.min(1, value));
}

export function normalizeLengthSteps(value: number, stepCount = SEQUENCER_STEP_COUNT): number {
  const steps = normalizeStepCount(stepCount);
  if (!Number.isInteger(value) || value < 1) return 1;
  return Math.min(steps, value);
}

/**
 * Schedules every step whose playback time is not later than `horizon`.
 * `nextStep` is an absolute step counter; the pattern position wraps with `patternStep`.
 *
 * If the caller fell behind (background tab throttling, a long main-thread
 * task), steps that are already later than `now` plus the tolerance are dropped
 * and the cursor realigns to the grid instead of firing a burst of stale notes.
 * Passing the whole pattern behind still skips as a second line of defence.
 */
export function planSequenceSteps(input: {
  startTime: number;
  nextStep: number;
  horizon: number;
  stepDuration: number;
  stepCount?: number;
  maxSteps?: number;
  /** Current audio time, so a stalled tick cannot schedule steps in the past. */
  now?: number;
}): StepPlan {
  const stepCount = normalizeStepCount(input.stepCount ?? SEQUENCER_STEP_COUNT);
  const stepDuration = input.stepDuration;
  if (!Number.isFinite(stepDuration) || stepDuration <= 0 || !Number.isFinite(input.horizon) || !Number.isFinite(input.startTime)) {
    return { steps: [], nextStep: Math.max(0, input.nextStep) };
  }

  let nextStep = Math.max(0, Math.floor(input.nextStep));
  const now = Number.isFinite(input.now) ? (input.now as number) : Number.NEGATIVE_INFINITY;
  const earliestUseful = Math.max(input.horizon - stepCount * stepDuration, now - SEQUENCER_LATE_TOLERANCE_SECONDS);
  if (input.startTime + nextStep * stepDuration < earliestUseful) {
    nextStep = Math.max(0, Math.ceil((earliestUseful - input.startTime) / stepDuration));
  }

  const maxSteps = Math.max(1, Math.floor(input.maxSteps ?? SEQUENCER_MAX_STEPS_PER_TICK));
  const steps: PlannedSequenceStep[] = [];
  while (steps.length < maxSteps) {
    const time = input.startTime + nextStep * stepDuration;
    if (time > input.horizon) break;
    steps.push({
      absoluteStep: nextStep,
      patternStep: ((nextStep % stepCount) + stepCount) % stepCount,
      time
    });
    nextStep += 1;
  }
  return { steps, nextStep };
}

/** Nearest pattern step for a hit recorded `elapsedSeconds` after the transport start. */
export function quantizeSequenceStep(
  elapsedSeconds: number,
  stepDuration: number,
  stepCount = SEQUENCER_STEP_COUNT
): number {
  const steps = normalizeStepCount(stepCount);
  if (!Number.isFinite(stepDuration) || stepDuration <= 0 || !Number.isFinite(elapsedSeconds)) return 0;
  const step = Math.round(elapsedSeconds / stepDuration);
  return ((step % steps) + steps) % steps;
}

/** Pattern position that should be highlighted while playing. */
export function getPlayheadStep(elapsedSeconds: number, stepDuration: number, stepCount = SEQUENCER_STEP_COUNT): number {
  const steps = normalizeStepCount(stepCount);
  if (!Number.isFinite(stepDuration) || stepDuration <= 0 || !Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) return 0;
  return Math.floor(elapsedSeconds / stepDuration) % steps;
}

export function getSequenceEventKey(padId: string, step: number): string {
  return `${padId}:${step}`;
}

/** Replaces any event that already occupies the same pad and step. */
export function upsertSequenceEvent(events: SequenceEvent[], event: SequenceEvent): SequenceEvent[] {
  const key = getSequenceEventKey(event.padId, event.step);
  return [...events.filter((candidate) => getSequenceEventKey(candidate.padId, candidate.step) !== key), event];
}

export function removeSequenceEvent(events: SequenceEvent[], padId: string, step: number): SequenceEvent[] {
  const key = getSequenceEventKey(padId, step);
  return events.filter((candidate) => getSequenceEventKey(candidate.padId, candidate.step) !== key);
}

export function findSequenceEvent(events: SequenceEvent[], padId: string, step: number): SequenceEvent | undefined {
  const key = getSequenceEventKey(padId, step);
  return events.find((candidate) => getSequenceEventKey(candidate.padId, candidate.step) === key);
}

/**
 * How many hits the visible bank holds.
 *
 * The pattern covers the whole project, but the grid draws one bank. Counting
 * every event put "25 hits" in the app bar over a matrix holding 24, and the
 * two numbers sat 400 px apart on the same screen.
 */
export function countBankHits(events: SequenceEvent[], visiblePads: { id: string }[]): number {
  const ids = new Set(visiblePads.map((pad) => pad.id));
  return events.filter((event) => ids.has(event.padId)).length;
}

/**
 * Hits the grid cannot draw, because they belong to another bank.
 *
 * One pattern holds all four banks, and the matrix draws sixteen rows for the
 * bank in hand, so a project can be playing eight hits over a grid showing none.
 * Said apart from the visible count, the status line can account for both.
 */
export function countOtherBankHits(events: SequenceEvent[], visiblePads: { id: string }[]): number {
  const ids = new Set(visiblePads.map((pad) => pad.id));
  return events.filter((event) => !ids.has(event.padId)).length;
}

/**
 * Hits whose pad has no sample any more.
 *
 * Clearing a pad's sample keeps its steps — the pattern is the pad's, not the
 * file's — but a cleared pad sounds nothing, so a bar can be "full" and silent.
 * Counting them apart is what lets the status line say so, and it is the same
 * distinction the cell and its row header draw.
 */
export function countDormantHits(events: SequenceEvent[], pads: { id: string; sampleId?: string }[]): number {
  const silent = new Set(pads.filter((pad) => !pad.sampleId).map((pad) => pad.id));
  return events.filter((event) => silent.has(event.padId)).length;
}

/** Steps holding a hit outside the visible bank, marked in the step-number row. */
export function getOtherBankHitSteps(events: SequenceEvent[], visiblePads: { id: string }[]): Set<number> {
  const ids = new Set(visiblePads.map((pad) => pad.id));
  const steps = new Set<number>();
  for (const event of events) {
    if (!ids.has(event.padId)) steps.add(event.step);
  }
  return steps;
}

export function groupSequenceEventsByStep(events: SequenceEvent[], stepCount = SEQUENCER_STEP_COUNT): Map<number, SequenceEvent[]> {
  const steps = normalizeStepCount(stepCount);
  const grouped = new Map<number, SequenceEvent[]>();
  for (const event of events) {
    if (event.step < 0 || event.step >= steps) continue;
    const bucket = grouped.get(event.step) ?? [];
    bucket.push(event);
    grouped.set(event.step, bucket);
  }
  return grouped;
}

export function getSequenceGateSeconds(event: Pick<SequenceEvent, "lengthSteps">, stepDuration: number): number {
  const length = Math.max(1, Math.floor(event.lengthSteps));
  return length * stepDuration;
}

export function isSequencePadPlayable(pad: Pad | undefined): pad is Pad {
  return Boolean(pad?.sampleId);
}

export function getSequenceEventVelocity(event: SequenceEvent): number {
  return normalizeSequenceVelocity(event.velocity);
}

/**
 * The four strengths a step can be placed at by hand. A pad reports 127 values;
 * the grid offers four, because anything finer is unreadable in a 40 px cell
 * and unreachable without a dial.
 */
export const STEP_VELOCITY_LEVELS = [0.25, 0.5, 0.75, 1] as const;

/**
 * The next strength in one direction, stopping at the end of the range. An unset
 * cell takes the end the caller is heading for, so "louder" never places a
 * whisper and "softer" never places a full hit.
 */
export function shiftStepVelocity(current: number | undefined, direction: 1 | -1): number {
  const loudest = STEP_VELOCITY_LEVELS[STEP_VELOCITY_LEVELS.length - 1];
  if (current === undefined) return direction > 0 ? loudest : STEP_VELOCITY_LEVELS[0];
  const value = normalizeSequenceVelocity(current);
  if (direction > 0) {
    return STEP_VELOCITY_LEVELS.find((level) => level > value + 0.001) ?? loudest;
  }
  return [...STEP_VELOCITY_LEVELS].reverse().find((level) => level < value - 0.001) ?? STEP_VELOCITY_LEVELS[0];
}

/**
 * How much of a step cell the recorded velocity fills, as a percentage.
 * A programmed step is written at 1 and fills the cell; a hit recorded from a
 * pad keeps the velocity the pad reported, and the grid used to draw both as the
 * same solid block, so a ghost note sounded quiet and looked identical. The
 * floor keeps a soft hit at 35 % — still a visible bar against the empty cell —
 * so the level never reads as an empty step.
 */
/** How full the cell's bar is. The 35 % floor keeps the quietest ghost note
 * visible at all; it is a drawing value and nothing else. */
export function getStepLevelPercent(velocity: number): number {
  return Math.round(35 + normalizeSequenceVelocity(velocity) * 65);
}

/** What the step is actually worth. The cell announced the bar's fill, so a
 * quarter-velocity ghost note said "strength 51 %" — more than double. */
export function getStepVelocityPercent(velocity: number): number {
  return Math.round(normalizeSequenceVelocity(velocity) * 100);
}
