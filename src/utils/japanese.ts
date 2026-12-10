/**
 * Japanese particles attach directly to the preceding word. A Latin word next to
 * a Japanese particle keeps one space for readability, so the separator depends
 * on the last character of the inserted text, not on the interface language.
 */
const LATIN_OR_DIGIT = /[A-Za-z0-9]/;
const CLOSERS = new Set([")", "]", "}", '"', "'", "）", "」", "』", "】", "〉", "》"]);

export function joinJapanese(text: string, rest: string): string {
  const trimmed = text.trimEnd();
  let index = trimmed.length - 1;
  while (index >= 0 && CLOSERS.has(trimmed[index])) index -= 1;
  const boundary = index >= 0 ? trimmed[index] : "";
  return `${trimmed}${LATIN_OR_DIGIT.test(boundary) ? " " : ""}${rest}`;
}
