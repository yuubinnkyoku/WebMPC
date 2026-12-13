/**
 * 16-bit PCM WAV from decoded audio.
 *
 * A microphone recording arrives as whatever the browser's MediaRecorder
 * produced: Opus in WebM on Chrome, AAC in MP4 on Safari. Storing that would put
 * a container in the library that the trim maths, the export data URLs, and the
 * worklet decode path were never checked against. Rendering the samples to WAV
 * means a recording is stored exactly like an imported file, and its length is
 * counted in samples rather than in whatever the container claims.
 */
export type WavInput = {
  channels: readonly Float32Array[];
  sampleRate: number;
};

const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;

export function encodeWav({ channels, sampleRate }: WavInput): Blob {
  const frames = channels[0]?.length ?? 0;
  if (channels.length === 0 || frames === 0) {
    throw new Error("encodeWav: no audio frames");
  }
  const channelCount = channels.length;
  const blockAlign = channelCount * BYTES_PER_SAMPLE;
  const dataSize = frames * blockAlign;
  const buffer = new ArrayBuffer(HEADER_BYTES + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, HEADER_BYTES - 8 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, BYTES_PER_SAMPLE * 8, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = HEADER_BYTES;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channelCount; channel += 1) {
      view.setInt16(offset, toPcm16(channels[channel][frame]), true);
      offset += BYTES_PER_SAMPLE;
    }
  }

  return new Blob([buffer], { type: "audio/wav" });
}

function toPcm16(sample: number): number {
  if (!Number.isFinite(sample)) return 0;
  const clamped = Math.max(-1, Math.min(1, sample));
  return clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
}

function writeAscii(view: DataView, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.charCodeAt(index));
  }
}
