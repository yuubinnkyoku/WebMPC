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

  it("requires audio before starting", async () => {
    const { project, pattern, pad } = await setupProject();
    audioEngine.state = { ready: false, usingWorklet: false, message: { key: "audio.status.stopped" } };
    const sequencer = new SequencerService();
    sequencer.configure({ projectId: project.id, patternId: pattern.id, bpm: 120, pads: [pad], events: [] });
    expect(() => sequencer.start()).toThrow("Start audio before playing the sequence.");
  });
});
