import { t } from "../i18n/translate";

export type SampleFailureKind = "load" | "export" | "restore" | "upload";

const failureMessages = {
  load: "error.samples.load",
  export: "error.samples.export",
  restore: "error.samples.restore",
  upload: "error.samples.upload"
} as const;

export function formatSampleLoadFailureMessage(kind: SampleFailureKind, failedSampleNames: string[]): string | undefined {
  const params = sampleFailureParams(failedSampleNames);
  if (!params) return undefined;
  return t(failureMessages[kind], params);
}

/**
 * The counts and names a failure message needs, capped at three names. Shared
 * so a caller that has to raise a LocalizedError names the same samples the
 * visible message would have.
 */
export function sampleFailureParams(failedSampleNames: string[]): { count: number; names: string; remaining: number } | undefined {
  if (failedSampleNames.length === 0) return undefined;
  const count = failedSampleNames.length;
  const visibleNames = failedSampleNames.slice(0, 3).map((name) => formatSampleName(name));
  return { count, names: visibleNames.join(", "), remaining: count - visibleNames.length };
}

export function formatSampleName(name: string): string {
  return name.trim() || t("format.unnamedSample");
}
