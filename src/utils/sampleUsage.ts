import type { Pad, Sample } from "../types/models";

export type SampleUsage = {
  sample: Sample;
  /** `A1`, `B7`… every pad that points at this sample, in bank then index order. */
  padLabels: string[];
};

/**
 * Which pads play which sample.
 *
 * The panel used to name only the sample of the selected pad, so a file that no
 * pad pointed at was invisible: it stayed in the database, appeared in the
 * assignment list under a duplicate name, and could not be deleted. Sorting the
 * labels makes the inventory stable while the selection moves.
 */
export function getSampleUsage(samples: Sample[], pads: Pad[]): SampleUsage[] {
  const bySample = new Map<string, string[]>();
  for (const pad of pads) {
    if (!pad.sampleId) continue;
    const labels = bySample.get(pad.sampleId);
    const label = `${pad.bank}${pad.padIndex + 1}`;
    if (labels) labels.push(label);
    else bySample.set(pad.sampleId, [label]);
  }
  return samples
    .map((sample) => ({
      sample,
      padLabels: (bySample.get(sample.id) ?? []).slice().sort((left, right) => left.localeCompare(right))
    }))
    .sort((left, right) => left.sample.name.localeCompare(right.sample.name) || left.sample.id.localeCompare(right.sample.id));
}

export type SampleLibrarySummary = {
  count: number;
  bytes: number;
  unusedCount: number;
  unusedBytes: number;
};

/**
 * Totals for the inventory summary. Bytes are the stored file sizes, which is
 * what the browser is holding, not the decoded length.
 */
export function summarizeSampleLibrary(usages: SampleUsage[]): SampleLibrarySummary {
  return usages.reduce<SampleLibrarySummary>(
    (total, usage) => {
      const size = usage.sample.size;
      total.count += 1;
      total.bytes += size;
      if (usage.padLabels.length === 0) {
        total.unusedCount += 1;
        total.unusedBytes += size;
      }
      return total;
    },
    { count: 0, bytes: 0, unusedCount: 0, unusedBytes: 0 }
  );
}
