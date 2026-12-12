import { audioEngine } from "./audio";
import { deleteSample, findSampleByHash, getSampleBlob, importSample, patchPad, updateSampleDuration } from "./storage";
import type { Pad, Sample } from "../types/models";
import { probeAudioBlob } from "../utils/audioDecode";
import { isAudioFile } from "../utils/file";
import { sha256Blob } from "../utils/hash";

export type SampleIntakeResult =
  | { kind: "imported"; sample: Sample; reused: boolean }
  | { kind: "rejected"; name: string; reason: "invalid" | "empty" | "decode" };

/**
 * One file in, one usable sample out.
 *
 * This lived inside the sample panel, which is only mounted once the settings
 * drawer has been opened, so a file dropped on the pads had nothing to call.
 * Pulling the pipeline into a service also fixes three things the panel did on
 * its own: a second import of the same bytes made a second row and a second
 * blob, a file that could not be decoded left a dead row when it failed early,
 * and the trim-fit rule was re-implemented at each call site.
 */
export async function intakeSampleFile(projectId: string, file: File): Promise<SampleIntakeResult> {
  if (!isAudioFile(file)) return { kind: "rejected", name: file.name, reason: "invalid" };
  if (file.size <= 0) return { kind: "rejected", name: file.name, reason: "empty" };
  // The same bytes already in this project are the same sample: importing them
  // again would double the storage for no playable difference.
  const existing = await findSampleByHash(projectId, await sha256Blob(file));
  if (existing) return { kind: "imported", sample: existing, reused: true };

  const sample = await importSample(projectId, file);
  const reject = async (reason: "decode" | "invalid" | "empty"): Promise<SampleIntakeResult> => {
    // A file the engine cannot decode is not a sample: keeping it left a dead
    // row and a pad that looked assigned but never sounded.
    await deleteSample(sample.id).catch(() => undefined);
    return { kind: "rejected", name: sample.name, reason };
  };

  if (audioEngine.state.ready) {
    try {
      await audioEngine.loadSample(sample);
    } catch {
      return reject("decode");
    }
    return { kind: "imported", sample, reused: false };
  }
  // Importing before Start audio is normal. Probe with an OfflineAudioContext so
  // a corrupt file is rejected now instead of being announced as imported and
  // failing only when audio starts.
  const blob = await getSampleBlob(sample.id);
  const probe = blob ? await probeAudioBlob(blob) : { decodable: false };
  if (!probe.decodable) return reject("decode");
  if (probe.durationMs !== undefined) {
    const durationMs = Math.round(probe.durationMs);
    await updateSampleDuration(sample.id, durationMs);
    return { kind: "imported", sample: { ...sample, durationMs }, reused: false };
  }
  return { kind: "imported", sample, reused: false };
}

export type AssignResult = {
  /** True when the previous trim did not fit the new file and was reset. */
  trimAdjusted: boolean;
  /** The trim window the pad now uses, so a caller can offer an undo. */
  previousTrim?: { startMs: number; endMs?: number };
};

/**
 * Point a pad at a sample and keep the trim honest about it.
 *
 * The seven sound settings belong to the pad, so they survive a change of file —
 * that is the point of a kit. A trim does not: a window that fitted a two-second
 * file can start past the end of a nine-hundred-millisecond one, and the pad then
 * shows the new name, plays nothing, and has no error to explain it.
 */
export async function assignSampleToPad(pad: Pad, sample: Sample | undefined): Promise<AssignResult> {
  const previousTrim = { startMs: pad.startMs, endMs: pad.endMs };
  if (!sample) {
    await patchPad(pad.id, { sampleId: undefined });
    return { trimAdjusted: false, previousTrim };
  }
  const duration = sample.durationMs;
  const fits =
    duration === undefined || (pad.startMs < duration && (pad.endMs === undefined || (pad.endMs > pad.startMs && pad.endMs <= duration)));
  if (fits) {
    await patchPad(pad.id, { sampleId: sample.id });
    return { trimAdjusted: false, previousTrim };
  }
  await patchPad(pad.id, { sampleId: sample.id, startMs: 0, endMs: undefined });
  return { trimAdjusted: true, previousTrim };
}
