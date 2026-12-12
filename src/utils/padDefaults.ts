import type { Pad } from "../types/models";

/**
 * Factory values for the seven parameters that shape how a pad sounds. Nothing
 * else defines them: `defaultPad` in `src/services/storage.ts` seeds new pads
 * from this object, and the pad editor compares against it to decide whether a
 * pad has been touched. Without one definition, "reset" had nothing to mean and
 * the editor could not tell a tuned pad from an untouched one.
 *
 * The MIDI note is deliberately not here. It maps a controller, not a sound, so
 * a reset that cleared it would silently break a hardware workflow the user
 * spent time setting up.
 */
export const PAD_DEFAULTS = {
  gain: 1,
  pan: 0,
  pitch: 0,
  startMs: 0,
  endMs: undefined,
  chokeGroup: undefined,
  oneShot: true
} as const satisfies Partial<Pad>;

export type PadParameter = "gain" | "pan" | "pitch" | "startMs" | "endMs" | "chokeGroup" | "oneShot";

const PAD_PARAMETERS: PadParameter[] = ["gain", "pan", "pitch", "startMs", "endMs", "chokeGroup", "oneShot"];

/** Gains are typed with a 0.05 step and stored as decimals, so exact equality is
 * not the right test for "unchanged": 0.44999999999999996 is not a 0.5 gain. */
const EPSILON = 1e-6;

function isDefaultValue(key: PadParameter, value: Pad[PadParameter]): boolean {
  const expected = PAD_DEFAULTS[key];
  if (typeof expected === "number" && typeof value === "number") return Math.abs(value - expected) <= EPSILON;
  if (typeof expected === "string" || typeof value === "string") return (value ?? "") === (expected ?? "");
  // endMs and chokeGroup are absent by default; an explicit undefined is the same state.
  return (value ?? undefined) === (expected ?? undefined);
}

/** The parameters this pad has moved away from their factory value, in a stable order. */
export function getModifiedPadParameters(pad: Pick<Pad, PadParameter>): PadParameter[] {
  return PAD_PARAMETERS.filter((key) => !isDefaultValue(key, pad[key]));
}

/** The updates that put every parameter back to its factory value. Assigning all
 * seven (rather than only the changed ones) is what makes the write idempotent
 * and the undo patch a plain copy of the previous row. */
export function buildPadResetPatch(): Pick<Pad, PadParameter> {
  return {
    gain: PAD_DEFAULTS.gain,
    pan: PAD_DEFAULTS.pan,
    pitch: PAD_DEFAULTS.pitch,
    startMs: PAD_DEFAULTS.startMs,
    endMs: PAD_DEFAULTS.endMs,
    chokeGroup: PAD_DEFAULTS.chokeGroup,
    oneShot: PAD_DEFAULTS.oneShot
  };
}

/** The values as they are now, so an undo can put them back exactly. */
export function snapshotPadParameters(pad: Pick<Pad, PadParameter>): Pick<Pad, PadParameter> {
  return {
    gain: pad.gain,
    pan: pad.pan,
    pitch: pad.pitch,
    startMs: pad.startMs,
    endMs: pad.endMs,
    chokeGroup: pad.chokeGroup,
    oneShot: pad.oneShot
  };
}

/**
 * How loud this pad's settings are relative to the loudest the gain field allows
 * (1.5, +3.5 dB). Zero-length is the honest answer for a muted pad, and the pad
 * surface draws nothing at all at that width.
 */
export function getPadLevelPercent(gain: number): number {
  if (!Number.isFinite(gain) || gain <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((gain / 1.5) * 100)));
}

/**
 * Decibels with one decimal, and the sign the reader needs to tell +3 from −3.
 * Whole decibels collapsed nine of the thirty settable gains onto a neighbour's
 * announcement — 0.95 and 1.05 both read "0 dB" — so the tenths stay.
 */
export function formatPadGainDb(gain: number): { muted: boolean; value: string } {
  if (!Number.isFinite(gain) || gain <= 0) return { muted: true, value: "" };
  const db = Math.round(20 * Math.log10(gain) * 10) / 10;
  if (db === 0) return { muted: false, value: "0" };
  const magnitude = Math.abs(db).toFixed(1);
  return { muted: false, value: db > 0 ? `+${magnitude}` : `\u2212${magnitude}` };
}
