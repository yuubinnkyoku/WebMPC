import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { assignSampleToPad } from "./sampleIntake";
import { createProject, db, getPads, importSample, patchPad } from "./storage";
import type { Sample } from "../types/models";

async function makeSample(projectId: string, name: string, durationMs: number): Promise<Sample> {
  return importSample(projectId, new File([new Uint8Array([1, 2, 3])], name, { type: "audio/wav" }), durationMs);
}

async function firstPad(projectId: string) {
  return (await getPads(projectId)).find((item) => item.bank === "A" && item.padIndex === 0)!;
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("assignSampleToPad", () => {
  it("keeps a trim that still fits the new file", async () => {
    const project = await createProject("Trim keeps");
    const pad = await firstPad(project.id);
    await patchPad(pad.id, { startMs: 100, endMs: 800 });
    const sample = await makeSample(project.id, "long.wav", 2000);
    const current = await firstPad(project.id);

    const result = await assignSampleToPad(current, sample);
    const saved = await firstPad(project.id);
    expect(result.trimAdjusted).toBe(false);
    expect(saved.sampleId).toBe(sample.id);
    expect(saved.startMs).toBe(100);
    expect(saved.endMs).toBe(800);
  });

  it("resets a trim that runs past the end of the new file", async () => {
    const project = await createProject("Trim resets");
    const pad = await firstPad(project.id);
    await patchPad(pad.id, { startMs: 500, endMs: 900 });
    // A window that fitted a two-second file starts past the end of a 300 ms one,
    // and the pad then shows the new name, plays nothing, and explains nothing.
    const sample = await makeSample(project.id, "short.wav", 300);
    const current = await firstPad(project.id);

    const result = await assignSampleToPad(current, sample);
    const saved = await firstPad(project.id);
    expect(result.trimAdjusted).toBe(true);
    expect(result.previousTrim).toEqual({ startMs: 500, endMs: 900 });
    expect(saved.sampleId).toBe(sample.id);
    expect(saved.startMs).toBe(0);
    expect(saved.endMs).toBeUndefined();
  });

  it("clears the sample and leaves the tuning alone", async () => {
    const project = await createProject("Clear keeps tuning");
    const sample = await makeSample(project.id, "kick.wav", 900);
    const pad = await firstPad(project.id);
    await patchPad(pad.id, { sampleId: sample.id, gain: 1.3, pan: -0.4, startMs: 10 });
    const current = await firstPad(project.id);

    await assignSampleToPad(current, undefined);
    const saved = await firstPad(project.id);
    expect(saved.sampleId).toBeUndefined();
    expect(saved.gain).toBe(1.3);
    expect(saved.pan).toBe(-0.4);
    expect(saved.startMs).toBe(10);
  });
});
