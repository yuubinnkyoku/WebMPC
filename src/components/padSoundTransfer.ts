import { toAppError } from "../i18n/translate";
import { patchPad } from "../services/storage";
import { useAppStore } from "../store/useAppStore";
import type { Pad, Sample } from "../types/models";
import { formatPadSoundLabel, packPadSound, resolvePadSound } from "../utils/padSound";

/**
 * Copying a pad's sound is a session action, not a document: the clipboard
 * lives in the store and is gone on reload, like a DAW's.
 */
export function copyPadSound(pad: Pad): void {
  const { setPadClipboard, showNotice } = useAppStore.getState();
  const label = formatPadSoundLabel(pad);
  setPadClipboard({ sound: packPadSound(pad), label });
  showNotice({ key: "snackbar.padSoundCopied", params: { pad: label } });
}

/**
 * Writes the copied sample and its seven parameters onto the target pad in one
 * trip, so a sound can be moved without transcribing six numbers and a sample
 * name from a drawer that covers the grid it is copying from.
 */
export async function pastePadSound(target: Pad, samples: Sample[], onRefresh: () => void | Promise<void>): Promise<void> {
  const { padClipboard, showNotice, setError } = useAppStore.getState();
  if (!padClipboard) return;
  const sound = resolvePadSound(padClipboard.sound, new Set(samples.map((sample) => sample.id)));
  // `undefined` has to be written explicitly, not omitted: a merge that leaves
  // the key out keeps the sample the paste was supposed to replace, so pasting
  // an empty pad onto a full one did nothing.
  const patch = { ...sound, sampleId: sound.sampleId };
  const before = { ...packPadSound(target), sampleId: target.sampleId };
  try {
    await patchPad(target.id, patch);
    await onRefresh();
    showNotice({
      key: "snackbar.padSoundPasted",
      params: { source: padClipboard.label, target: formatPadSoundLabel(target) },
      action: { kind: "undoPadPaste", padId: target.id, patch: before }
    });
  } catch (error) {
    setError(toAppError(error, "error.pad.update"));
  }
}
