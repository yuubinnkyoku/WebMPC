import { describe, expect, it } from "vitest";
import { importedProjectName, nextAvailableName, normalizeProjectName } from "./projectName";

describe("project name utilities", () => {
  it("trims, falls back, and limits project names", () => {
    expect(normalizeProjectName("  Live set  ")).toBe("Live set");
    expect(normalizeProjectName("   ")).toBe("New kit");
    expect(normalizeProjectName("x".repeat(160))).toHaveLength(120);
  });

  it("keeps imported copies distinguishable", () => {
    expect(nextAvailableName("Kit import", [])).toBe("Kit import");
    expect(nextAvailableName("Kit import", ["Kit import"])).toBe("Kit import 2");
    expect(nextAvailableName("Kit import", ["Kit import", "Kit import 2"])).toBe("Kit import 3");
  });

  it("keeps the import suffix and counter inside the name limit", () => {
    const name = importedProjectName("x".repeat(200), "（読み込み）");
    expect(name.length).toBeLessThanOrEqual(120);
    expect(name.endsWith("（読み込み）")).toBe(true);
    const second = nextAvailableName(name, [name]);
    expect(second.length).toBeLessThanOrEqual(120);
    expect(second.endsWith(" 2")).toBe(true);
  });

  it("leaves room for the suffix inside the name limit", () => {
    const base = "x".repeat(120);
    const name = nextAvailableName(base, [base]);
    expect(name).toHaveLength(120);
    expect(name.endsWith(" 2")).toBe(true);
  });
});
