export type StorageReport = {
  /** Bytes the origin is using, as the browser counts them. */
  usage: number;
  /** Bytes the origin may use before writes fail. */
  quota: number;
  /** True when the browser has agreed not to evict this origin under pressure. */
  persisted: boolean;
};

export type StorageEstimator = {
  estimate?: () => Promise<{ usage?: number; quota?: number }>;
  persisted?: () => Promise<boolean>;
};

const toBytes = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;

/**
 * What the browser says about this origin's storage.
 *
 * The app asked for persistent storage and told the user where their work lives,
 * but never showed a single number: a project that had accumulated five orphaned
 * files reported nothing, and a refused `persist()` was indistinguishable from a
 * granted one. Both answers are readable here, and `undefined` means the browser
 * does not report them at all — which is also worth saying out loud.
 */
export async function readStorageReport(
  storage: StorageEstimator | undefined = typeof navigator === "undefined"
    ? undefined
    : (navigator.storage as StorageEstimator | undefined)
): Promise<StorageReport | undefined> {
  if (!storage?.estimate) return undefined;
  try {
    const estimate = await storage.estimate();
    let persisted = false;
    if (storage.persisted) {
      try {
        persisted = (await storage.persisted()) === true;
      } catch {
        persisted = false;
      }
    }
    return {
      usage: toBytes(estimate?.usage),
      quota: toBytes(estimate?.quota),
      persisted
    };
  } catch {
    return undefined;
  }
}
