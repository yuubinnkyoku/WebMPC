import type { LocalizedMessage } from "../i18n/translate";

export type SyncConflictDecision = {
  remoteIsNewer: boolean;
  message?: LocalizedMessage;
};

export function decideSyncConflict(localUpdatedAt: number, remoteUpdatedAt?: number): SyncConflictDecision {
  if (!remoteUpdatedAt || remoteUpdatedAt <= localUpdatedAt) {
    return { remoteIsNewer: false };
  }
  return {
    remoteIsNewer: true,
    message: { key: "sync.conflict.remoteNewer" }
  };
}
