import { t } from "../i18n/translate";

export type SampleFailureKind = "load" | "export" | "restore" | "upload";

const failureMessages = {
  load: "error.samples.load",
  export: "error.samples.export",
  restore: "error.samples.restore",
  upload: "error.samples.upload"
} as const;

export function formatSampleLoadFailureMessage(kind: SampleFailureKind, failedSampleNames: string[]): string | undefined {
  if (failedSampleNames.length === 0) return undefined;
  const count = failedSampleNames.length;
  const visibleNames = failedSampleNames.slice(0, 3).map((name) => formatSampleName(name));
  return t(failureMessages[kind], {
    count,
    names: visibleNames.join(", "),
    remaining: count - visibleNames.length
  });
}

export function formatSampleName(name: string): string {
  return name.trim() || t("format.unnamedSample");
}
