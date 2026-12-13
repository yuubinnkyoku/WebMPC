import type { MessageKey } from "../i18n/messages";
import { LocalizedError } from "../i18n/translate";

/** The parts of `MediaDeviceInfo` this module needs; keeps the logic testable. */
export type InputDevice = {
  deviceId: string;
  label: string;
  kind: string;
};

/**
 * Long enough for a drum hit or a short phrase, short enough that a forgotten
 * recording is still a sample and not a file that fills the quota.
 */
export const MIC_LIMIT_MS = 30_000;

/** Below this the recording is the press of the button, not a sound. */
export const MIC_MIN_MS = 50;

export function audioInputs(devices: readonly InputDevice[]): InputDevice[] {
  return devices.filter((device) => device.kind === "audioinput" && device.deviceId !== "");
}

export type MicStartPlan = {
  /** Device to open, or absent for the browser default. */
  deviceId?: string;
  /** True when the saved device is gone and the preference must be cleared. */
  forgotSavedDevice: boolean;
};

/**
 * Which microphone to open, and whether the remembered one still exists.
 *
 * Before the origin holds microphone permission, Chrome lists one input with an
 * empty id and no label. Reading "your microphone is gone" into that list would
 * throw away a working choice on every fresh session, so a saved id is only
 * abandoned once the browser is naming real devices.
 */
export function planMicStart(devices: readonly InputDevice[], savedDeviceId?: string): MicStartPlan {
  if (!savedDeviceId) return { forgotSavedDevice: false };
  const named = audioInputs(devices).filter((device) => device.label.length > 0);
  if (named.length === 0) return { deviceId: savedDeviceId, forgotSavedDevice: false };
  if (named.some((device) => device.deviceId === savedDeviceId)) {
    return { deviceId: savedDeviceId, forgotSavedDevice: false };
  }
  return { forgotSavedDevice: true };
}

/**
 * The number to put in the next recording's name.
 *
 * The name is stored data, so it follows the language that was active when the
 * recording was made, and the counter keeps "Microphone 1" from appearing twice
 * in a library that already has one.
 */
export function nextMicSampleNumber(names: readonly string[], base: string): number {
  const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escaped} (\\d+)\\.wav$`, "i");
  let highest = 0;
  for (const name of names) {
    const match = pattern.exec(name.trim());
    if (!match) continue;
    const value = Number(match[1]);
    if (Number.isFinite(value) && value > highest) highest = value;
  }
  return highest + 1;
}

const MIC_ERROR_KEYS: Record<string, MessageKey> = {
  NotAllowedError: "error.mic.permission",
  PermissionDeniedError: "error.mic.permission",
  SecurityError: "error.mic.insecure",
  NotFoundError: "error.mic.notFound",
  DevicesNotFoundError: "error.mic.notFound",
  OverconstrainedError: "error.mic.deviceMissing",
  ConstraintNotSatisfiedError: "error.mic.deviceMissing",
  NotReadableError: "error.mic.busy",
  TrackStartError: "error.mic.busy"
};

/** A saved device id that no longer names a device. */
export function isMissingDeviceError(error: unknown): boolean {
  const key = micErrorKey(error);
  return key === "error.mic.deviceMissing" || key === "error.mic.notFound";
}

/**
 * One error, one sentence a user can act on.
 *
 * The DOMException names are not a list anyone should have to read: "the
 * microphone is in use by another app" and "you refused the permission" need
 * different next steps, and both otherwise arrive as `NotReadableError`.
 */
export function micErrorKey(error: unknown): MessageKey {
  if (error instanceof LocalizedError) return error.key;
  const name =
    typeof error === "object" && error !== null && "name" in error
      ? String((error as { name?: unknown }).name ?? "")
      : "";
  return MIC_ERROR_KEYS[name] ?? "error.mic.failed";
}
