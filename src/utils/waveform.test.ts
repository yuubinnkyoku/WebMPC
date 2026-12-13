import { describe, expect, it } from "vitest";
import {
  AUDIBLE_PEAK,
  isAudible,
  peakBuckets,
  peakLevel,
  resamplePeaks,
  scrollEnvelope,
  toDecibels
} from "./waveform";

const ramp = (length: number) => Float32Array.from({ length }, (_, index) => index / length);

describe("waveform peaks", () => {
  it("keeps the loudest sample of every column", () => {
    const channel = Float32Array.from([0, 0.2, -0.8, 0, 0.1, 0.05, 0, -0.3]);
    // Float32 storage rounds 0.2 to 0.2000000029…; the shape is what matters.
    const rounded = peakBuckets([channel], 4).map((value) => Number(value.toFixed(2)));
    expect(rounded).toEqual([0.2, 0.8, 0.1, 0.3]);
  });

  it("counts a hit in one channel even when the other is silent", () => {
    const left = new Float32Array(4);
    const right = Float32Array.from([0, 0, 0.5, 0]);
    expect(peakBuckets([left, right], 2)).toEqual([0, 0.5]);
  });

  it("never asks for more columns than the recording has frames", () => {
    expect(peakBuckets([ramp(3)], 100)).toHaveLength(3);
  });

  it("has no columns for audio that never arrived", () => {
    expect(peakBuckets([], 10)).toEqual([]);
    expect(peakBuckets([new Float32Array(0)], 10)).toEqual([]);
    expect(peakBuckets([ramp(10)], 0)).toEqual([]);
  });

  it("reports the highest absolute sample across channels", () => {
    expect(peakLevel([Float32Array.from([0.1, -0.4]), Float32Array.from([0.2, 0.1])])).toBeCloseTo(0.4);
    expect(peakLevel([])).toBe(0);
  });

  it("keeps a lone hit visible when squeezing a long take into a few columns", () => {
    const peaks = new Array<number>(100).fill(0);
    peaks[50] = 0.9;
    expect(resamplePeaks(peaks, 10)).toContain(0.9);
  });

  it("leaves a waveform that already fits alone", () => {
    expect(resamplePeaks([0.2, 0.4], 10)).toEqual([0.2, 0.4]);
    expect(resamplePeaks([0.2], 0)).toEqual([]);
  });

  it("scrolls one column at a time and holds its width", () => {
    let envelope: number[] = [];
    for (const peak of [0.1, 0.2, 0.3, 0.4]) envelope = scrollEnvelope(envelope, peak, 3);
    expect(envelope).toEqual([0.2, 0.3, 0.4]);
    expect(scrollEnvelope([0.5], 0.1, 0)).toEqual([]);
  });
});

describe("waveform levels", () => {
  it("separates room noise from a signal", () => {
    expect(isAudible(0)).toBe(false);
    expect(isAudible(AUDIBLE_PEAK / 2)).toBe(false);
    expect(isAudible(AUDIBLE_PEAK)).toBe(true);
    expect(isAudible(0.5)).toBe(true);
  });

  it("gives silence a floor instead of minus infinity", () => {
    expect(toDecibels(0)).toBe(-60);
    expect(toDecibels(1)).toBe(0);
    expect(toDecibels(0.5)).toBeCloseTo(-6.02, 1);
    expect(toDecibels(Number.NaN)).toBe(-60);
  });
});
