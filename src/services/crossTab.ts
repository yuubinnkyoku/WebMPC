/**
 * Two tabs share one IndexedDB database. Without a signal, a tab keeps
 * rendering rows that the other tab already changed or deleted, and its next
 * whole-row write used to put the stale copy back. Writers announce; readers
 * refresh.
 *
 * BroadcastChannel is same-origin. Each tab stamps its own id on the message so
 * it can ignore its own write: the tab that wrote already refreshed itself, and
 * a self-refresh on every sequencer hit would re-read the whole project while
 * the transport runs. Old browsers without BroadcastChannel skip the cross-tab
 * refresh; nothing else depends on it.
 */
export const DATA_CHANNEL_NAME = "webmpc:data-changed";

type DataChange = { type: "data-changed"; tabId: string };

function randomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2);
}

const TAB_ID = randomId();

function openChannel(): BroadcastChannel | undefined {
  if (typeof BroadcastChannel === "undefined") return undefined;
  try {
    return new BroadcastChannel(DATA_CHANNEL_NAME);
  } catch {
    return undefined;
  }
}

let sender: BroadcastChannel | null | undefined;

/** Announce a committed write to the other tabs. Cheap enough for every write. */
export function notifyDataChanged(): void {
  if (sender === undefined) sender = openChannel() ?? null;
  if (!sender) return;
  const message: DataChange = { type: "data-changed", tabId: TAB_ID };
  sender.postMessage(message);
}

/** Run `listener` when another tab commits a write. Returns the unsubscribe. */
export function subscribeDataChanged(listener: () => void): () => void {
  const channel = openChannel();
  if (!channel) return () => {};
  const handler = (event: MessageEvent<DataChange>) => {
    const message = event.data;
    if (message?.type !== "data-changed" || message.tabId === TAB_ID) return;
    listener();
  };
  channel.addEventListener("message", handler);
  return () => {
    channel.removeEventListener("message", handler);
    channel.close();
  };
}
