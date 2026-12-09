import { en, ja, type Message, type MessageKey, type TranslateParams } from "./messages";

export type Locale = "ja" | "en";
export type LanguagePreference = "auto" | Locale;
export type Translate = (key: MessageKey, params?: TranslateParams) => string;

/** A message key plus its parameters, stored in state and translated on render. */
export type LocalizedMessage = {
  key: MessageKey;
  params?: TranslateParams;
};

const dictionaries: Record<Locale, Record<MessageKey, Message>> = { en, ja };

export function interpolate(template: string, params: TranslateParams): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] === undefined ? match : String(params[name])
  );
}

export function translate(locale: Locale, key: MessageKey, params: TranslateParams = {}): string {
  const message = dictionaries[locale][key] ?? dictionaries.en[key];
  return typeof message === "function" ? message(params) : interpolate(message, params);
}

export function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === "auto" || value === "ja" || value === "en";
}

export function resolveLocale(preference: LanguagePreference, browserLanguage?: string): Locale {
  if (preference === "ja" || preference === "en") return preference;
  const language = browserLanguage ?? (typeof navigator === "undefined" ? undefined : navigator.language);
  return language?.toLowerCase().startsWith("ja") ? "ja" : "en";
}

let activeLocale: Locale = resolveLocale("auto");

export function getActiveLocale(): Locale {
  return activeLocale;
}

export function setActiveLocale(locale: Locale): void {
  activeLocale = locale;
}

/** Translation for non-React code such as services and formatters. */
export function t(key: MessageKey, params?: TranslateParams): string {
  return translate(activeLocale, key, params);
}

/**
 * An error that keeps its message key, so a banner can be re-rendered in the
 * language the user switches to. The message is still filled in at throw time
 * so logs, tests, and unexpected consumers see readable English.
 */
export class LocalizedError extends Error {
  readonly key: MessageKey;
  readonly params?: TranslateParams;

  constructor(key: MessageKey, params?: TranslateParams) {
    super(t(key, params));
    this.name = "LocalizedError";
    this.key = key;
    this.params = params;
  }
}

/** What the error banner stores: re-translatable when a key is known. */
export type AppError = LocalizedMessage | { text: string };

/**
 * Normalizes anything thrown into something the banner can render, and later
 * re-render after a language change. Unexpected errors keep their own text.
 */
export function toAppError(error: unknown, fallback: MessageKey): AppError {
  if (error instanceof LocalizedError) return { key: error.key, params: error.params };
  if (error instanceof Error && error.message) return { text: error.message };
  return { key: fallback };
}
