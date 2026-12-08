import { t } from "../i18n/translate";
import type { Pad, Sample } from "../types/models";
import { formatSampleName } from "./sampleLoadMessage";

export function formatPadSampleLabel(sample?: Sample): string {
  return sample ? formatSampleName(sample.name) : t("pad.sample.empty");
}

export function formatPadMidiLabel(pad: Pick<Pad, "midiNote">): string {
  return pad.midiNote !== undefined ? t("pad.midi.number", { note: pad.midiNote }) : t("pad.midi.none");
}

export function formatPadAriaLabel(pad: Pick<Pad, "bank" | "padIndex" | "midiNote">, sample?: Sample, shortcut?: string): string {
  return t("pad.aria", {
    pad: `${pad.bank}${pad.padIndex + 1}`,
    sample: formatPadSampleLabel(sample),
    midi: formatPadMidiLabel(pad),
    shortcut: shortcut ?? ""
  });
}
