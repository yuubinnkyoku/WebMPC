import { setActiveLocale } from "../i18n/translate";

// Keep unit tests deterministic regardless of the host locale. The navigator
// stub also covers modules that are re-imported after vi.resetModules().
if (typeof navigator === "object") {
  Object.defineProperty(navigator, "language", { value: "en-US", configurable: true });
}
setActiveLocale("en");
