import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DATA_CHANNEL_NAME, subscribeDataChanged } from "./crossTab";
import { createProject, db, getPads, getProject, patchPad, updateProjectDetails } from "./storage";

async function resetDatabase(): Promise<void> {
  await db.delete();
  await db.open();
}

let channels: BroadcastChannel[] = [];

function otherTab(): BroadcastChannel {
  const channel = new BroadcastChannel(DATA_CHANNEL_NAME);
  channels.push(channel);
  return channel;
}

describe("cross-tab data changes", () => {
  beforeEach(resetDatabase);
  afterEach(() => {
    channels.forEach((channel) => channel.close());
    channels = [];
  });

  it("announces a committed write on the shared channel", async () => {
    const listener = otherTab();
    const received: unknown[] = [];
    listener.onmessage = (event) => received.push(event.data);

    await createProject("Announced");

    await vi.waitFor(() => expect(received.length).toBeGreaterThan(0));
    expect(received[0]).toMatchObject({ type: "data-changed" });
  });

  it("notifies a listener when another tab writes, and ignores its own write", async () => {
    const heard = vi.fn();
    const unsubscribe = subscribeDataChanged(heard);

    // A write from this tab must not bounce back into this tab's own refresh.
    await createProject("Own write");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(heard).not.toHaveBeenCalled();

    otherTab().postMessage({ type: "data-changed", tabId: "another-tab" });
    await vi.waitFor(() => expect(heard).toHaveBeenCalledTimes(1));

    unsubscribe();
  });

  it("stops listening once unsubscribed", async () => {
    const heard = vi.fn();
    const unsubscribe = subscribeDataChanged(heard);
    unsubscribe();

    otherTab().postMessage({ type: "data-changed", tabId: "another-tab" });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(heard).not.toHaveBeenCalled();
  });

  it("merges a pad patch onto the stored row instead of a stale copy", async () => {
    const project = await createProject("Shared project");
    const pad = (await getPads(project.id)).find((candidate) => candidate.bank === "A" && candidate.padIndex === 0)!;

    // Two tabs, both holding the same pad row.
    await patchPad(pad.id, { gain: 0.8 });
    await patchPad(pad.id, { pan: -0.5 });

    const merged = (await getPads(project.id)).find((candidate) => candidate.id === pad.id)!;
    expect(merged.gain).toBe(0.8);
    expect(merged.pan).toBe(-0.5);
  });

  it("keeps a rename when the other tab later changes only the BPM", async () => {
    const project = await createProject("Kit");

    await updateProjectDetails(project.id, { name: "Renamed by A" });
    await updateProjectDetails(project.id, { bpm: 133 });

    expect(await getProject(project.id)).toMatchObject({ name: "Renamed by A", bpm: 133 });
  });

  it("clears only the field a patch targets", async () => {
    const project = await createProject("Clearing project");
    const pad = (await getPads(project.id)).find((candidate) => candidate.bank === "A" && candidate.padIndex === 0)!;
    await patchPad(pad.id, { gain: 0.4, pitch: 3 });

    await patchPad(pad.id, { sampleId: undefined });

    const cleared = (await getPads(project.id)).find((candidate) => candidate.id === pad.id)!;
    expect(cleared.sampleId).toBeUndefined();
    expect(cleared.gain).toBe(0.4);
    expect(cleared.pitch).toBe(3);
  });
});
