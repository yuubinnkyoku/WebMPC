import { isLanguagePreference, type LanguagePreference } from "../i18n/translate";

export type UserSettings = {
  masterGain: number;
  language: LanguagePreference;
  /**
   * The microphone the user picked for recording. Absent means the browser's
   * default input, which is also what a first-time user has.
   */
  micDeviceId?: string;
};

export const defaultUserSettings: UserSettings = {
  masterGain: 0.9,
  language: "auto"
};

export function normalizeMasterGain(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return defaultUserSettings.masterGain;
  return Math.max(0, Math.min(1, value));
}

export function normalizeLanguage(value: unknown): LanguagePreference {
  return isLanguagePreference(value) ? value : defaultUserSettings.language;
}

/**
 * Device ids are opaque strings that Chrome hashes per origin, so they are kept
 * exactly as the browser reported them. An empty id is not a choice: that is
 * what `enumerateDevices` returns before permission, and remembering it would
 * look like a selected microphone that does not exist.
 */
export function normalizeMicDeviceId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.trim().length > 0 ? value : undefined;
}

export function normalizeUserSettings(value: unknown): UserSettings {
  if (!isRecord(value)) return defaultUserSettings;
  const micDeviceId = normalizeMicDeviceId(value.micDeviceId);
  return {
    masterGain: normalizeMasterGain(value.masterGain),
    language: normalizeLanguage(value.language),
    ...(micDeviceId ? { micDeviceId } : {})
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
