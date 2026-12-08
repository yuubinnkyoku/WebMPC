import type { Pad } from "../types/models";
import { audioEngine } from "./audio";
import { sequencer } from "./sequencer";

/** Plays a live pad hit and feeds it to the sequence recorder when armed. */
export async function triggerPad(pad: Pad, velocity = 1): Promise<void> {
  sequencer.noteLiveHit(pad, velocity);
  await audioEngine.playPad(pad, velocity);
}
