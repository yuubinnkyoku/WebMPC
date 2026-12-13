import { afterEach, describe, expect, it, vi } from "vitest";
import { createMicMeter } from "./micMeter";

const SAMPLE = 0.25;

class FakeAnalyser {
  fftSize = 0;
  smoothingTimeConstant = 1;
  connected = 0;
  disconnected = false;

  getFloatTimeDomainData(target: Float32Array) {
    target.fill(0);
    target[10] = SAMPLE;
    target[11] = -SAMPLE / 2;
  }

  disconnect() {
    this.disconnected = true;
  }
}

class FakeContext {
  static instances: FakeContext[] = [];
  state = "running";
  closed = false;
  analyser = new FakeAnalyser();
  source = { connect: () => undefined, disconnect: () => undefined };

  constructor() {
    FakeContext.instances.push(this);
  }

  createMediaStreamSource() {
    return this.source;
  }

  createAnalyser() {
    return this.analyser;
  }

  close() {
    this.closed = true;
    return Promise.resolve();
  }

  resume() {
    return Promise.resolve();
  }
}

const stream = {} as MediaStream;

afterEach(() => {
  vi.unstubAllGlobals();
  FakeContext.instances = [];
});

describe("microphone meter", () => {
  it("has nothing to read when the browser has no audio context", () => {
    vi.stubGlobal("AudioContext", undefined);
    expect(createMicMeter(stream)).toBeUndefined();
  });

  it("reads the loudest sample in the newest window", () => {
    vi.stubGlobal("AudioContext", FakeContext);
    const meter = createMicMeter(stream);
    expect(meter?.read()).toBeCloseTo(SAMPLE);
  });

  it("closes its own context once and then reads silence", () => {
    vi.stubGlobal("AudioContext", FakeContext);
    const meter = createMicMeter(stream);
    const context = FakeContext.instances[0];
    meter?.close();
    expect(context.closed).toBe(true);
    expect(context.analyser.disconnected).toBe(true);
    // A closed meter must not keep drawing: panes can outlive the take by a tick.
    expect(meter?.read()).toBe(0);
    meter?.close();
    expect(FakeContext.instances).toHaveLength(1);
  });

  it("resumes a context the browser started suspended", () => {
    class SuspendedContext extends FakeContext {
      state = "suspended";
      resumed = false;
      resume() {
        this.resumed = true;
        return Promise.resolve();
      }
    }
    vi.stubGlobal("AudioContext", SuspendedContext);
    createMicMeter(stream);
    expect((FakeContext.instances[0] as SuspendedContext).resumed).toBe(true);
  });

  it("returns nothing rather than failing the take when the stream is refused", () => {
    class BrokenContext extends FakeContext {
      createMediaStreamSource(): never {
        throw new Error("no source");
      }
    }
    vi.stubGlobal("AudioContext", BrokenContext);
    expect(createMicMeter(stream)).toBeUndefined();
  });
});
