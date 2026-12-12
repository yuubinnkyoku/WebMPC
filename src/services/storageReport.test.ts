import { describe, expect, it } from "vitest";
import { readStorageReport } from "./storageReport";

describe("readStorageReport", () => {
  it("reports usage, quota and persisted state", async () => {
    const report = await readStorageReport({
      estimate: async () => ({ usage: 1234.6, quota: 9000 }),
      persisted: async () => true
    });
    expect(report).toEqual({ usage: 1235, quota: 9000, persisted: true });
  });

  it("treats a refused persist request as not persisted", async () => {
    const report = await readStorageReport({
      estimate: async () => ({ usage: 10, quota: 20 }),
      persisted: async () => false
    });
    expect(report?.persisted).toBe(false);
  });

  it("survives a persisted() that throws", async () => {
    const report = await readStorageReport({
      estimate: async () => ({ usage: 10, quota: 20 }),
      persisted: async () => {
        throw new Error("blocked");
      }
    });
    expect(report).toEqual({ usage: 10, quota: 20, persisted: false });
  });

  it("returns undefined when the browser does not estimate storage", async () => {
    await expect(readStorageReport({})).resolves.toBeUndefined();
    await expect(readStorageReport(undefined)).resolves.toBeUndefined();
  });

  it("returns undefined when the estimate rejects", async () => {
    await expect(
      readStorageReport({
        estimate: async () => {
          throw new Error("nope");
        }
      })
    ).resolves.toBeUndefined();
  });

  it("clamps nonsense numbers to zero instead of printing NaN", async () => {
    const report = await readStorageReport({
      estimate: async () => ({ usage: Number.NaN, quota: -5 })
    });
    expect(report).toEqual({ usage: 0, quota: 0, persisted: false });
  });
});
