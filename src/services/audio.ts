import type { LocalizedMessage } from "../i18n/translate";
import { LocalizedError } from "../i18n/translate";
import type { Pad, Sample } from "../types/models";
import { getPlaybackRate, getPlaybackWindow, getRenderedDurationSeconds } from "../utils/playbackWindow";
import { formatSampleName } from "../utils/sampleLoadMessage";
import { getSampleBlob, updateSampleDuration } from "./storage";

type LoadedSample = {
  sample: Sample;
  buffer: AudioBuffer;
};

type FallbackVoice = {
  source: AudioBufferSourceNode;
  gain: GainNode;
  sampleId: string;
  projectId: string;
  stopping: boolean;
  /** Started by the sequencer rather than by a hand, so the transport can drop it. */
  scheduled?: boolean;
  startAt?: number;
};

export type AudioEngineState = {
  ready: boolean;
  usingWorklet: boolean;
  message: LocalizedMessage;
};

export type LoadSamplesResult = {
  loaded: number;
  failed: string[];
};

export type PlayPadOptions = {
  /** AudioContext time to start at. Defaults to "as soon as possible". */
  when?: number;
  /** Stop the voice after this many seconds instead of the whole playback window. */
  gateSeconds?: number;
};

export class AudioEngine {
  private context?: AudioContext;
  private samples = new Map<string, LoadedSample>();
  /** Samples decoding right now; a hit on one of them is not an error. */
  private loadingSamples = new Set<string>();
  private activeProjectId?: string;
  private activeByChokeGroup = new Map<string, FallbackVoice[]>();
  private activeByPad = new Map<string, FallbackVoice[]>();
  private master?: GainNode;
  private workletNode?: AudioWorkletNode;
  private workletSetup?: Promise<void>;
  private stateListeners = new Set<(state: AudioEngineState) => void>();
  private starting = false;
  state: AudioEngineState = { ready: false, usingWorklet: false, message: { key: "audio.status.stopped" } };

  /** Notified when the browser suspends or resumes the context on its own. */
  onStateChange(listener: (state: AudioEngineState) => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  private publishState(patch: Partial<AudioEngineState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.stateListeners) listener(this.state);
  }

  /**
   * The context can stop on its own (device change, OS interruption, long
   * suspension). Without this the app kept claiming readiness and accepted hits
   * that produced no sound while the transport appeared to play.
   */
  private handleContextState = (): void => {
    if (this.starting || !this.context) return;
    if (this.context.state === "running") {
      this.publishState({
        ready: true,
        message: { key: this.workletNode ? "audio.status.worklet" : "audio.status.buffer" }
      });
      return;
    }
    this.publishState({ ready: false, message: { key: "audio.status.interrupted" } });
  };

  async start(): Promise<AudioEngineState> {
    this.starting = true;
    if (!this.context) {
      this.context = new AudioContext();
      this.context.addEventListener("statechange", this.handleContextState);
      this.master = this.context.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.context.destination);
      this.workletSetup = this.tryLoadWorklet();
      await Promise.race([this.workletSetup, delay(700)]);
    }
    if (this.context.state !== "running") {
      await Promise.race([this.context.resume(), delay(400)]);
    }
    // `resume()` can resolve while the context is still suspended (a browser
    // that blocks sound, or a device that never starts). Claiming readiness
    // there made the transport report `playing` with no audio graph.
    const running = this.context.state === "running" || (await this.waitUntilRunning(1_000));
    this.state = {
      ...this.state,
      ready: running,
      message: {
        key: running
          ? this.workletNode
            ? "audio.status.worklet"
            : "audio.status.buffer"
          : "audio.status.blocked"
      }
    };
    this.starting = false;
    if (!running) throw new LocalizedError("error.audio.blocked");
    return this.state;
  }

  /** Resolves true as soon as the context reports `running`, false on timeout. */
  private waitUntilRunning(timeoutMs: number): Promise<boolean> {
    const context = this.context;
    if (!context) return Promise.resolve(false);
    if (context.state === "running") return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      const finish = (value: boolean) => {
        clearTimeout(timer);
        context.removeEventListener("statechange", onChange);
        resolve(value);
      };
      const onChange = () => {
        if (context.state === "running") finish(true);
      };
      const timer = setTimeout(() => finish(context.state === "running"), timeoutMs);
      context.addEventListener("statechange", onChange);
    });
  }

  setMasterGain(value: number): void {
    const gain = Math.max(0, Math.min(1, value));
    if (this.master) {
      this.master.gain.value = gain;
    }
  }

  /** Audio clock in seconds. Returns 0 before the audio engine starts. */
  now(): number {
    return this.context?.currentTime ?? 0;
  }

  async loadSample(sample: Sample): Promise<void> {
    if (!this.context) {
      throw new LocalizedError("error.audio.notStarted");
    }
    this.loadingSamples.add(sample.id);
    try {
      await this.decodeAndStore(sample);
    } finally {
      this.loadingSamples.delete(sample.id);
    }
  }

  private async decodeAndStore(sample: Sample): Promise<void> {
    const context = this.context;
    if (!context) {
      throw new LocalizedError("error.audio.notStarted");
    }
    const blob = await getSampleBlob(sample.id);
    if (!blob) {
      throw new LocalizedError("error.audio.sampleMissing", { name: formatSampleName(sample.name) });
    }
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    await updateSampleDuration(sample.id, Math.round(buffer.duration * 1000));
    if (this.activeProjectId !== sample.projectId) return;
    this.samples.set(sample.id, { sample, buffer });
    this.postSampleToWorklet(sample.id, sample.projectId, buffer);
  }

  async loadProjectSamples(samples: Sample[]): Promise<LoadSamplesResult> {
    if (!this.context) return { loaded: 0, failed: [] };
    const results = await Promise.all(
      samples.map(async (sample) => {
        try {
          await this.loadSample(sample);
          return { sample, loaded: true };
        } catch {
          return { sample, loaded: false };
        }
      })
    );
    return {
      loaded: results.filter((result) => result.loaded).length,
      failed: results.filter((result) => !result.loaded).map(({ sample }) => sample.name)
    };
  }

  async activateProject(projectId: string, samples: Sample[]): Promise<LoadSamplesResult> {
    if (this.activeProjectId !== projectId) {
      const previousProjectId = this.activeProjectId;
      this.activeProjectId = projectId;
      if (previousProjectId) this.unloadProject(previousProjectId);
    }
    const result = await this.loadProjectSamples(samples);
    if (this.activeProjectId !== projectId) this.unloadProject(projectId);
    return result;
  }

  deactivateProject(): void {
    const projectId = this.activeProjectId;
    this.activeProjectId = undefined;
    if (projectId) this.unloadProject(projectId);
  }

  unloadSample(sampleId: string): void {
    this.samples.delete(sampleId);
    this.stopMatchingFallbackVoices((voice) => voice.sampleId === sampleId);
    if (this.workletNode) {
      this.workletNode.port.postMessage({ type: "unloadSample", sampleId });
    }
  }

  /**
   * Drop samples that are no longer in the project. The engine keeps decoded
   * buffers, so a sample deleted in another tab kept sounding until a reload.
   */
  retainSamples(projectId: string, sampleIds: readonly string[]): void {
    const keep = new Set(sampleIds);
    for (const [sampleId, loaded] of [...this.samples.entries()]) {
      if (loaded.sample.projectId === projectId && !keep.has(sampleId)) {
        this.unloadSample(sampleId);
      }
    }
  }

  unloadProject(projectId: string): void {
    if (this.activeProjectId === projectId) this.activeProjectId = undefined;
    for (const [sampleId, loaded] of this.samples.entries()) {
      if (loaded.sample.projectId === projectId) {
        this.samples.delete(sampleId);
      }
    }
    this.stopMatchingFallbackVoices((voice) => voice.projectId === projectId);
    if (this.workletNode) {
      this.workletNode.port.postMessage({ type: "unloadProject", projectId });
    }
  }

  async decodeDurationMs(file: File): Promise<number | undefined> {
    if (!this.context) return undefined;
    try {
      const buffer = await this.context.decodeAudioData(await file.arrayBuffer());
      return Math.round(buffer.duration * 1000);
    } catch {
      return undefined;
    }
  }

  async playPad(pad: Pad, velocity = 1, options: PlayPadOptions = {}): Promise<void> {
    if (!this.context || !this.master) {
      throw new LocalizedError("error.audio.playNotStarted");
    }
    if (!pad.sampleId) {
      return;
    }
    const loaded = this.samples.get(pad.sampleId);
    if (!loaded) {
      throw new LocalizedError(
        this.loadingSamples.has(pad.sampleId) ? "error.audio.sampleLoading" : "error.audio.sampleNotLoaded"
      );
    }

    const startAt = options.when === undefined ? this.context.currentTime : Math.max(options.when, this.context.currentTime);

    if (this.workletNode) {
      this.workletNode.port.postMessage({
        type: "trigger",
        padId: pad.id,
        sampleId: pad.sampleId,
        gain: Math.max(0, Math.min(1.5, pad.gain * velocity)),
        pan: Math.max(-1, Math.min(1, pad.pan)),
        pitch: pad.pitch,
        startMs: pad.startMs,
        endMs: pad.endMs,
        oneShot: pad.oneShot,
        chokeGroup: pad.chokeGroup,
        delaySeconds: Math.max(0, startAt - this.context.currentTime),
        gateSeconds: options.gateSeconds,
        scheduled: options.when !== undefined
      });
      return;
    }

    if (pad.chokeGroup) {
      const active = this.activeByChokeGroup.get(pad.chokeGroup) ?? [];
      active.forEach((voice) => this.stopVoice(voice, startAt));
      this.activeByChokeGroup.set(pad.chokeGroup, []);
    }

    const playbackWindow = getPlaybackWindow(loaded.buffer.duration, pad.startMs, pad.endMs);
    if (!playbackWindow) return;

    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    const panner = this.context.createStereoPanner();
    const playbackRate = getPlaybackRate(pad.pitch);
    const windowSeconds = getRenderedDurationSeconds(playbackWindow.durationSeconds, playbackRate);
    const gateSeconds =
      options.gateSeconds !== undefined && options.gateSeconds > 0
        ? Math.min(options.gateSeconds, windowSeconds)
        : undefined;
    const playSeconds = gateSeconds === undefined ? playbackWindow.durationSeconds : Math.min(playbackWindow.durationSeconds, gateSeconds * playbackRate);
    source.buffer = loaded.buffer;
    source.playbackRate.value = playbackRate;
    gain.gain.value = Math.max(0, Math.min(1.5, pad.gain * velocity));
    panner.pan.value = Math.max(-1, Math.min(1, pad.pan));

    source.connect(gain);
    gain.connect(panner);
    panner.connect(this.master);

    const voice: FallbackVoice = {
      source,
      gain,
      sampleId: loaded.sample.id,
      projectId: loaded.sample.projectId,
      stopping: false,
      scheduled: options.when !== undefined,
      startAt
    };
    source.start(options.when, playbackWindow.startSeconds, playSeconds);
    this.fadeGain(gain, gateSeconds ?? windowSeconds, startAt);
    this.trackPadVoice(pad.id, voice);
    if (pad.chokeGroup) {
      const active = this.activeByChokeGroup.get(pad.chokeGroup) ?? [];
      active.push(voice);
      source.onended = () => {
        if (pad.chokeGroup) {
          const current = this.activeByChokeGroup.get(pad.chokeGroup) ?? [];
          this.activeByChokeGroup.set(pad.chokeGroup, current.filter((item) => item !== voice));
        }
        this.untrackPadVoice(pad.id, voice);
      };
      this.activeByChokeGroup.set(pad.chokeGroup, active);
    } else {
      source.onended = () => this.untrackPadVoice(pad.id, voice);
    }
  }

  stopPad(pad: Pad): void {
    if (this.workletNode) {
      this.workletNode.port.postMessage({ type: "stopPad", padId: pad.id });
      return;
    }
    const active = this.activeByPad.get(pad.id) ?? [];
    active.forEach((voice) => this.stopVoice(voice));
    this.activeByPad.set(pad.id, []);
  }

  stopAll(): void {
    if (this.workletNode) {
      this.workletNode.port.postMessage({ type: "stopAll" });
    }
    for (const active of this.activeByPad.values()) {
      active.forEach((voice) => this.stopVoice(voice));
    }
    this.activeByPad.clear();
    this.activeByChokeGroup.clear();
  }

  /**
   * Drops what the sequencer has queued and not yet started, so pressing stop
   * stops. The transport schedules 100 ms ahead; releasing only the gated voices
   * left the next one-shot hit audible for up to 118 ms after the button, while
   * the playhead had already gone out.
   *
   * `releaseSounding` is false for a tempo change: the step that is sounding keeps
   * ringing, only the queue that was spaced by the old tempo is discarded.
   */
  cancelScheduled(releaseSounding = true): void {
    if (this.workletNode) {
      this.workletNode.port.postMessage({ type: "cancelScheduled", releaseSounding });
      return;
    }
    const now = this.context?.currentTime ?? 0;
    for (const active of this.activeByPad.values()) {
      for (const voice of active) {
        if (!voice.scheduled) continue;
        const pending = voice.startAt !== undefined && voice.startAt > now + 0.001;
        if (releaseSounding || pending) this.stopVoice(voice);
      }
    }
  }

  private fadeGain(gain: GainNode, duration: number, startTime?: number): void {
    if (!this.context) return;
    const now = Math.max(startTime ?? this.context.currentTime, this.context.currentTime);
    const target = gain.gain.value;
    const fade = Math.min(0.008, duration / 2);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, target), now + fade);
    gain.gain.setValueAtTime(Math.max(0.0001, target), now + Math.max(fade, duration - fade));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  }

  private async tryLoadWorklet(): Promise<void> {
    if (!this.context || !("audioWorklet" in this.context)) return;
    try {
      await this.context.audioWorklet.addModule("/sample-worklet.js");
      if (!this.master) return;
      this.workletNode = new AudioWorkletNode(this.context, "webmpc-sample-processor", {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2]
      });
      this.workletNode.connect(this.master);
      this.samples.forEach(({ sample, buffer }, sampleId) => this.postSampleToWorklet(sampleId, sample.projectId, buffer));
      this.state = { ...this.state, usingWorklet: true, message: { key: "audio.status.worklet" } };
    } catch {
      this.workletNode = undefined;
      this.state = { ...this.state, usingWorklet: false };
    }
  }

  private postSampleToWorklet(sampleId: string, projectId: string, buffer: AudioBuffer): void {
    if (!this.workletNode) return;
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => new Float32Array(buffer.getChannelData(index)));
    this.workletNode.port.postMessage(
      {
        type: "loadSample",
        sampleId,
        projectId,
        sampleRate: buffer.sampleRate,
        channels
      },
      channels.map((channel) => channel.buffer)
    );
  }

  private trackPadVoice(padId: string, voice: FallbackVoice): void {
    const active = this.activeByPad.get(padId) ?? [];
    active.push(voice);
    this.activeByPad.set(padId, active);
  }

  private untrackPadVoice(padId: string, voice: FallbackVoice): void {
    const active = this.activeByPad.get(padId) ?? [];
    this.activeByPad.set(padId, active.filter((item) => item !== voice));
  }

  private stopMatchingFallbackVoices(predicate: (voice: FallbackVoice) => boolean): void {
    for (const active of this.activeByPad.values()) {
      active.filter(predicate).forEach((voice) => this.stopVoice(voice));
    }
    this.pruneFallbackVoiceMaps(predicate);
  }

  private pruneFallbackVoiceMaps(predicate: (voice: FallbackVoice) => boolean): void {
    for (const [padId, active] of this.activeByPad.entries()) {
      const remaining = active.filter((voice) => !predicate(voice));
      if (remaining.length > 0) {
        this.activeByPad.set(padId, remaining);
      } else {
        this.activeByPad.delete(padId);
      }
    }
    for (const [chokeGroup, active] of this.activeByChokeGroup.entries()) {
      const remaining = active.filter((voice) => !predicate(voice));
      if (remaining.length > 0) {
        this.activeByChokeGroup.set(chokeGroup, remaining);
      } else {
        this.activeByChokeGroup.delete(chokeGroup);
      }
    }
  }

  private stopVoice(voice: FallbackVoice, when?: number): void {
    if (voice.stopping || !this.context) return;
    voice.stopping = true;
    const now = Math.max(when ?? this.context.currentTime, this.context.currentTime);
    const releaseSeconds = 0.015;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
      voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + releaseSeconds);
      voice.source.stop(now + releaseSeconds);
    } catch {
      // Already stopped sources can throw in some browsers.
    }
  }
}

export const audioEngine = new AudioEngine();

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
