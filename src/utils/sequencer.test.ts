import { describe, expect, it } from "vitest";
import type { SequenceEvent } from "../types/models";
import {
  countBankHits,
  countDormantHits,
  countOtherBankHits,
  findSequenceEvent,
  getOtherBankHitSteps,
  getSequenceEventKey,
  getSequenceGateSeconds,
  getStepLevelPercent,
  getStepVelocityPercent,
  getStepDurationSeconds,
  groupSequenceEventsByStep,
  normalizeLengthSteps,
  normalizeSequenceVelocity,
  normalizeStepCount,
  shiftStepVelocity,
  planSequenceSteps,
  quantizeSequenceStep,
  removeSequenceEvent,
  SEQUENCER_STEP_COUNT,
  upsertSequenceEvent
} from "./sequencer";

function makeEvent(overrides: Partial<SequenceEvent> = {}): SequenceEvent {
  return {
    id: "event_1",
    projectId: "project_1",
    patternId: "pattern_1",
    padId: "pad_1",
    step: 0,
    velocity: 1,
    lengthSteps: 1,
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  };
}

describe("sequence timing", () => {
  it("uses sixteenth-note steps at the project tempo", () => {
    expect(getStepDurationSeconds(120)).toBeCloseTo(0.125);
    expect(getStepDurationSeconds(60)).toBeCloseTo(0.25);
    expect(getStepDurationSeconds(Number.NaN)).toBeCloseTo(0.125);
    expect(getStepDurationSeconds(9999)).toBeCloseTo(0.05);
  });

  it("plans every step inside the lookahead horizon", () => {
    const plan = planSequenceSteps({ startTime: 1, nextStep: 0, horizon: 1.25, stepDuration: 0.125, stepCount: 16 });
    expect(plan.steps.map((step) => step.patternStep)).toEqual([0, 1, 2]);
    expect(plan.steps.map((step) => step.time)).toEqual([1, 1.125, 1.25]);
    expect(plan.nextStep).toBe(3);
  });

  it("wraps the pattern position while keeping the absolute step cursor", () => {
    const plan = planSequenceSteps({ startTime: 0, nextStep: 15, horizon: 2.2, stepDuration: 0.125, stepCount: 16 });
    expect(plan.steps.map((step) => step.patternStep)).toEqual([15, 0, 1]);
    expect(plan.nextStep).toBe(18);
  });

  it("skips a stale backlog instead of firing every missed step", () => {
    const plan = planSequenceSteps({ startTime: 0, nextStep: 0, horizon: 10, stepDuration: 0.125, stepCount: 16 });
    expect(plan.steps.length).toBeLessThanOrEqual(32);
    expect(plan.steps.every((step) => step.time <= 10)).toBe(true);
    expect(plan.steps[0]?.time).toBeGreaterThanOrEqual(8);
    expect(plan.nextStep).toBeGreaterThan(64);
  });

  it("drops steps that are already late by more than the tolerance", () => {
    const plan = planSequenceSteps({
      startTime: 0,
      nextStep: 0,
      horizon: 1.3,
      stepDuration: 0.125,
      stepCount: 16,
      now: 1
    });
    expect(plan.steps.map((step) => step.time)).toEqual([1, 1.125, 1.25]);
    expect(plan.nextStep).toBe(11);
  });

  it("keeps a step that is only just late", () => {
    const plan = planSequenceSteps({
      startTime: 0,
      nextStep: 0,
      horizon: 0.125,
      stepDuration: 0.125,
      stepCount: 16,
      now: 0.03
    });
    expect(plan.steps.map((step) => step.time)).toEqual([0, 0.125]);
  });

  it("resumes a long stall at the current step without a burst", () => {
    const plan = planSequenceSteps({
      startTime: 0,
      nextStep: 8,
      horizon: 12.1,
      stepDuration: 0.125,
      stepCount: 16,
      now: 12
    });
    expect(plan.steps.map((step) => step.time)).toEqual([12]);
    expect(plan.nextStep).toBe(97);
  });

  it("caps the number of steps scheduled per tick", () => {
    const plan = planSequenceSteps({ startTime: 0, nextStep: 10, horizon: 2, stepDuration: 0.125, stepCount: 16, maxSteps: 4 });
    expect(plan.steps).toHaveLength(4);
    expect(plan.nextStep).toBe(14);
  });

  it("quantizes live hits to the nearest step and wraps", () => {
    expect(quantizeSequenceStep(0, 0.125)).toBe(0);
    expect(quantizeSequenceStep(0.06, 0.125)).toBe(0);
    expect(quantizeSequenceStep(0.07, 0.125)).toBe(1);
    expect(quantizeSequenceStep(1.0, 0.125)).toBe(8);
    expect(quantizeSequenceStep(2.0, 0.125)).toBe(0);
    expect(quantizeSequenceStep(2.01, 0.125)).toBe(0);
    expect(quantizeSequenceStep(-0.03, 0.125)).toBe(0);
  });
});

describe("sequence event helpers", () => {
  it("replaces the event on the same pad and step", () => {
    const first = makeEvent({ id: "event_1", step: 2, velocity: 1 });
    const otherPad = makeEvent({ id: "event_2", padId: "pad_2", step: 2 });
    const replacement = makeEvent({ id: "event_3", step: 2, velocity: 0.4 });
    const events = upsertSequenceEvent([first, otherPad], replacement);
    expect(events).toHaveLength(2);
    expect(findSequenceEvent(events, "pad_1", 2)?.id).toBe("event_3");
    expect(findSequenceEvent(events, "pad_1", 2)?.velocity).toBe(0.4);
    expect(findSequenceEvent(events, "pad_2", 2)?.id).toBe("event_2");
  });

  it("removes a single pad position", () => {
    const events = [makeEvent({ id: "a", step: 1 }), makeEvent({ id: "b", padId: "pad_2", step: 1 })];
    expect(removeSequenceEvent(events, "pad_1", 1).map((event) => event.id)).toEqual(["b"]);
    expect(removeSequenceEvent(events, "pad_1", 5)).toHaveLength(2);
  });

  it("groups events by step and drops out-of-range positions", () => {
    const grouped = groupSequenceEventsByStep(
      [makeEvent({ step: 0 }), makeEvent({ id: "b", padId: "pad_2", step: 0 }), makeEvent({ id: "c", step: 20 })],
      16
    );
    expect(grouped.get(0)).toHaveLength(2);
    expect(grouped.has(20)).toBe(false);
  });

  it("normalizes velocity, gate length, and step count", () => {
    expect(normalizeSequenceVelocity(2)).toBe(1);
    expect(normalizeSequenceVelocity(-1)).toBe(0.05);
    expect(normalizeSequenceVelocity(Number.NaN)).toBe(1);
    expect(normalizeLengthSteps(0)).toBe(1);
    expect(normalizeLengthSteps(99, 16)).toBe(16);
    expect(normalizeStepCount(0)).toBe(SEQUENCER_STEP_COUNT);
    expect(normalizeStepCount(64)).toBe(32);
    expect(getSequenceGateSeconds({ lengthSteps: 2 }, 0.125)).toBeCloseTo(0.25);
    expect(getSequenceEventKey("pad_1", 3)).toBe("pad_1:3");
  });

  it("fills a step cell in proportion to the recorded velocity", () => {
    // A programmed step is written at 1 and has to keep filling the cell, or
    // every step the user drew with a click would read as a soft hit.
    expect(getStepLevelPercent(1)).toBe(100);
    // A ghost note stays a visible bar and never an empty cell.
    expect(getStepLevelPercent(0)).toBe(38);
    expect(getStepLevelPercent(0.5)).toBe(68);
    // Out-of-range input follows the same normalisation the audio path uses.
    expect(getStepLevelPercent(2)).toBe(100);
    expect(getStepLevelPercent(Number.NaN)).toBe(100);
  });

  it("announces a step's velocity, not its bar", () => {
    // The bar starts at 35 %, so a quarter-velocity ghost note drew a 51 % bar
    // and the cell said "strength 51 %" — more than twice what it plays at.
    expect(getStepVelocityPercent(0.25)).toBe(25);
    expect(getStepVelocityPercent(0.5)).toBe(50);
    expect(getStepVelocityPercent(0.75)).toBe(75);
    expect(getStepVelocityPercent(1)).toBe(100);
    expect(getStepVelocityPercent(0.25)).not.toBe(getStepLevelPercent(0.25));
  });

  it("raises and lowers a step one strength at a time", () => {
    expect(shiftStepVelocity(0.25, 1)).toBe(0.5);
    expect(shiftStepVelocity(0.5, 1)).toBe(0.75);
    expect(shiftStepVelocity(0.75, 1)).toBe(1);
    // A pad-recorded strength lands on the next level above it, never below.
    expect(shiftStepVelocity(0.3, 1)).toBe(0.5);
    expect(shiftStepVelocity(0.9, 1)).toBe(1);
    expect(shiftStepVelocity(0.06, 1)).toBe(0.25);
  });

  it("stops at the end of the range instead of wrapping", () => {
    // Shift used to wrap a full hit round to 25 %: "make this louder" destroyed
    // the accent instead of leaving it alone.
    expect(shiftStepVelocity(1, 1)).toBe(1);
    expect(shiftStepVelocity(0.25, -1)).toBe(0.25);
    expect(shiftStepVelocity(0.5, -1)).toBe(0.25);
    expect(shiftStepVelocity(1, -1)).toBe(0.75);
    expect(shiftStepVelocity(0.9, -1)).toBe(0.75);
  });

  it("places an unset step at the end the key is heading for", () => {
    // An empty cell used to take the softest level whichever key was pressed, so
    // asking for more wrote a whisper.
    expect(shiftStepVelocity(undefined, 1)).toBe(1);
    expect(shiftStepVelocity(undefined, -1)).toBe(0.25);
  });

  it("counts only the hits in the bank on screen", () => {
    // The app bar and the matrix both print this number; counting every event
    // in the project made them disagree over the same grid.
    const events = [
      makeEvent({ id: "a", padId: "pad_a1", step: 0 }),
      makeEvent({ id: "b", padId: "pad_a2", step: 4 }),
      makeEvent({ id: "c", padId: "pad_b1", step: 8 })
    ];
    expect(countBankHits(events, [{ id: "pad_a1" }, { id: "pad_a2" }])).toBe(2);
    expect(countBankHits(events, [{ id: "pad_b1" }])).toBe(1);
    expect(countBankHits(events, [])).toBe(0);
  });

  it("counts the hits whose pad lost its sample", () => {
    // Clearing a pad's sample keeps its steps: a full bar can be silent, and the
    // status line said "3 hits" over an empty-sounding loop.
    const events = [
      makeEvent({ id: "a", padId: "pad_a1", step: 0 }),
      makeEvent({ id: "b", padId: "pad_a2", step: 4 }),
      makeEvent({ id: "c", padId: "pad_a3", step: 8 })
    ];
    const pads = [
      { id: "pad_a1", sampleId: "sample_1" },
      { id: "pad_a2" },
      { id: "pad_a3", sampleId: undefined }
    ];
    expect(countDormantHits(events, pads)).toBe(2);
    expect(countDormantHits(events, [{ id: "pad_a1", sampleId: "sample_1" }])).toBe(0);
    expect(countDormantHits([], pads)).toBe(0);
  });

  it("says how much of the pattern the grid cannot draw", () => {
    // One pattern holds all four banks and the matrix draws sixteen rows for the
    // bank in hand, so an empty grid over eight hits elsewhere read "0 hits"
    // while all eight played. The two counts are reported apart.
    const events = [
      makeEvent({ id: "a", padId: "pad_a1", step: 0 }),
      makeEvent({ id: "b", padId: "pad_b1", step: 4 }),
      makeEvent({ id: "c", padId: "pad_b2", step: 4 }),
      makeEvent({ id: "d", padId: "pad_b3", step: 12 })
    ];
    const visible = [{ id: "pad_a1" }];
    expect(countBankHits(events, visible)).toBe(1);
    expect(countOtherBankHits(events, visible)).toBe(3);
    expect(countOtherBankHits(events, [{ id: "pad_a1" }, { id: "pad_b1" }, { id: "pad_b2" }, { id: "pad_b3" }])).toBe(0);
    expect(countOtherBankHits(events, [])).toBe(4);
  });

  it("marks the steps that hold a hit in another bank", () => {
    const events = [
      makeEvent({ id: "a", padId: "pad_a1", step: 0 }),
      makeEvent({ id: "b", padId: "pad_b1", step: 4 }),
      makeEvent({ id: "c", padId: "pad_b2", step: 4 }),
      makeEvent({ id: "d", padId: "pad_a1", step: 9 })
    ];
    const steps = getOtherBankHitSteps(events, [{ id: "pad_a1" }]);
    expect([...steps].sort((left, right) => left - right)).toEqual([4]);
    expect(getOtherBankHitSteps(events, []).size).toBe(3);
    expect(getOtherBankHitSteps([], [{ id: "pad_a1" }]).size).toBe(0);
  });
});
