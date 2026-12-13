import { describe, expect, it } from "vitest";
import {
  defaultUserSettings,
  normalizeLanguage,
  normalizeMasterGain,
  normalizeMicDeviceId,
  normalizeUserSettings
} from "./settings";

describe("settings utilities", () => {
  it("clamps master gain into the browser-safe range", () => {
    expect(normalizeMasterGain(-1)).toBe(0);
    expect(normalizeMasterGain(0.42)).toBe(0.42);
    expect(normalizeMasterGain(2)).toBe(1);
  });

  it("falls back for invalid master gain values", () => {
    expect(normalizeMasterGain(Number.NaN)).toBe(defaultUserSettings.masterGain);
    expect(normalizeMasterGain("loud")).toBe(defaultUserSettings.masterGain);
  });

  it("accepts only known language preferences", () => {
    expect(normalizeLanguage("ja")).toBe("ja");
    expect(normalizeLanguage("en")).toBe("en");
    expect(normalizeLanguage("auto")).toBe("auto");
    expect(normalizeLanguage("fr")).toBe("auto");
    expect(normalizeLanguage(undefined)).toBe("auto");
  });

  it("normalizes persisted settings payloads", () => {
    expect(normalizeUserSettings({ masterGain: 0.5 })).toEqual({ masterGain: 0.5, language: "auto" });
    expect(normalizeUserSettings({ masterGain: 0.5, language: "ja" })).toEqual({ masterGain: 0.5, language: "ja" });
    expect(normalizeUserSettings({ masterGain: Number.POSITIVE_INFINITY })).toEqual(defaultUserSettings);
    expect(normalizeUserSettings(undefined)).toEqual(defaultUserSettings);
  });

  it("keeps the remembered microphone and drops an empty one", () => {
    expect(normalizeMicDeviceId("mic-abc")).toBe("mic-abc");
    expect(normalizeMicDeviceId("")).toBeUndefined();
    expect(normalizeMicDeviceId("   ")).toBeUndefined();
    expect(normalizeMicDeviceId(42)).toBeUndefined();
    expect(normalizeUserSettings({ masterGain: 0.5, micDeviceId: "mic-abc" })).toEqual({
      masterGain: 0.5,
      language: "auto",
      micDeviceId: "mic-abc"
    });
    expect(normalizeUserSettings({ masterGain: 0.5, micDeviceId: "" })).toEqual({
      masterGain: 0.5,
      language: "auto"
    });
  });
});
