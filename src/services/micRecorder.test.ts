import { afterEach, describe, expect, it, vi } from "vitest";
import { isMicCaptureSupported, micPermissionState, startMicCapture, watchMicPermission } from "./micRecorder";

// Node reports a rejected promise nobody handled on this event; the app is what
// must never let one through, so the test listens where the runtime does.
const nodeProcess = (
  globalThis as unknown as {
    process: {
      on: (event: "unhandledRejection", listener: (reason: unknown) => void) => void;
      off: (event: "unhandledRejection", listener: (reason: unknown) => void) => void;
    };
  }
).process;

class FakeTrack {
  stopped = false;
  stop() {
    this.stopped = true;
  }
}

class FakeStream {
  readonly audio = new FakeTrack();
  getTracks() {
    return [this.audio];
  }
}

class FakeRecorder {
  static instances: FakeRecorder[] = [];
  static isTypeSupported = () => true;
  state = "inactive";
  mimeType = "audio/webm";
  ondataavailable?: (event: { data: Blob }) => void;
  onerror?: () => void;
  onstop?: () => void;

  constructor() {
    FakeRecorder.instances.push(this);
  }

  start() {
    this.state = "recording";
  }

  stop() {
    this.state = "inactive";
    this.onstop?.();
  }
}

function stubMedia(stream: FakeStream) {
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async () => stream }
  });
}

class FakePermissionStatus {
  state = "prompt";
  readonly listeners = new Set<() => void>();
  addEventListener(_type: "change", listener: () => void) {
    this.listeners.add(listener);
  }
  removeEventListener(_type: "change", listener: () => void) {
    this.listeners.delete(listener);
  }
  settle(state: string) {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
}

function stubPermission(status: FakePermissionStatus) {
  Object.defineProperty(navigator, "permissions", {
    configurable: true,
    value: { query: async () => status }
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeRecorder.instances = [];
  Reflect.deleteProperty(navigator, "mediaDevices");
  Reflect.deleteProperty(navigator, "permissions");
});

describe("microphone capture", () => {
  it("reports support only when the browser can both open and record an input", () => {
    expect(isMicCaptureSupported()).toBe(false);

    stubMedia(new FakeStream());

    expect(isMicCaptureSupported()).toBe(true);
  });

  it("hands back the recorded bytes and releases the microphone on stop", async () => {
    const stream = new FakeStream();
    stubMedia(stream);
    const capture = await startMicCapture();
    const recorder = FakeRecorder.instances.at(-1)!;

    recorder.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" }) });
    const blob = await capture.stop();

    expect(blob.size).toBe(3);
    expect(recorder.state).toBe("inactive");
    expect(stream.audio.stopped).toBe(true);
  });

  it("does not raise an unhandled rejection when a take is released unsaved", async () => {
    const stream = new FakeStream();
    stubMedia(stream);
    const capture = await startMicCapture();
    const unhandled: unknown[] = [];
    const collect = (reason: unknown) => unhandled.push(reason);
    nodeProcess.on("unhandledRejection", collect);

    // Releasing without a consumer is what the panel does when it goes away:
    // the recorder still produces an empty blob, and the promise nobody awaits
    // must not surface as an app-level error.
    capture.release();
    await new Promise((resolve) => setTimeout(resolve, 25));
    nodeProcess.off("unhandledRejection", collect);

    expect(unhandled).toHaveLength(0);
    expect(stream.audio.stopped).toBe(true);
  });
});

describe("microphone permission", () => {
  it("says what the browser reports and nothing more when there is no answer", async () => {
    expect(await micPermissionState()).toBe("unknown");

    const status = new FakePermissionStatus();
    stubPermission(status);
    expect(await micPermissionState()).toBe("prompt");

    status.state = "granted";
    expect(await micPermissionState()).toBe("granted");
  });

  it("reports a permission granted from the address bar without the panel asking", async () => {
    const status = new FakePermissionStatus();
    stubPermission(status);
    const seen: string[] = [];

    const unsubscribe = await watchMicPermission((state) => seen.push(state));
    status.settle("granted");
    unsubscribe();
    status.settle("denied");

    expect(seen).toEqual(["prompt", "granted"]);
  });
});
