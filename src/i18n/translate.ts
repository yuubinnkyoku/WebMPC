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
 * IndexedDB reports a full disk as a DOMException whose message is browser
 * English. That message explains nothing the user can act on, so the known
 * storage failures get their own copy. Anything else keeps its own text.
 */
function storageFailureKey(error: unknown): MessageKey | undefined {
  if (!error || typeof error !== "object") return undefined;
  const { name, code, message } = error as { name?: unknown; code?: unknown; message?: unknown };
  if (name === "QuotaExceededError" || code === 22) return "error.storage.quota";
  // Dexie names its own refusals; a raw "Dexie.MissingAPIError" or the browser's
  // "denied permission to access the database" never explained anything.
  if (name === "MissingAPIError") return "error.storage.unavailable";
  if (name === "DatabaseBlockedError" || name === "VersionError") return "error.storage.blocked";
  const text = typeof message === "string" ? message : "";
  if (/denied permission|not allowed to access the database|indexedDB API missing/i.test(text)) {
    return "error.storage.unavailable";
  }
  return undefined;
}

/**
 * Normalizes anything thrown into something the banner can render, and later
 * re-render after a language change. Unexpected errors keep their own text.
 */
export function toAppError(error: unknown, fallback: MessageKey): AppError {
  if (error instanceof LocalizedError) return { key: error.key, params: error.params };
  const storageKey = storageFailureKey(error);
  if (storageKey) return { key: storageKey };
  // The browser's own message is English and names internals ("The number of
  // hardware contexts … maximum bound", "must be resumed … after a user
  // gesture"), so a Japanese user got an English banner. The caller's key says
  // which action failed, in the active language; the raw text stays in the
  // console for debugging.
  if (error instanceof Error) console.error(error);
  return { key: fallback };
}
