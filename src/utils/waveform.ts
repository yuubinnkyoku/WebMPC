/**
 * The maths behind an audio waveform, kept away from the canvas.
 *
 * A recording is invisible, so the panel draws it: a strip that moves while the
 * microphone is arriving, and the same strip still standing after the take is
 * saved. Both shapes are one peak per column — a peak tells a drum hit apart
 * from silence, where an average would flatten both to a line.
 */

/** Loudest absolute sample across the given channels, 0 when there is none. */
export function peakLevel(channels: readonly Float32Array[]): number {
  let peak = 0;
  for (const channel of channels) {
    for (let index = 0; index < channel.length; index += 1) {
      const value = Math.abs(channel[index]);
      if (value > peak) peak = value;
    }
  }
  return peak;
}

/**
 * Reduces audio to one peak per column.
 *
 * A 30 second take is 1.4 million samples per channel; a strip is a few hundred
 * pixels wide. Asking for more columns than there are samples would leave
 * columns that saw no audio at all, so the count is capped by the frame count.
 */
export function peakBuckets(channels: readonly Float32Array[], buckets: number): number[] {
  const frames = channels[0]?.length ?? 0;
  if (frames === 0 || buckets <= 0) return [];
  const columns = Math.min(buckets, frames);
  const peaks = new Array<number>(columns).fill(0);
  const step = frames / columns;
  for (let index = 0; index < columns; index += 1) {
    const start = Math.floor(index * step);
    const end = Math.min(frames, Math.max(start + 1, Math.floor((index + 1) * step)));
    let peak = 0;
    for (const channel of channels) {
      const limit = Math.min(end, channel.length);
      for (let at = start; at < limit; at += 1) {
        const value = Math.abs(channel[at]);
        if (value > peak) peak = value;
      }
    }
    peaks[index] = peak;
  }
  return peaks;
}

/**
 * Squeezes a waveform into the number of columns a canvas can show.
 *
 * Shrinking keeps the loudest sample in each window: a take whose only hit sits
 * in the middle stays visibly a hit instead of averaging away to a straight
 * line. A waveform with fewer columns than asked for is returned untouched, so
 * a short strip never repeats a column to fill space.
 */
export function resamplePeaks(peaks: readonly number[], columns: number): number[] {
  if (columns <= 0) return [];
  if (peaks.length <= columns) return [...peaks];
  const step = peaks.length / columns;
  const out = new Array<number>(columns).fill(0);
  for (let index = 0; index < columns; index += 1) {
    const start = Math.floor(index * step);
    const end = Math.min(peaks.length, Math.max(start + 1, Math.floor((index + 1) * step)));
    let peak = 0;
    for (let at = start; at < end; at += 1) {
      if (peaks[at] > peak) peak = peaks[at];
    }
    out[index] = peak;
  }
  return out;
}

/**
 * One more column on the right, the oldest one dropped on the left.
 *
 * A live meter scrolls like a tape: the newest audio is where the eye already
 * is, and the strip does not jump when the window is resized.
 */
export function scrollEnvelope(envelope: readonly number[], peak: number, width: number): number[] {
  if (width <= 0) return [];
  const kept = envelope.length >= width ? envelope.slice(envelope.length - width + 1) : [...envelope];
  kept.push(peak);
  return kept;
}

/**
 * Whether a level is sound rather than noise floor.
 *
 * −40 dBFS sits under a quiet room and over the hiss of an idle interface, so
 * "nothing is arriving" can be said without waiting for a take to come back
 * silent.
 */
export const AUDIBLE_PEAK = 0.01;

export function isAudible(peak: number): boolean {
  return peak >= AUDIBLE_PEAK;
}

/** Decibels below full scale, floored so silence has a number instead of −∞. */
export function toDecibels(peak: number): number {
  if (!Number.isFinite(peak) || peak <= 0) return -60;
  return Math.max(-60, 20 * Math.log10(Math.min(1, peak)));
}
