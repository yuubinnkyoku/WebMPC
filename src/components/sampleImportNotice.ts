import type { LocalizedMessage } from "../i18n/translate";
import type { NoticeAction } from "../store/useAppStore";
import type { Pad, Sample } from "../types/models";
import { formatSampleName } from "../utils/sampleLoadMessage";

export type ImportOutcome = {
  /** Samples that were read this time, in the order the files arrived. */
  accepted: Sample[];
  /** How many of them were already in the project (same bytes). */
  reused: number;
  /** True when the pad's previous trim did not fit the new file. */
  trimAdjusted: boolean;
  pad?: Pad;
  previousSampleId?: string;
  previousSampleName?: string;
  previousTrim: { startMs: number; endMs?: number };
};

export type ImportNotice = LocalizedMessage & { action?: NoticeAction };

/**
 * What to say after files have been read.
 *
 * The picker and the drop zone both land samples on a pad, and they used to
 * describe the result differently: the picker said "replaced A1's kick" and
 * offered an undo, while a drop said "imported snare.wav" and offered nothing,
 * even though it had just done the same replacement. The decision lives here so
 * the two doors cannot disagree again.
 */
export function buildImportNotice(outcome: ImportOutcome): ImportNotice | undefined {
  const first = outcome.accepted[0];
  if (!first) return undefined;
  const padLabel = outcome.pad ? `${outcome.pad.bank}${outcome.pad.padIndex + 1}` : "";
  const replaced = Boolean(
    outcome.pad && outcome.previousSampleId && outcome.previousSampleId !== first.id
  );
  const action: NoticeAction | undefined =
    replaced && outcome.pad && outcome.previousSampleId
      ? {
          kind: "undoPadPaste",
          padId: outcome.pad.id,
          patch: { sampleId: outcome.previousSampleId, ...outcome.previousTrim }
        }
      : undefined;

  if (outcome.trimAdjusted) {
    return {
      key: "snackbar.sampleImportedTrimAdjusted",
      params: { name: formatSampleName(first.name), end: Math.round(first.durationMs ?? 0) },
      action
    };
  }
  if (replaced && outcome.pad) {
    return {
      key: "snackbar.sampleImportedReplaced",
      params: {
        name: formatSampleName(first.name),
        pad: padLabel,
        previous: formatSampleName(outcome.previousSampleName ?? "")
      },
      action
    };
  }
  if (outcome.accepted.length > 1) {
    return {
      key: "snackbar.samplesImported",
      params: { count: outcome.accepted.length, name: formatSampleName(first.name), pad: padLabel }
    };
  }
  if (outcome.reused === outcome.accepted.length) {
    return { key: "sample.reused", params: { name: formatSampleName(first.name) } };
  }
  return { key: "snackbar.sampleImported", params: { name: formatSampleName(first.name) } };
}
