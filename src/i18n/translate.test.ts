import { afterEach, describe, expect, it } from "vitest";
import { en, ja, type MessageKey } from "./messages";
import { getActiveLocale, interpolate, resolveLocale, setActiveLocale, t, translate } from "./translate";

const englishKeys = Object.keys(en) as MessageKey[];

afterEach(() => {
  setActiveLocale(resolveLocale("auto", "en-US"));
});

describe("message dictionaries", () => {
  it("covers every English key in Japanese", () => {
    expect(Object.keys(ja).sort()).toEqual(englishKeys.sort());
  });

  it("keeps placeholders in sync between locales", () => {
    for (const key of englishKeys) {
      const english = en[key];
      const japanese = ja[key];
      if (typeof english !== "string" || typeof japanese !== "string") continue;
      expect(placeholders(japanese), key).toEqual(placeholders(english));
    }
  });

  it("has no blank messages", () => {
    for (const key of englishKeys) {
      expect(translate("en", key), key).not.toBe("");
      expect(translate("ja", key), key).not.toBe("");
    }
  });
});

describe("translate", () => {
  it("interpolates named parameters", () => {
    expect(interpolate("Delete {name}", { name: "Kick" })).toBe("Delete Kick");
    expect(interpolate("{count} of {count}", { count: 2 })).toBe("2 of 2");
    expect(interpolate("Keep {missing}", {})).toBe("Keep {missing}");
  });

  it("handles pluralised English copy", () => {
    expect(translate("en", "projects.count", { count: 1 })).toBe("1 project");
    expect(translate("en", "projects.count", { count: 3 })).toBe("3 projects");
    expect(translate("en", "sync.status.loaded", { count: 1 })).toBe("Loaded 1 remote project");
  });

  it("uses Japanese copy for the same key", () => {
    expect(translate("ja", "projects.count", { count: 3 })).toBe("3 件");
    expect(translate("ja", "sequencer.toolbarCounts", { steps: 16, bank: "A", hits: 4 })).toBe(
      "1小節（16分音符） · バンク A · 4 ヒット"
    );
  });

  it("counts steps and hits without repeating the tempo the field already shows", () => {
    // The status line sits under a BPM field, so it must not print the tempo a
    // second time; the app bar chip that did was removed for the same reason.
    expect(translate("ja", "sequencer.toolbarCounts", { steps: 8, bank: "B", hits: 0 })).toBe("8 ステップ · バンク B · 0 ヒット");
    expect(translate("en", "sequencer.toolbarCounts", { steps: 16, bank: "A", hits: 1 })).toBe("1 bar of 16ths · bank A · 1 hit");
  });

  it("switches the module-level locale used by services", () => {
    setActiveLocale("ja");
    expect(getActiveLocale()).toBe("ja");
    expect(t("pad.midi.none")).toBe("MIDI 未設定");
    setActiveLocale("en");
    expect(t("pad.midi.none")).toBe("No MIDI");
  });
});

describe("resolveLocale", () => {
  it("prefers an explicit language", () => {
    expect(resolveLocale("ja", "en-US")).toBe("ja");
    expect(resolveLocale("en", "ja-JP")).toBe("en");
  });

  it("follows the browser language when set to auto", () => {
    expect(resolveLocale("auto", "ja-JP")).toBe("ja");
    expect(resolveLocale("auto", "ja")).toBe("ja");
    expect(resolveLocale("auto", "en-GB")).toBe("en");
    expect(resolveLocale("auto", "")).toBe("en");
  });
});

function placeholders(message: string): string[] {
  return Array.from(message.matchAll(/\{(\w+)\}/g), (match) => match[1]).sort();
}
