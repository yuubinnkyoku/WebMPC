/* global AudioWorkletProcessor, registerProcessor, sampleRate */

class WebMpcSampleProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Map();
    this.voices = [];
    this.frameCount = 0;
    this.port.onmessage = (event) => this.handleMessage(event.data);
  }

  handleMessage(message) {
    if (message.type === "loadSample") {
      this.samples.set(message.sampleId, {
        projectId: message.projectId,
        channels: message.channels,
        sampleRate: message.sampleRate,
        length: message.channels[0]?.length ?? 0
      });
      return;
    }

    if (message.type === "unloadSample") {
      this.samples.delete(message.sampleId);
      this.stopVoices((voice) => voice.sampleId === message.sampleId);
      return;
    }

    if (message.type === "unloadProject") {
      for (const [sampleId, sample] of this.samples.entries()) {
        if (sample.projectId === message.projectId) {
          this.samples.delete(sampleId);
        }
      }
      this.stopVoices((voice) => voice.projectId === message.projectId);
      return;
    }

    if (message.type === "trigger") {
      const sample = this.samples.get(message.sampleId);
      if (!sample || sample.length === 0) return;
      const delayFrames = Math.max(0, Math.round((message.delaySeconds ?? 0) * sampleRate));
      const scheduledStartFrame = this.frameCount + delayFrames;
      const gateFrames =
        typeof message.gateSeconds === "number" && message.gateSeconds > 0
          ? Math.max(1, Math.round(message.gateSeconds * sampleRate))
          : undefined;
      const scheduledStopFrame = gateFrames === undefined ? undefined : scheduledStartFrame + gateFrames;
      const startFrame = Math.max(0, Math.floor(((message.startMs ?? 0) / 1000) * sample.sampleRate));
      const endFrame = message.endMs === undefined ? sample.length : Math.min(sample.length, Math.floor((message.endMs / 1000) * sample.sampleRate));
      if (endFrame <= startFrame) return;
      if (message.chokeGroup) {
        for (const voice of this.voices) {
          if (voice.chokeGroup !== message.chokeGroup) continue;
          if (voice.scheduledStartFrame > scheduledStartFrame) continue;
          const stopFrame = Math.min(voice.scheduledStopFrame ?? Infinity, scheduledStartFrame);
          if (stopFrame <= this.frameCount) {
            voice.stopping = true;
            voice.releaseAge = 0;
          } else {
            voice.scheduledStopFrame = Math.max(this.frameCount, stopFrame);
          }
        }
      }
      this.voices.push({
        scheduled: message.scheduled === true,
        padId: message.padId,
        sampleId: message.sampleId,
        projectId: sample.projectId,
        sample,
        position: startFrame,
        startFrame,
        endFrame,
        gain: message.gain ?? 1,
        pan: Math.max(-1, Math.min(1, message.pan ?? 0)),
        step: (sample.sampleRate / sampleRate) * Math.pow(2, (message.pitch ?? 0) / 12),
        age: 0,
        stopping: false,
        releaseAge: 0,
        chokeGroup: message.chokeGroup,
        scheduledStartFrame,
        scheduledStopFrame
      });
      return;
    }

    if (message.type === "stopPad") {
      const delayFrames = Math.max(0, Math.round((message.delaySeconds ?? 0) * sampleRate));
      const stopFrame = this.frameCount + delayFrames;
      for (const voice of this.voices) {
        if (voice.padId !== message.padId) continue;
        voice.scheduledStopFrame = Math.max(this.frameCount, Math.min(voice.scheduledStopFrame ?? Infinity, stopFrame));
      }
      return;
    }

    if (message.type === "stopAll") {
      // A voice that has not reached its first frame yet is dropped rather than
      // released: a release ramp starting on frame zero renders one full-gain
      // sample and then a click.
      this.voices = this.voices.filter((voice) => voice.scheduledStartFrame <= this.frameCount);
      this.stopVoices(() => true);
    }

    if (message.type === "cancelScheduled") {
      // The transport queues a lookahead window 100 ms wide. Stopping used to
      // release only gated voices, so pressing stop still played the next hit.
      // Queued-but-unstarted voices are discarded; a voice that is already
      // sounding is released only when asked, because a tempo change reuses it.
      const releaseSounding = message.releaseSounding !== false;
      this.voices = this.voices.filter((voice) => {
        if (!voice.scheduled) return true;
        if (voice.scheduledStartFrame > this.frameCount) return false;
        if (releaseSounding) {
          voice.stopping = true;
          voice.releaseAge = 0;
        }
        return true;
      });
    }
  }

  stopVoices(predicate) {
    for (const voice of this.voices) {
      if (predicate(voice)) {
        voice.stopping = true;
        voice.releaseAge = 0;
      }
    }
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    const left = output[0];
    const right = output[1] ?? output[0];
    left.fill(0);
    if (right !== left) right.fill(0);

    const blockStart = this.frameCount;
    const blockEnd = blockStart + left.length;
    const remaining = [];
    for (const voice of this.voices) {
      if (voice.scheduledStartFrame >= blockEnd && !voice.stopping) {
        remaining.push(voice);
        continue;
      }
      const leftSource = voice.sample.channels[0];
      const rightSource = voice.sample.channels[1] ?? leftSource;
      const totalOutputFrames = (voice.endFrame - voice.startFrame) / voice.step;
      const fadeFrames = Math.max(1, Math.min(384, Math.floor(totalOutputFrames / 2)));
      const releaseFrames = 384;
      const leftGain = voice.gain * (voice.pan <= 0 ? 1 : 1 - voice.pan);
      const rightGain = voice.gain * (voice.pan >= 0 ? 1 : 1 + voice.pan);

      for (let frame = 0; frame < left.length; frame += 1) {
        const absoluteFrame = blockStart + frame;
        if (absoluteFrame < voice.scheduledStartFrame) continue;
        if (voice.position >= voice.endFrame) break;
        if (voice.stopping && voice.releaseAge >= releaseFrames) break;
        if (!voice.stopping && voice.scheduledStopFrame !== undefined && absoluteFrame >= voice.scheduledStopFrame) {
          voice.stopping = true;
        }
        const sourceIndex = Math.floor(voice.position);
        const fraction = voice.position - sourceIndex;
        const nextIndex = Math.min(sourceIndex + 1, voice.endFrame - 1);
        const leftSample = interpolate(leftSource[sourceIndex] ?? 0, leftSource[nextIndex] ?? 0, fraction);
        const rightSample = interpolate(rightSource[sourceIndex] ?? 0, rightSource[nextIndex] ?? 0, fraction);
        const outputFramesLeft = (voice.endFrame - voice.position) / voice.step;
        const fadeIn = Math.min(1, voice.age / fadeFrames);
        const fadeOut = Math.min(1, outputFramesLeft / fadeFrames);
        const release = voice.stopping ? Math.max(0, 1 - voice.releaseAge / releaseFrames) : 1;
        const fade = Math.max(0, Math.min(fadeIn, fadeOut, release));
        left[frame] += leftSample * leftGain * fade;
        right[frame] += rightSample * rightGain * fade;
        voice.position += voice.step;
        voice.age += 1;
        if (voice.stopping) voice.releaseAge += 1;
      }

      if (voice.position < voice.endFrame && (!voice.stopping || voice.releaseAge < releaseFrames)) remaining.push(voice);
    }
    this.voices = remaining;
    this.frameCount = blockEnd;
    return true;
  }
}

function interpolate(a, b, amount) {
  return a + (b - a) * amount;
}

registerProcessor("webmpc-sample-processor", WebMpcSampleProcessor);
