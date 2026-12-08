export type PersistentStorageLike = {
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
};

/**
 * Ask the browser to keep IndexedDB data out of automatic eviction. Local
 * projects are the only copy of the user's work, so the request runs after the
 * first successful write, which is a user gesture. A refusal is not an error:
 * the app keeps working with best-effort storage.
 */
export async function requestPersistentStorage(
  storage: PersistentStorageLike | undefined = typeof navigator === "undefined"
    ? undefined
    : (navigator.storage as PersistentStorageLike | undefined)
): Promise<boolean> {
  if (!storage?.persist) return false;
  try {
    if (storage.persisted && (await storage.persisted())) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}
