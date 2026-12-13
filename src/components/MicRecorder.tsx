import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "../i18n/messages";
import { LocalizedError, t, type LocalizedMessage } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { SelectField } from "../m3e/controls";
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
async function saveRecording(recording: Blob, context: SaveContext): Promise<void> {
  const { blob, durationMs } = await decodeMicRecording(recording);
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
  const captureRef = useRef<MicCapture | null>(null);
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
    setPhase({ kind: "finishing" });
    setFailure(undefined);
    const target = targetRef.current;
    try {
      const recording = await capture.stop();
      await saveRecording(recording, {
        projectId,
        pad: target?.pad ?? pad,
        previousSample: target?.previousSample,
        samples,
        onRefresh,
        showNotice
      });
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
      <p className="supporting-text mic-status">{statusText}</p>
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
    </section>
  );
}
