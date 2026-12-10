import { afterEach, describe, expect, it, vi } from "vitest";
import { LocalizedError, resolveLocale, setActiveLocale, toAppError, translate } from "./translate";

afterEach(() => {
  setActiveLocale(resolveLocale("auto", "en-US"));
});

describe("LocalizedError", () => {
  it("keeps its key and parameters", () => {
    const error = new LocalizedError("error.audio.sampleMissing", { name: "kick.wav" });

    expect(error.key).toBe("error.audio.sampleMissing");
    expect(error.params).toEqual({ name: "kick.wav" });
    expect(error.name).toBe("LocalizedError");
  });

  it("fills the message in at throw time so logs stay readable", () => {
    setActiveLocale("ja");
    const japanese = new LocalizedError("error.bundle.invalidJson");

    setActiveLocale("en");
    const english = new LocalizedError("error.bundle.invalidJson");

    expect(japanese.message).toBe(translate("ja", "error.bundle.invalidJson"));
    expect(english.message).toBe(translate("en", "error.bundle.invalidJson"));
    expect(japanese.message).not.toBe(english.message);
  });
});

describe("toAppError", () => {
  it("keeps a localized error translatable instead of freezing its text", () => {
    const descriptor = toAppError(new LocalizedError("error.bundle.invalidJson"), "error.project.import");

    expect(descriptor).toEqual({ key: "error.bundle.invalidJson", params: undefined });
    // The banner renders the descriptor, so a language switch re-renders it.
    const rendered = "key" in descriptor ? translate("ja", descriptor.key) : descriptor.text;
    expect(rendered).toBe(translate("ja", "error.bundle.invalidJson"));
  });

  it("names the failed action instead of forwarding the browser's English text", () => {
    // A DOMException message like "The number of hardware contexts … maximum
    // bound" reached a Japanese banner. The caller's key says what failed; the
    // raw text goes to the console for debugging.
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(toAppError(new Error("boom"), "error.app.init")).toEqual({ key: "error.app.init" });
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it("uses the caller's fallback key for non-errors", () => {
    expect(toAppError("nope", "error.app.init")).toEqual({ key: "error.app.init" });
    expect(toAppError(undefined, "error.app.init")).toEqual({ key: "error.app.init" });
    expect(toAppError(new Error(""), "error.app.init")).toEqual({ key: "error.app.init" });
  });
});
