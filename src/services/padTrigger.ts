import { LocalizedError } from "../i18n/translate";
import type { Pad } from "../types/models";
import { audioEngine } from "./audio";
import { sequencer } from "./sequencer";

/**
 * Pads that have already explained why they are silent. The notice used to be
 * raised on every press, so working on a new project left it on screen for the
 * whole session and it covered the bottom of the step grid.
 */
const warnedSilentPads = new Set<string>();

export function shouldWarnSilentPad(padId: string): boolean {
  if (warnedSilentPads.has(padId)) return false;
  warnedSilentPads.add(padId);
  return true;
}

/**
 * Plays a live pad hit and feeds it to the sequence recorder when armed.
 *
 * A pad with no sample is silent on every input path, so the guard sits here
 * rather than in the pointer handler: a MIDI hit while recording used to write a
 * step nobody could hear, which then started sounding on its own the moment a
 * sample was assigned to that pad.
 */
export async function triggerPad(pad: Pad, velocity = 1): Promise<void> {
  if (!pad.sampleId) return;
  sequencer.noteLiveHit(pad, velocity);
  try {
    await audioEngine.playPad(pad, velocity);
  } catch (error) {
    // The first tap after opening a 16-sample project lands while the buffers
    // are still decoding. The pad already flashed; an error banner for that tap
    // reads as a fault when nothing is wrong.
    if (error instanceof LocalizedError && error.key === "error.audio.sampleLoading") return;
    throw error;
  }
}
