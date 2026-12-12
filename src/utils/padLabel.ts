import { t } from "../i18n/translate";
import type { Pad, Sample } from "../types/models";
import { formatPadGainDb, PAD_DEFAULTS } from "./padDefaults";
import { formatSampleName } from "./sampleLoadMessage";

export function formatPadSampleLabel(sample?: Sample): string {
  return sample ? formatSampleName(sample.name) : t("pad.sample.empty");
}

export function formatPadMidiLabel(pad: Pick<Pad, "midiNote">): string {
  return pad.midiNote !== undefined ? t("pad.midi.number", { note: pad.midiNote }) : t("pad.midi.none");
}

/** The level a sighted user reads off the pad's bar and corner tag. */
export function formatPadLevelLabel(gain?: number): string {
  if (gain === undefined || gain === PAD_DEFAULTS.gain) return "";
  const formatted = formatPadGainDb(gain);
  return formatted.muted ? t("pad.gainMuted") : t("pad.gainDb", { value: formatted.value });
}

export function formatPadAriaLabel(
  pad: Pick<Pad, "bank" | "padIndex" | "midiNote"> & { gain?: number },
  sample?: Sample,
  shortcut?: string
): string {
  return t("pad.aria", {
    pad: `${pad.bank}${pad.padIndex + 1}`,
    sample: formatPadSampleLabel(sample),
    midi: formatPadMidiLabel(pad),
    shortcut: shortcut ?? "",
    // A pad turned down to silence used to read exactly like a full-scale one.
    // A pad with no sample has no level to report: "−6 dB" over an empty pad was
    // a reading of a leftover setting the user could not see anywhere else.
    level: sample ? formatPadLevelLabel(pad.gain) : ""
  });
}
