import { useEffect, useRef } from "react";
import type { MicMeter } from "../services/micMeter";
import { resamplePeaks, scrollEnvelope } from "../utils/waveform";

const COLUMN_WIDTH = 3;
const MIN_COLUMNS = 8;
const TOP_MARGIN = 2;
/** How often the loudest level since the last report is handed to the panel. */
const REPORT_MS = 250;

type Props = {
  /** Live input while a take runs. Takes precedence over `peaks`. */
  meter?: MicMeter;
  /** Columns of a finished take. */
  peaks?: readonly number[];
  /** What the strip is, for a screen reader. The drawing itself says nothing. */
  label: string;
  /** Loudest level since the previous call, about four times a second. */
  onLevel?: (peak: number) => void;
};

function columnsFor(width: number): number {
  return Math.max(MIN_COLUMNS, Math.floor(width / COLUMN_WIDTH));
}

/**
 * Paints peaks as centred bars, one per column.
 *
 * The colour is the element's own `color`, resolved once per drawing session so
 * the theme decides it without a literal in this file, and so a 60 fps loop does
 * not ask for the computed style 60 times a second. The baseline is drawn even
 * for silence: an empty box and a flat take would otherwise look the same.
 */
function paint(canvas: HTMLCanvasElement, peaks: readonly number[], ink: string): void {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width === 0 || height === 0) return;
  const ratio = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);

  const centre = Math.round(height / 2);
  context.strokeStyle = ink;
  context.globalAlpha = 0.35;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(0, centre + 0.5);
  context.lineTo(width, centre + 0.5);
  context.stroke();
  context.globalAlpha = 1;

  const columns = Math.min(peaks.length, columnsFor(width));
  if (columns < 1) return;
  const bars = resamplePeaks(peaks, columns);
  const slot = width / bars.length;
  const barWidth = Math.max(1, slot - 1);
  const half = height / 2 - TOP_MARGIN;
  context.fillStyle = ink;
  for (let index = 0; index < bars.length; index += 1) {
    const level = Math.min(1, Math.max(0, bars[index]));
    if (level <= 0) continue;
    // A column that heard anything gets at least two pixels, so a quiet take
    // still shows that it arrived instead of looking like a failed one.
    const barHeight = Math.max(2, level * half * 2);
    const x = index * slot + (slot - barWidth) / 2;
    context.fillRect(x, centre - barHeight / 2, barWidth, barHeight);
  }
}

/**
 * Draws a microphone recording: moving while it is arriving, standing still
 * once it is saved.
 *
 * A take is invisible audio, and the two questions asked of it — "is it
 * recording?" and "did it really capture that?" — are both answered by seeing
 * the input. The live strip scrolls from the right like tape and keeps its
 * history, so a single hit stays on screen long enough to be believed.
 */
export function MicWaveform({ meter, peaks, label, onLevel }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // The callback changes identity on every render; the drawing loop must not
  // restart for that.
  const onLevelRef = useRef(onLevel);
  onLevelRef.current = onLevel;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !meter) return;
    let frame = 0;
    let envelope: number[] = [];
    let loudest = 0;
    let reportedAt = 0;
    const ink = getComputedStyle(canvas).color;
    let stopped = false;
    const tick = (now: number) => {
      if (stopped) return;
      const width = canvas.clientWidth;
      const columns = columnsFor(width);
      if (envelope.length === 0) envelope = new Array<number>(columns).fill(0);
      else if (envelope.length !== columns) {
        // The drawer was resized mid-take: keep the newest audio, move it to the
        // new width, and carry on appending.
        const carried = envelope.slice(Math.max(0, envelope.length - columns));
        envelope = [...new Array<number>(columns - carried.length).fill(0), ...carried];
      }
      const peak = meter.read();
      if (peak > loudest) loudest = peak;
      envelope = scrollEnvelope(envelope, peak, columns);
      paint(canvas, envelope, ink);
      if (onLevelRef.current && now - reportedAt >= REPORT_MS) {
        reportedAt = now;
        onLevelRef.current(loudest);
        loudest = 0;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
    };
  }, [meter]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || meter || !peaks) return;
    const draw = () => paint(canvas, peaks, getComputedStyle(canvas).color);
    draw();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [meter, peaks]);

  return <canvas ref={canvasRef} className="mic-waveform" role="img" aria-label={label} />;
}
