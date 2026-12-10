import { LocalizedError } from "../i18n/translate";
import type { Pad } from "../types/models";
import { audioEngine } from "./audio";
import { sequencer } from "./sequencer";

/** Plays a live pad hit and feeds it to the sequence recorder when armed. */
export async function triggerPad(pad: Pad, velocity = 1): Promise<void> {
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
