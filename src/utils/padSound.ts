import type { Pad } from "../types/models";
import { PAD_DEFAULTS, type PadParameter } from "./padDefaults";

/**
 * Everything that makes one pad sound the way it does: which sample it plays
 * and the seven parameters shaping it. The MIDI note is deliberately absent —
 * it maps a controller, not a sound, and copying it would move a hardware
 * assignment the user did not ask to move.
 */
export type PadSound = Pick<Pad, PadParameter | "sampleId">;

export function packPadSound(pad: Pad): PadSound {
  const sound: PadSound = {
    gain: pad.gain,
    pan: pad.pan,
    pitch: pad.pitch,
    startMs: pad.startMs,
    endMs: pad.endMs,
    chokeGroup: pad.chokeGroup,
    oneShot: pad.oneShot
  };
  if (pad.sampleId !== undefined) sound.sampleId = pad.sampleId;
  return sound;
}

/**
 * A sound copied from a pad whose sample has since been deleted would paste a
 * dangling reference, and the trim belongs to the sample it was measured on.
 * Such a sound is pasted as a pad with no sample instead.
 */
export function resolvePadSound(sound: PadSound, availableSampleIds: ReadonlySet<string>): PadSound {
  if (sound.sampleId === undefined || availableSampleIds.has(sound.sampleId)) return sound;
  return { ...sound, sampleId: undefined, startMs: PAD_DEFAULTS.startMs, endMs: PAD_DEFAULTS.endMs };
}

/** The pad label the copy messages name, e.g. `A1`. */
export function formatPadSoundLabel(pad: Pick<Pad, "bank" | "padIndex">): string {
  return `${pad.bank}${pad.padIndex + 1}`;
}
