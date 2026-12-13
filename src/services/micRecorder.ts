import { LocalizedError } from "../i18n/translate";
import type { MicPermission } from "../utils/micInputs";
import { peakBuckets, peakLevel } from "../utils/waveform";
import { encodeWav } from "../utils/wav";

export type MicCapture = {
  /** Ends the capture and hands back the bytes the browser recorded. */
  stop: () => Promise<Blob>;
  /** Releases the microphone without producing a file. */
  release: () => void;
  /**
   * The live input, for a level meter.
   *
   * Read-only by intent: the panel may analyse it, and `stop`/`release` are
   * still the only ways to let go of the microphone.
   */
  stream: MediaStream;
};

/**
 * Audio-only containers in the order Chrome, Firefox and Safari produce them.
 * The first one the browser admits to supporting is used; an empty list means
 * the browser's own default, which is still a container we can decode.
 */
const MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];

export function isMicCaptureSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined"
  );
}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  return MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

/**
 * Opens the microphone with the switches a sampler needs left alone.
 *
 * Echo cancellation, noise suppression and auto gain are off on purpose: they
 * subtract exactly the sustained noise a hi-hat or a room hit is made of, and
 * they ride the level of a drum take between its loud and quiet strokes.
 */
async function openStream(deviceId?: string): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false
    }
  });
}

/** What the browser currently says about this origin's microphone. */
export async function micPermissionState(): Promise<MicPermission> {
  // `PermissionName` in the DOM typings predates the microphone, and Safari has
  // no entry for it at all, so the query is read structurally and every miss
  // means "unknown" rather than "denied".
  const status = await queryPermission();
  return toMicPermission(status?.state);
}

type PermissionStatusLike = {
  readonly state?: string;
  addEventListener?: (type: "change", listener: () => void) => void;
  removeEventListener?: (type: "change", listener: () => void) => void;
};

async function queryPermission(): Promise<PermissionStatusLike | undefined> {
  const permissions = (navigator as Navigator & {
    permissions?: { query?: (descriptor: { name: string }) => Promise<PermissionStatusLike> };
  }).permissions;
  if (typeof permissions?.query !== "function") return undefined;
  try {
    return await permissions.query({ name: "microphone" });
  } catch {
    return undefined;
  }
}

function toMicPermission(state: string | undefined): MicPermission {
  return state === "granted" || state === "denied" || state === "prompt" ? state : "unknown";
}

/**
 * Follows this origin's microphone permission until the returned function runs.
 *
 * The answer changes while the panel is simply sitting there: a user can allow
 * the microphone from the address bar's icon. Without following it the picker
 * keeps offering only "System default" — the browser hides every device name
 * until the origin holds permission — and the hint keeps asking for a permission
 * that already exists.
 */
export async function watchMicPermission(onChange: (state: MicPermission) => void): Promise<() => void> {
  const status = await queryPermission();
  const read = () => onChange(toMicPermission(status?.state));
  read();
  const listener = () => read();
  status?.addEventListener?.("change", listener);
  return () => status?.removeEventListener?.("change", listener);
}

/**
 * Asks for microphone permission by opening the input once, then releasing it.
 *
 * The picker needs this: until the origin holds permission the browser hides
 * every device name, so "which microphone" cannot be answered without asking.
 * The stream is closed immediately, because a permission question must not
 * leave the operating system's recording indicator on.
 */
export async function requestMicPermission(): Promise<void> {
  const stream = await openStream();
  stopTracks(stream);
}

/** Opens the microphone and starts recording, keeping the switches as opened. */
export async function startMicCapture(deviceId?: string): Promise<MicCapture> {
  const stream = await openStream(deviceId);

  const mimeType = pickMimeType();
  let recorder: MediaRecorder;
  try {
    recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  } catch (error) {
    stopTracks(stream);
    throw error;
  }

  const chunks: Blob[] = [];
  const finished = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onerror = () => {
      stopTracks(stream);
      reject(new LocalizedError("error.mic.failed"));
    };
    recorder.onstop = () => {
      stopTracks(stream);
      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" });
      if (blob.size === 0) {
        reject(new LocalizedError("error.mic.failed"));
        return;
      }
      resolve(blob);
    };
  });

  recorder.start(250);

  // A capture that is released instead of stopped — the panel went away, or the
  // user never pressed stop — produces no consumer for this promise. Marking the
  // rejection as observed keeps a released take from surfacing as an unhandled
  // rejection while `stop()` still hands the same rejection to its caller.
  void finished.catch(() => undefined);

  return {
    stop: () => {
      if (recorder.state !== "inactive") recorder.stop();
      return finished;
    },
    release: () => {
      if (recorder.state !== "inactive") recorder.stop();
      stopTracks(stream);
    },
    stream
  };
}

/**
 * Turns what the recorder produced into the WAV the rest of the app stores.
 *
 * Decoding happens in an `OfflineAudioContext` so the recording works before the
 * user has started the playback engine, and so the recorded length comes from
 * the decoded audio instead of from a container header.
 *
 * The decoded peaks come back with it: the panel draws the take it just filed,
 * so "did anything arrive?" is answered by the same bytes that were saved rather
 * than by a meter that could disagree with them.
 */
export type DecodedRecording = {
  blob: Blob;
  durationMs: number;
  /** One peak per column, ready to draw. */
  peaks: number[];
  peak: number;
};

/**
 * Columns kept for a finished take.
 *
 * The widest place it is drawn is the settings drawer at 3 px per column, which
 * is under 200 columns; the extra headroom keeps the shape if the strip is ever
 * drawn larger, and 320 numbers per take cost nothing next to the audio.
 */
const PEAK_COLUMNS = 320;

export async function decodeMicRecording(recording: Blob): Promise<DecodedRecording> {
  if (typeof OfflineAudioContext === "undefined") {
    throw new LocalizedError("error.mic.unsupported");
  }
  let buffer: AudioBuffer;
  try {
    buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await recording.arrayBuffer());
  } catch {
    throw new LocalizedError("error.mic.failed");
  }
  if (!Number.isFinite(buffer.duration) || buffer.duration <= 0) {
    throw new LocalizedError("error.mic.empty");
  }
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
  return {
    blob: encodeWav({ channels, sampleRate: buffer.sampleRate }),
    durationMs: Math.round(buffer.duration * 1000),
    peaks: peakBuckets(channels, PEAK_COLUMNS),
    peak: peakLevel(channels)
  };
}

function stopTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    track.stop();
  }
}
