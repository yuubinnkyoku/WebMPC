import { getActiveLocale, t } from "../i18n/translate";

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[unitIndex]}`;
}

export function formatDurationMs(durationMs?: number): string {
  if (!durationMs || durationMs < 0) return t("format.unknownDuration");
  const totalSeconds = durationMs / 1000;
  if (totalSeconds < 60) return `${totalSeconds.toFixed(2)}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function formatTimestamp(timestamp: number | undefined, fallback?: string): string {
  if (timestamp === undefined || !Number.isFinite(timestamp) || timestamp < 0) {
    return fallback ?? t("format.unknownTime");
  }
  return new Date(timestamp).toLocaleString(localeTag());
}

/** Compact date for dense rows such as the project list: no time component. */
export function formatShortDate(timestamp: number | undefined, fallback?: string): string {
  if (timestamp === undefined || !Number.isFinite(timestamp) || timestamp < 0) {
    return fallback ?? t("format.unknownTime");
  }
  return new Date(timestamp).toLocaleDateString(localeTag());
}

export function formatTimeOfDay(timestamp: number | undefined, fallback?: string): string {
  if (timestamp === undefined || !Number.isFinite(timestamp) || timestamp < 0) {
    return fallback ?? t("format.unknownTime");
  }
  return new Date(timestamp).toLocaleTimeString(localeTag());
}

function localeTag(): string {
  if (getActiveLocale() === "ja") return "ja-JP";
  // Respect the browser's English variant (en-GB dates are day-first); only a
  // non-English browser with the app forced to English falls back to en-US.
  const preferred = typeof navigator === "undefined" ? "" : navigator.language;
  return preferred.toLowerCase().startsWith("en") ? preferred : "en-US";
}
