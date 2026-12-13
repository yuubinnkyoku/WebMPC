import { useCallback, useEffect, useRef, useState } from "react";
import type { MessageKey } from "../i18n/messages";
import { LocalizedError, t, type LocalizedMessage } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { SelectField } from "../m3e/controls";
import { createMicMeter, type MicMeter } from "../services/micMeter";
import {
  decodeMicRecording,
  isMicCaptureSupported,
  micPermissionState,
  requestMicPermission,
  startMicCapture,
  watchMicPermission,
  type MicCapture
} from "../services/micRecorder";
import { assignSampleToPad, intakeSampleFile } from "../services/sampleIntake";
import { useAppStore, type NoticeAction } from "../store/useAppStore";
import type { Pad, Sample } from "../types/models";
import { formatDurationMs } from "../utils/format";
import {
  audioInputs,
  isMissingDeviceError,
  micErrorKey,
  micOpenErrorKey,
  MIC_LIMIT_MS,
  MIC_MIN_MS,
  nextMicSampleNumber,
  planMicStart,
  shouldAskForMicPermission,
  type InputDevice,
  type MicPermission
} from "../utils/micInputs";
import { isAudible } from "../utils/waveform";
import { MicWaveform } from "./MicWaveform";
import { buildImportNotice } from "./sampleImportNotice";

type Props = {
  projectId: string;
  pad: Pad;
  samples: Sample[];
  onRefresh: () => Promise<void>;
};

type Phase =
  | { kind: "idle" }
  | { kind: "asking" }
  | { kind: "starting" }
  | { kind: "recording"; startedAt: number }
  | { kind: "finishing" };

type SaveContext = {
  projectId: string;
  pad: Pad;
  /** The pad's sample when the take started, so the undo points at the right one. */
  previousSample?: Sample;
  samples: Sample[];
  onRefresh: () => Promise<void>;
  showNotice: (notice: LocalizedMessage & { action?: NoticeAction }) => void;
};

/** What a take ended up being, for the strip that proves it was captured. */
type SavedTake = {
  name: string;
  pad: string;
  durationMs: number;
  peaks: number[];
  peak: number;
};

/**
 * One recording in, one assigned pad out.
 *
 * The three doors that add a sample (file picker, drop, microphone) have to end
 * in the same place, so this uses the same intake and the same notice decision
 * as the other two. The only thing it owns is turning audio into a file. It
 * throws rather than reporting, because where the sentence belongs depends on
 * the caller: the panel shows it under the button, an unmounted panel has only
 * the app banner left.
 */
async function saveRecording(recording: Blob, context: SaveContext): Promise<SavedTake> {
  const { blob, durationMs, peaks, peak } = await decodeMicRecording(recording);
  if (durationMs < MIC_MIN_MS) throw new LocalizedError("error.mic.tooShort");
  const base = t("mic.sampleBase");
  const index = nextMicSampleNumber(
    context.samples.map((sample) => sample.name),
    base
  );
  const file = new File([blob], `${base} ${index}.wav`, { type: "audio/wav" });
  const result = await intakeSampleFile(context.projectId, file);
  if (result.kind === "rejected") throw new LocalizedError("error.mic.failed");
  const { trimAdjusted } = await assignSampleToPad(context.pad, result.sample);
  await context.onRefresh();
  const notice = buildImportNotice({
    accepted: [result.sample],
    reused: result.reused ? 1 : 0,
    trimAdjusted,
    pad: context.pad,
    previousSampleId: context.pad.sampleId,
    previousSampleName: context.previousSample?.name,
    previousTrim: { startMs: context.pad.startMs, endMs: context.pad.endMs }
  });
  if (notice) context.showNotice(notice);
  return {
    name: file.name,
    pad: `${context.pad.bank}${context.pad.padIndex + 1}`,
    durationMs,
    peaks,
    peak
  };
}

async function readInputs(): Promise<InputDevice[]> {
  const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
  if (!media?.enumerateDevices) return [];
  try {
    const devices = await media.enumerateDevices();
    return devices.map(({ deviceId, label, kind }) => ({ deviceId, label, kind }));
  } catch {
    return [];
  }
}

/**
 * Records the microphone into the selected pad.
 *
 * It lives next to the import buttons because it produces the same thing they
 * do. The device is chosen here and remembered: a sampler on a desktop usually
 * has a built-in array and an interface, and picking between them on every take
 * is not a choice anyone wants to repeat.
 */
export function MicRecorder({ projectId, pad, samples, onRefresh }: Props) {
  const tText = useT();
  const savedDeviceId = useAppStore((state) => state.settings.micDeviceId);
  const setMicDeviceId = useAppStore((state) => state.setMicDeviceId);
  const showNotice = useAppStore((state) => state.showNotice);
  const [devices, setDevices] = useState<InputDevice[]>([]);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [elapsedMs, setElapsedMs] = useState(0);
  const [stoppedAtLimit, setStoppedAtLimit] = useState(false);
  // A request the browser is still working on looks the same whether it is
  // about to resolve or is waiting behind a prompt nobody can see.
  const [slowRequest, setSlowRequest] = useState(false);
  // The drawer covers the app banner, so a failure from the panel is said in
  // the panel: the message appears under the button that could not work.
  const [failure, setFailure] = useState<MessageKey | undefined>(undefined);
  // The picker is where a user says which microphone to use, so it is also
  // where the browser should ask. Until permission exists the list can only
  // say "System default", which is not a choice anyone can make.
  const [permission, setPermission] = useState<MicPermission>("unknown");
  const [justGranted, setJustGranted] = useState(false);
  // The meter is the panel's own eyes on the input. It exists only while a take
  // runs: a microphone left open would keep the system's recording light on.
  const [meter, setMeter] = useState<MicMeter | undefined>(undefined);
  const [lastTake, setLastTake] = useState<SavedTake | undefined>(undefined);
  // Silence during a take is the failure a recorder cannot see: the file is
  // valid, the level is zero, and nothing else on screen would say so.
  const [noSignal, setNoSignal] = useState(false);
  const heardRef = useRef(false);
  const startedAtRef = useRef(0);
  const captureRef = useRef<MicCapture | null>(null);
  const meterRef = useRef<MicMeter | undefined>(undefined);
  const askingRef = useRef(false);
  // The pad the take was started for. Stepping to the next pad with the panel's
  // arrows while the microphone runs must not move the recording with it.
  const targetRef = useRef<{ pad: Pad; previousSample?: Sample } | undefined>(undefined);
  const finishingRef = useRef(false);
  const mountedRef = useRef(true);
  const finishRef = useRef<() => Promise<void>>(async () => undefined);
  const supported = isMicCaptureSupported();
  const latest = useRef({ projectId, pad, samples, onRefresh });
  latest.current = { projectId, pad, samples, onRefresh };

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      void readInputs().then((items) => {
        if (!cancelled) setDevices(items);
      });
    };
    refresh();
    const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
    media?.addEventListener?.("devicechange", refresh);
    return () => {
      cancelled = true;
      media?.removeEventListener?.("devicechange", refresh);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let stop: () => void = () => undefined;
    void watchMicPermission((state) => {
      if (cancelled) return;
      setPermission(state);
      // Permission is what makes the names readable, so a grant from anywhere —
      // the picker, the record button, the address bar — re-reads the inputs.
      if (state !== "granted") return;
      void readInputs().then((items) => {
        if (!cancelled) setDevices(items);
      });
    }).then((unsubscribe) => {
      if (cancelled) unsubscribe();
      else stop = unsubscribe;
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  useEffect(() => {
    // The flag is set here, not only in `useRef`, because StrictMode runs this
    // effect's cleanup once at mount and then sets it up again. Leaving it at
    // `false` after that first cleanup made every answer from the browser land
    // on a panel that believed it was gone: the phase stayed at "preparing" and
    // the picker never learned the microphone names.
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      meterRef.current?.close();
      meterRef.current = undefined;
      const capture = captureRef.current;
      captureRef.current = null;
      if (!capture) return;
      // Closing the drawer mid-take used to be a way to lose the recording. The
      // audio is the user's, so it is finished and filed even without the panel.
      void capture
        .stop()
        .then((recording) => {
          const target = targetRef.current;
          return saveRecording(recording, {
            ...latest.current,
            pad: target?.pad ?? latest.current.pad,
            previousSample: target?.previousSample,
            showNotice: useAppStore.getState().showNotice
          });
        })
        .catch((error) => useAppStore.getState().setError({ key: micErrorKey(error) }));
    };
  }, []);

  useEffect(() => {
    if (phase.kind !== "recording") return;
    const id = window.setInterval(() => {
      const elapsed = performance.now() - phase.startedAt;
      setElapsedMs(elapsed);
      if (elapsed >= MIC_LIMIT_MS) {
        window.clearInterval(id);
        setStoppedAtLimit(true);
        void finishRef.current();
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [phase]);

  // Neither opening the picker nor pressing the button says how long the browser
  // may take. When the answer is a permission prompt the user has not noticed,
  // the panel keeps the request alive but stops pretending it is simply slow.
  const pendingRequest = phase.kind === "asking" || phase.kind === "starting";
  useEffect(() => {
    if (!pendingRequest) {
      setSlowRequest(false);
      return;
    }
    const id = window.setTimeout(() => setSlowRequest(true), 8000);
    return () => window.clearTimeout(id);
  }, [pendingRequest]);

  /**
   * Asks for microphone permission from the picker.
   *
   * The question belongs where the choice is: before the origin holds
   * permission the picker has no names to show, so "which microphone" cannot
   * be answered without asking. The stream is released at once so asking never
   * leaves the system's recording light on; the record button keeps its own
   * attempt for anyone who never opens the picker.
   */
  async function askForAccess() {
    if (!supported || phase.kind !== "idle" || askingRef.current) return;
    const namedCount = audioInputs(devices).filter((device) => device.label.length > 0).length;
    if (!shouldAskForMicPermission(permission, namedCount)) return;
    askingRef.current = true;
    setFailure(undefined);
    setJustGranted(false);
    setPhase({ kind: "asking" });
    try {
      await requestMicPermission();
      // The answer is what makes the labels readable, so the list is read again
      // once the browser has stopped asking.
      const items = await readInputs();
      if (!mountedRef.current) return;
      setPermission("granted");
      setJustGranted(true);
      setDevices(items);
    } catch (error) {
      if (!mountedRef.current) return;
      const key = micOpenErrorKey(error);
      // A refusal is remembered: the browser will not ask again, so the panel
      // says where to unblock it instead of failing on every touch.
      if (key === "error.mic.permission") void noteRefusal();
      setFailure(key);
    } finally {
      askingRef.current = false;
      if (mountedRef.current) setPhase({ kind: "idle" });
    }
  }

  /**
   * Records what the browser says after a refused request, instead of assuming.
   *
   * Dismissing the permission prompt and blocking the origin both arrive as
   * `NotAllowedError`, and they need different sentences: one means "ask again",
   * the other means "unblock it from the address bar". Only the browser knows
   * which one happened, so the panel asks it rather than guessing, because a
   * wrong guess leaves the picker permanently unable to ask.
   */
  async function noteRefusal() {
    const state = await micPermissionState();
    if (mountedRef.current) setPermission(state === "denied" ? "denied" : "prompt");
  }

  const attachMeter = useCallback((next?: MicMeter) => {
    meterRef.current?.close();
    meterRef.current = next;
    setMeter(next);
  }, []);

  /**
   * Watches the live level for the one failure a recorder cannot see.
   *
   * A take of silence is still a valid WAV: it is saved, assigned, and looks
   * exactly like a take of a drum hit until it is played. Saying so two seconds
   * in — while the user can still move the microphone — is worth more than a
   * sentence after the fact.
   */
  const handleLevel = useCallback((peak: number) => {
    if (isAudible(peak)) {
      if (heardRef.current) return;
      heardRef.current = true;
      setNoSignal(false);
      return;
    }
    if (heardRef.current) return;
    if (performance.now() - startedAtRef.current >= 2000) setNoSignal(true);
  }, []);

  async function openCapture(deviceId?: string): Promise<MicCapture> {
    try {
      return await startMicCapture(deviceId);
    } catch (error) {
      // A remembered id can stop naming a device (Chrome re-hashes them, or the
      // interface was unplugged). Falling back to the default keeps the take
      // possible and the notice says which microphone was actually opened.
      if (deviceId && isMissingDeviceError(error)) {
        const capture = await startMicCapture();
        setMicDeviceId(undefined);
        showNotice({ key: "mic.fellBack" });
        return capture;
      }
      throw error;
    }
  }

  async function start() {
    if (phase.kind !== "idle" || !supported) return;
    setFailure(undefined);
    setStoppedAtLimit(false);
    setElapsedMs(0);
    setNoSignal(false);
    heardRef.current = false;
    startedAtRef.current = performance.now();
    const plan = planMicStart(devices, savedDeviceId);
    if (plan.forgotSavedDevice) setMicDeviceId(undefined);
    setPhase({ kind: "starting" });
    try {
      const capture = await openCapture(plan.deviceId);
      // The drawer may close while the permission prompt is open; the stream
      // would then stay live with no panel left to stop it.
      if (!mountedRef.current) {
        capture.release();
        return;
      }
      targetRef.current = { pad, previousSample: samples.find((sample) => sample.id === pad.sampleId) };
      captureRef.current = capture;
      attachMeter(createMicMeter(capture.stream));
      setPermission("granted");
      setJustGranted(false);
      setPhase({ kind: "recording", startedAt: performance.now() });
      if (plan.forgotSavedDevice) showNotice({ key: "mic.fellBack" });
      // The permission dialog is what makes labels readable; refresh the list so
      // the picker stops saying "Microphone 1" and starts saying what it is.
      void readInputs().then((items) => {
        if (mountedRef.current) setDevices(items);
      });
    } catch (error) {
      const key = micOpenErrorKey(error);
      setPhase({ kind: "idle" });
      setFailure(key);
      if (key === "error.mic.permission") void noteRefusal();
      void readInputs().then((items) => {
        if (mountedRef.current) setDevices(items);
      });
    }
  }

  async function finish() {
    const capture = captureRef.current;
    if (!capture || finishingRef.current) return;
    finishingRef.current = true;
    captureRef.current = null;
    attachMeter(undefined);
    setPhase({ kind: "finishing" });
    setFailure(undefined);
    const target = targetRef.current;
    try {
      const recording = await capture.stop();
      const saved = await saveRecording(recording, {
        projectId,
        pad: target?.pad ?? pad,
        previousSample: target?.previousSample,
        samples,
        onRefresh,
        showNotice
      });
      if (mountedRef.current) setLastTake(saved);
      // A take that was started on another pad is shown where it went: the
      // panel followed the selection away, and nothing else would say why the
      // pad in front of the user is still empty.
      if (target && (target.pad.bank !== pad.bank || target.pad.padIndex !== pad.padIndex)) {
        const store = useAppStore.getState();
        store.setSelectedBank(target.pad.bank);
        store.setSelectedPadIndex(target.pad.padIndex);
      }
    } catch (error) {
      setFailure(micErrorKey(error));
    } finally {
      finishingRef.current = false;
      if (mountedRef.current) {
        setPhase({ kind: "idle" });
        setElapsedMs(0);
      }
    }
  }

  finishRef.current = finish;

  const inputs = audioInputs(devices);
  const namedCount = inputs.filter((device) => device.label.length > 0).length;
  const recording = phase.kind === "recording";
  // Before the save the live meter has to say it; after the save the take does.
  // The saved peak is the authority: it is the audio the pad will play, while the
  // meter is one reading of a browser that may have refused a second context.
  const silence =
    recording
      ? noSignal
      : phase.kind !== "finishing" && lastTake !== undefined && !isAudible(lastTake.peak);
  const asking = phase.kind === "asking";
  const busy = asking || phase.kind === "starting" || phase.kind === "finishing";
  // The picker stays live while the browser asks: disabling it would close the
  // native menu the user just opened.
  const pickerLocked = recording || phase.kind === "starting" || phase.kind === "finishing";
  const limitSeconds = Math.round(MIC_LIMIT_MS / 1000);
  const options = [
    { value: "", label: tText("mic.defaultDevice") },
    ...inputs.map((device, index) => ({
      value: device.deviceId,
      label: device.label || tText("mic.deviceFallback", { index: index + 1 })
    }))
  ];
  // A saved device that the list no longer names must still be visible, or the
  // picker shows "System default" while the app is about to open something else.
  if (savedDeviceId && !inputs.some((device) => device.deviceId === savedDeviceId)) {
    options.push({ value: savedDeviceId, label: tText("mic.deviceUnknown") });
  }

  let statusText: string;
  if (!supported) statusText = tText("mic.unsupported");
  else if (asking) statusText = tText("mic.asking");
  else if (phase.kind === "starting") statusText = tText("mic.starting");
  else if (phase.kind === "finishing") statusText = tText("mic.converting");
  else if (recording) statusText = tText("mic.elapsed", { seconds: Math.floor(elapsedMs / 1000), limit: limitSeconds });
  else if (stoppedAtLimit) statusText = tText("mic.limitReached", { seconds: limitSeconds });
  else if (justGranted) statusText = tText("mic.ready");
  else statusText = tText("mic.limit", { seconds: limitSeconds });

  // The timer changes ten times a second, so only the phase is announced.
  const announcement = recording
    ? tText("mic.recordingAnnounce")
    : asking
      ? tText("mic.asking")
      : phase.kind === "starting"
        ? tText("mic.starting")
        : phase.kind === "finishing"
          ? tText("mic.converting")
          : "";

  return (
    <section className="mic-recorder" aria-label={tText("mic.title")}>
      <SelectField
        label={tText("mic.device")}
        value={savedDeviceId ?? ""}
        disabled={pickerLocked}
        options={options}
        onOpen={() => void askForAccess()}
        onChange={(value) => {
          setMicDeviceId(value || undefined);
          setJustGranted(false);
          void askForAccess();
        }}
      />
      <div className="button-row">
        <m3e-button
          variant={recording ? "filled" : "outlined"}
          disabled={!supported || busy}
          onClick={() => void (recording ? finish() : start())}
        >
          <m3e-icon slot="icon" name={recording ? "stop" : "mic"}></m3e-icon>
          {recording ? tText("mic.stop") : tText("mic.record")}
        </m3e-button>
      </div>
      {/* A take is invisible, and both questions asked of it — "is it coming
          in?" and "did it really save that?" — are answered by seeing the input
          itself. The live strip is drawn from the open stream; the finished one
          is drawn from the bytes that were filed, so the two cannot disagree. */}
      {recording && meter ? (
        <MicWaveform meter={meter} label={tText("mic.waveformLive")} onLevel={handleLevel} />
      ) : null}
      {!recording && phase.kind !== "finishing" && lastTake ? (
        <>
          <MicWaveform peaks={lastTake.peaks} label={tText("mic.waveformTake", { name: lastTake.name })} />
          <p className="supporting-text mic-take">
            {tText("mic.takeSaved", {
              name: lastTake.name,
              pad: lastTake.pad,
              duration: formatDurationMs(lastTake.durationMs)
            })}
          </p>
        </>
      ) : null}
      <p className="supporting-text mic-status">{statusText}</p>
      {silence ? (
        // Announced when it appears: a screen reader user cannot see the strip
        // flatten, and this is the one moment the take can still be rescued.
        <p className="supporting-text mic-warning" role="status">
          {tText("mic.noSignal")}
        </p>
      ) : null}
      {pendingRequest && slowRequest ? <p className="supporting-text">{tText("mic.waiting")}</p> : null}
      {failure ? (
        <p className="supporting-text mic-error" role="alert">
          {tText(failure)}
        </p>
      ) : null}
      <span className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
      {supported && permission === "denied" && failure !== "error.mic.permission" ? (
        <p className="supporting-text">{tText("mic.blocked")}</p>
      ) : null}
      {supported && permission !== "denied" && namedCount === 0 ? (
        <p className="supporting-text">{tText("mic.permissionHint")}</p>
      ) : null}
      <p className="supporting-text">{tText("mic.hint")}</p>
      {/* Two buttons named after recording sit on one screen. The difference is
          not a detail: one writes pad hits into the pattern, the other files
          audio into a pad. Saying it here is cheaper than a support answer. */}
      <p className="supporting-text">{tText("mic.hintSequence")}</p>
    </section>
  );
}
