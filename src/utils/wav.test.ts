import { describe, expect, it } from "vitest";
import { encodeWav } from "./wav";

async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

function ascii(view: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...view.slice(start, start + length));
}

function int16At(view: Uint8Array, offset: number): number {
  return new DataView(view.buffer, view.byteOffset, view.byteLength).getInt16(offset, true);
}

describe("encodeWav", () => {
  it("writes the header a 16-bit PCM reader expects", async () => {
    const wav = await bytesOf(encodeWav({ channels: [new Float32Array([0, 0])], sampleRate: 44100 }));
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);

    expect(ascii(wav, 0, 4)).toBe("RIFF");
    expect(ascii(wav, 8, 4)).toBe("WAVE");
    expect(ascii(wav, 12, 4)).toBe("fmt ");
    expect(ascii(wav, 36, 4)).toBe("data");
    expect(view.getUint32(4, true)).toBe(wav.byteLength - 8);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(28, true)).toBe(88200);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(4);
    expect(wav.byteLength).toBe(48);
    expect(wav.byteLength % 2).toBe(0);
  });

  it("interleaves stereo frames without swapping the channels", async () => {
    const wav = await bytesOf(
      encodeWav({ channels: [new Float32Array([0.5, -0.5]), new Float32Array([-1, 1])], sampleRate: 48000 })
    );

    expect(int16At(wav, 44)).toBe(16384);
    expect(int16At(wav, 46)).toBe(-32768);
    expect(int16At(wav, 48)).toBe(-16384);
    expect(int16At(wav, 50)).toBe(32767);
    expect(new DataView(wav.buffer).getUint16(22, true)).toBe(2);
  });

  it("clamps out-of-range samples and renders NaN as silence", async () => {
    const wav = await bytesOf(
      encodeWav({ channels: [new Float32Array([2, -2, Number.NaN, Number.POSITIVE_INFINITY])], sampleRate: 44100 })
    );

    expect(int16At(wav, 44)).toBe(32767);
    expect(int16At(wav, 46)).toBe(-32768);
    expect(int16At(wav, 48)).toBe(0);
    expect(int16At(wav, 50)).toBe(0);
  });

  it("reports the length a decoder will read back", async () => {
    const frames = 1000;
    const wav = await bytesOf(
      encodeWav({ channels: [new Float32Array(frames)], sampleRate: 44100 })
    );
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);

    expect(view.getUint32(40, true)).toBe(frames * 2);
    expect((wav.byteLength - 44) / 2 / 44100).toBeCloseTo(frames / 44100, 6);
  });

  it("refuses to write a container with no audio in it", () => {
    expect(() => encodeWav({ channels: [], sampleRate: 44100 })).toThrow();
    expect(() => encodeWav({ channels: [new Float32Array(0)], sampleRate: 44100 })).toThrow();
  });
});
