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
