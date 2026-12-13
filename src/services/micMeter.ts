import { peakLevel } from "../utils/waveform";

/**
 * Reads the level of a live microphone so the panel can draw it.
 *
 * The meter owns its own `AudioContext`, opened with the take and closed with
 * it. It cannot borrow the playback engine: the microphone has to be recordable
 * before the engine is started, and the engine's context only exists after
 * "Start audio". Nothing is created at module load — the record button is the
 * user gesture that opens it.
 *
 * Metering is a visual aid, never a prerequisite. If the browser refuses the
 * extra context, `createMicMeter` returns nothing and the recording still runs.
 */
export type MicMeter = {
  /** Loudest absolute sample in the newest window, 0..1. */
  read: () => number;
  /** Closes the context and lets go of the stream. Safe to call twice. */
  close: () => void;
};

const FFT_SIZE = 1024;

export function createMicMeter(stream: MediaStream): MicMeter | undefined {
  if (typeof AudioContext === "undefined") return undefined;
  let context: AudioContext;
  let source: MediaStreamAudioSourceNode;
  let analyser: AnalyserNode;
  try {
    context = new AudioContext();
    source = context.createMediaStreamSource(stream);
    analyser = context.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    // No averaging: the waveform is drawn, not heard, and a smoothed meter hides
    // the first 200 ms of a take — exactly the part a worried user is watching.
    analyser.smoothingTimeConstant = 0;
    source.connect(analyser);
  } catch {
    return undefined;
  }
  // A context created outside a gesture starts suspended. The take itself
  // already started with a gesture, so this usually needs no wait; the meter
  // simply reads zero until it resumes, which is honest for a muted input.
  if (context.state === "suspended") void context.resume().catch(() => undefined);
  const buffer = new Float32Array(FFT_SIZE);
  let closed = false;
  return {
    read: () => {
      if (closed) return 0;
      analyser.getFloatTimeDomainData(buffer);
      return peakLevel([buffer]);
    },
    close: () => {
      if (closed) return;
      closed = true;
      try {
        source.disconnect();
        analyser.disconnect();
      } catch {
        // A disconnected node is already gone; there is nothing to report.
      }
      void context.close().catch(() => undefined);
    }
  };
}
