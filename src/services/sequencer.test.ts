import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { audioEngine } from "./audio";
import { SequencerService } from "./sequencer";
import { createProject, db, ensureSequencePattern, getPads, getSequenceEvents, saveSequenceEvent } from "./storage";

async function setupProject() {
  const project = await createProject("Sequencer test");
  const pattern = await ensureSequencePattern(project.id);
  const pads = await getPads(project.id);
  const pad = pads.find((candidate) => candidate.bank === "A" && candidate.padIndex === 0)!;
  return { project, pattern, pad };
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  audioEngine.state = { ready: true, usingWorklet: false, message: { key: "audio.status.buffer" } };
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("sequencer transport", () => {
  it("schedules steps inside the lookahead window", async () => {
    const { project, pattern, pad } = await setupProject();
    await saveSequenceEvent({
      projectId: project.id,
      patternId: pattern.id,
      padId: pad.id,
      step: 0,
      velocity: 0.8,
      lengthSteps: 1
    });
    const events = await getSequenceEvents(project.id);
    vi.useFakeTimers();
    vi.stubGlobal("window", { setInterval, clearInterval, setTimeout, clearTimeout });
    vi.spyOn(audioEngine, "now").mockReturnValue(10);
    const playPad = vi.spyOn(audioEngine, "playPad").mockResolvedValue(undefined);

    const sequencer = new SequencerService();
    sequencer.configure({
      projectId: project.id,
      patternId: pattern.id,
      bpm: 120,
      pads: [{ ...pad, sampleId: "sample_1" }],
      events
    });
    sequencer.start();

    expect(playPad).toHaveBeenCalledTimes(1);
    const [, velocity, options] = playPad.mock.calls[0]!;
    expect(velocity).toBe(0.8);
    expect(options?.when).toBeCloseTo(10.06);
    expect(options?.gateSeconds).toBeUndefined();

    vi.advanceTimersByTime(25);
    expect(playPad).toHaveBeenCalledTimes(1);

    sequencer.stop();
    expect(sequencer.getSnapshot()).toMatchObject({ playing: false, position: -1 });
  });

  it("gates non-one-shot pads by the event length", async () => {
    const { project, pattern, pad } = await setupProject();
    await saveSequenceEvent({
      projectId: project.id,
      patternId: pattern.id,
      padId: pad.id,
      step: 0,
      velocity: 1,
      lengthSteps: 2
    });
    const events = await getSequenceEvents(project.id);
    vi.useFakeTimers();
    vi.stubGlobal("window", { setInterval, clearInterval, setTimeout, clearTimeout });
    vi.spyOn(audioEngine, "now").mockReturnValue(0);
    const playPad = vi.spyOn(audioEngine, "playPad").mockResolvedValue(undefined);

    const sequencer = new SequencerService();
    sequencer.configure({
      projectId: project.id,
      patternId: pattern.id,
      bpm: 120,
      pads: [{ ...pad, sampleId: "sample_1", oneShot: false }],
      events
    });
    sequencer.start();

    expect(playPad.mock.calls[0]?.[2]?.gateSeconds).toBeCloseTo(0.25);
    sequencer.stop();
  });

  it("skips pads without a sample", async () => {
    const { project, pattern, pad } = await setupProject();
    await saveSequenceEvent({
      projectId: project.id,
      patternId: pattern.id,
      padId: pad.id,
      step: 0,
      velocity: 1,
      lengthSteps: 1
    });
    const events = await getSequenceEvents(project.id);
    vi.useFakeTimers();
    vi.stubGlobal("window", { setInterval, clearInterval, setTimeout, clearTimeout });
    vi.spyOn(audioEngine, "now").mockReturnValue(0);
    const playPad = vi.spyOn(audioEngine, "playPad").mockResolvedValue(undefined);

    const sequencer = new SequencerService();
    sequencer.configure({ projectId: project.id, patternId: pattern.id, bpm: 120, pads: [pad], events });
    sequencer.start();

    expect(playPad).not.toHaveBeenCalled();
    sequencer.stop();
  });

  it("records live hits on the nearest step while armed", async () => {
    vi.stubGlobal("window", { setInterval, clearInterval, setTimeout, clearTimeout });
    const { project, pattern, pad } = await setupProject();
    let clock = 20;
    vi.spyOn(audioEngine, "now").mockImplementation(() => clock);
    vi.spyOn(audioEngine, "playPad").mockResolvedValue(undefined);
    const sequencer = new SequencerService();
    sequencer.configure({
      projectId: project.id,
      patternId: pattern.id,
      bpm: 120,
      pads: [{ ...pad, sampleId: "sample_1" }],
      events: []
    });
    sequencer.setRecording(true);
    sequencer.start();
    clock = 20.06 + 0.13;
    try {
      sequencer.noteLiveHit(pad, 0.7);
      await vi.waitFor(async () => {
        expect(await getSequenceEvents(project.id)).toHaveLength(1);
      });
      const [event] = await getSequenceEvents(project.id);
      expect(event).toMatchObject({ padId: pad.id, step: 1, velocity: 0.7, lengthSteps: 1 });
      expect(sequencer.getSnapshot().events).toHaveLength(1);
    } finally {
      sequencer.stop();
    }
  });

  it("does not record when the transport is stopped", async () => {
    const { project, pattern, pad } = await setupProject();
    const sequencer = new SequencerService();
    vi.spyOn(audioEngine, "now").mockReturnValue(0);
    sequencer.configure({ projectId: project.id, patternId: pattern.id, bpm: 120, pads: [pad], events: [] });
    sequencer.setRecording(true);
    sequencer.noteLiveHit(pad, 1);
    await Promise.resolve();
    expect(await getSequenceEvents(project.id)).toHaveLength(0);
  });

  it("drops the queued lookahead when the transport stops", async () => {
    // Pressing stop left up to 100 ms of already-scheduled hits sounding while
    // the screen said stopped: the one-shot voices were never cancelled.
    const { project, pattern, pad } = await setupProject();
    const sequencer = new SequencerService();
    vi.spyOn(audioEngine, "now").mockReturnValue(5);
    vi.stubGlobal("window", { setInterval, clearInterval, setTimeout, clearTimeout });
    vi.spyOn(audioEngine, "playPad").mockResolvedValue(undefined);
    const cancelScheduled = vi.spyOn(audioEngine, "cancelScheduled");
    sequencer.configure({ projectId: project.id, patternId: pattern.id, bpm: 120, pads: [pad], events: [] });
    sequencer.start();
    sequencer.stop();
    expect(cancelScheduled).toHaveBeenCalledWith();
  });

  it("lights nothing during the preroll", async () => {
    // The first highlight used to appear 60 ms before the first sound.
    const { project, pattern, pad } = await setupProject();
    const sequencer = new SequencerService();
    vi.spyOn(audioEngine, "now").mockReturnValue(7);
    vi.stubGlobal("window", { setInterval, clearInterval, setTimeout, clearTimeout });
    vi.spyOn(audioEngine, "playPad").mockResolvedValue(undefined);
    sequencer.configure({ projectId: project.id, patternId: pattern.id, bpm: 120, pads: [pad], events: [] });
    sequencer.start();
    expect(sequencer.getSnapshot().position).toBe(-1);
  });

  it("re-anchors the grid when the tempo changes mid-playback", async () => {
    // At 120 -> 240 BPM the next step was already queued at the old spacing, so
    // it landed early, out of order, or after the screen had moved past it.
    const { project, pattern, pad } = await setupProject();
    const sequencer = new SequencerService();
    let clock = 3;
    vi.spyOn(audioEngine, "now").mockImplementation(() => clock);
    vi.stubGlobal("window", { setInterval, clearInterval, setTimeout, clearTimeout });
    vi.spyOn(audioEngine, "playPad").mockResolvedValue(undefined);
    const cancelScheduled = vi.spyOn(audioEngine, "cancelScheduled");
    sequencer.configure({ projectId: project.id, patternId: pattern.id, bpm: 120, pads: [pad], events: [] });
    sequencer.start();
    clock = 3.3;
    sequencer.setBpm(240);
    // Only the queue is dropped; the step that is already sounding keeps ringing.
    expect(cancelScheduled).toHaveBeenCalledWith(false);
    expect(sequencer.getSnapshot().bpm).toBe(240);
  });

  it("takes back one step edit, and the run a drag painted", async () => {
    const { project, pattern, pad } = await setupProject();
    const sequencer = new SequencerService();
    vi.spyOn(audioEngine, "now").mockReturnValue(0);
    sequencer.configure({ projectId: project.id, patternId: pattern.id, bpm: 120, pads: [pad], events: [] });

    await sequencer.toggleStep(pad, 0);
    expect(sequencer.getSnapshot().events).toHaveLength(1);
    await sequencer.undoEdit();
    expect(sequencer.getSnapshot().events).toHaveLength(0);
    expect(await getSequenceEvents(project.id)).toHaveLength(0);

    // One press back, including the strength it had.
    await sequencer.nudgeStepVelocity(pad, 2, 1);
    const before = sequencer.getSnapshot().events[0]!;
    expect(before.velocity).toBe(1);
    await sequencer.nudgeStepVelocity(pad, 2, -1);
    expect(sequencer.getSnapshot().events[0]!.velocity).toBe(0.75);
    await sequencer.undoEdit();
    expect(sequencer.getSnapshot().events[0]!.velocity).toBe(1);

    // A drag is one undo, not one per cell.
    sequencer.beginPaint();
    for (const step of [4, 5, 6]) await sequencer.setStep(pad, step, 1);
    sequencer.endPaint();
    expect(sequencer.getSnapshot().events.filter((event) => event.padId === pad.id)).toHaveLength(4);
    expect(await sequencer.undoEdit()).toBe(true);
    expect(await getSequenceEvents(project.id)).toHaveLength(1);
  });

  it("takes back the whole pattern after a clear, and a newer step edit first", async () => {
    const { project, pattern, pad } = await setupProject();
    const sequencer = new SequencerService();
    vi.spyOn(audioEngine, "now").mockReturnValue(0);
    sequencer.configure({ projectId: project.id, patternId: pattern.id, bpm: 120, pads: [pad], events: [] });
    for (const step of [0, 4, 8]) await sequencer.setStep(pad, step, 1);
    expect(await getSequenceEvents(project.id)).toHaveLength(3);

    await sequencer.clear();
    expect(await getSequenceEvents(project.id)).toHaveLength(0);
    // Ctrl+Z used to reach only step edits, so the one key that takes something
    // back did nothing after the one action that loses the most.
    expect(await sequencer.undoEdit()).toBe(true);
    expect(await getSequenceEvents(project.id)).toHaveLength(3);
    expect(sequencer.getSnapshot().events).toHaveLength(3);

    // A clear followed by a step edit: the edit is newer, so it goes first.
    await sequencer.clear();
    await sequencer.setStep(pad, 2, 1);
    expect(await sequencer.undoEdit()).toBe(true);
    expect(sequencer.getSnapshot().events).toHaveLength(0);
    expect(await sequencer.undoEdit()).toBe(true);
    expect(sequencer.getSnapshot().events).toHaveLength(3);
  });

  it("requires audio before starting", async () => {
    const { project, pattern, pad } = await setupProject();
    audioEngine.state = { ready: false, usingWorklet: false, message: { key: "audio.status.stopped" } };
    const sequencer = new SequencerService();
    sequencer.configure({ projectId: project.id, patternId: pattern.id, bpm: 120, pads: [pad], events: [] });
    expect(() => sequencer.start()).toThrow("Start audio before playing the sequence.");
  });
});
