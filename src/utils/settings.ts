import { isLanguagePreference, type LanguagePreference } from "../i18n/translate";

export type UserSettings = {
  masterGain: number;
  language: LanguagePreference;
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

export function normalizeUserSettings(value: unknown): UserSettings {
  if (!isRecord(value)) return defaultUserSettings;
  return {
    masterGain: normalizeMasterGain(value.masterGain),
    language: normalizeLanguage(value.language)
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
