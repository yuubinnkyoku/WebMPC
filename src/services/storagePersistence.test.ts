import { describe, expect, it, vi } from "vitest";
import { requestPersistentStorage } from "./storagePersistence";

describe("requestPersistentStorage", () => {
  it("reports an existing grant without asking again", async () => {
    const persist = vi.fn(async () => true);
    const storage = { persisted: vi.fn(async () => true), persist };
    await expect(requestPersistentStorage(storage)).resolves.toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it("asks once when the origin is not persisted yet", async () => {
    const persist = vi.fn(async () => true);
    const storage = { persisted: vi.fn(async () => false), persist };
    await expect(requestPersistentStorage(storage)).resolves.toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it("returns false when the browser refuses", async () => {
    const storage = { persisted: async () => false, persist: async () => false };
    await expect(requestPersistentStorage(storage)).resolves.toBe(false);
  });

  it("returns false when the Storage API is unavailable", async () => {
    await expect(requestPersistentStorage(undefined)).resolves.toBe(false);
    await expect(requestPersistentStorage({})).resolves.toBe(false);
  });

  it("treats a throwing browser as best-effort", async () => {
    const storage = {
      persisted: async () => false,
      persist: async () => {
        throw new Error("denied");
      }
    };
    await expect(requestPersistentStorage(storage)).resolves.toBe(false);
  });
});
