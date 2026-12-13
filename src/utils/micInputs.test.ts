import { describe, expect, it } from "vitest";
import { LocalizedError } from "../i18n/translate";
import {
  audioInputs,
  isMissingDeviceError,
  micErrorKey,
  micOpenErrorKey,
  nextMicSampleNumber,
  planMicStart,
  shouldAskForMicPermission,
  type InputDevice
} from "./micInputs";

function device(deviceId: string, label: string, kind = "audioinput"): InputDevice {
  return { deviceId, label, kind };
}

describe("microphone inputs", () => {
  it("keeps audio inputs the user can pick and drops the rest", () => {
    const devices = [
      device("mic-a", "USB Microphone"),
      device("cam", "Front camera", "videoinput"),
      device("", "", "audioinput"),
      device("mic-b", "Headset"),
      device("speaker", "Speakers", "audiooutput")
    ];

    expect(audioInputs(devices).map((item) => item.deviceId)).toEqual(["mic-a", "mic-b"]);
  });

  it("uses the saved microphone when it is still listed", () => {
    const devices = [device("mic-a", "USB Microphone"), device("mic-b", "Headset")];

    expect(planMicStart(devices, "mic-b")).toEqual({ deviceId: "mic-b", forgotSavedDevice: false });
  });

  it("falls back to the default and forgets a microphone that is gone", () => {
    const devices = [device("mic-a", "USB Microphone")];

    expect(planMicStart(devices, "mic-gone")).toEqual({ forgotSavedDevice: true });
  });

  it("keeps the saved microphone across the empty list before permission", () => {
    const unnamed = [device("", "")];

    expect(planMicStart(unnamed, "mic-a")).toEqual({ deviceId: "mic-a", forgotSavedDevice: false });
    expect(planMicStart([], "mic-a")).toEqual({ deviceId: "mic-a", forgotSavedDevice: false });
  });

  it("asks for the default when nothing was saved", () => {
    expect(planMicStart([device("mic-a", "USB Microphone")])).toEqual({ forgotSavedDevice: false });
  });

  it("numbers recordings after the highest one already in the library", () => {
    expect(nextMicSampleNumber([], "マイク")).toBe(1);
    expect(nextMicSampleNumber(["マイク 1.wav", "マイク 2.wav"], "マイク")).toBe(3);
    expect(nextMicSampleNumber(["kick.wav", "マイク 7.wav", "snare.wav"], "マイク")).toBe(8);
    expect(nextMicSampleNumber(["マイク 9.wav"], "マイク")).toBe(10);
  });

  it("does not count a name that only looks similar", () => {
    expect(nextMicSampleNumber(["マイク 4 copy.wav", "マイク4.wav", "マイク 4.wav"], "マイク")).toBe(5);
    expect(nextMicSampleNumber(["Mic 3.wav"], "マイク")).toBe(1);
  });

  it("names the failure the user can act on", () => {
    expect(micErrorKey({ name: "NotAllowedError" })).toBe("error.mic.permission");
    expect(micErrorKey({ name: "NotFoundError" })).toBe("error.mic.notFound");
    expect(micErrorKey({ name: "NotReadableError" })).toBe("error.mic.busy");
    expect(micErrorKey({ name: "OverconstrainedError" })).toBe("error.mic.deviceMissing");
    expect(micErrorKey({ name: "SecurityError" })).toBe("error.mic.insecure");
    expect(micErrorKey(new Error("decoder gave up"))).toBe("error.mic.failed");
    expect(micErrorKey(new LocalizedError("error.mic.tooShort"))).toBe("error.mic.tooShort");
    expect(micErrorKey(undefined)).toBe("error.mic.failed");
  });

  it("asks from the picker only while the names are hidden", () => {
    expect(shouldAskForMicPermission("prompt", 0)).toBe(true);
    expect(shouldAskForMicPermission("unknown", 0)).toBe(true);
    expect(shouldAskForMicPermission("prompt", 2)).toBe(false);
    expect(shouldAskForMicPermission("unknown", 1)).toBe(false);
  });

  it("does not ask an origin that already answered", () => {
    expect(shouldAskForMicPermission("granted", 0)).toBe(false);
    expect(shouldAskForMicPermission("denied", 0)).toBe(false);
  });

  it("does not call a failed permission question a lost recording", () => {
    expect(micOpenErrorKey({ name: "NotSupportedError" })).toBe("error.mic.openFailed");
    expect(micOpenErrorKey(new Error("gum gave up"))).toBe("error.mic.openFailed");
    expect(micOpenErrorKey({ name: "NotAllowedError" })).toBe("error.mic.permission");
    expect(micOpenErrorKey(new LocalizedError("error.mic.unsupported"))).toBe("error.mic.unsupported");
  });

  it("treats a vanished device as something to re-plan, not as a broken microphone", () => {
    expect(isMissingDeviceError({ name: "OverconstrainedError" })).toBe(true);
    expect(isMissingDeviceError({ name: "NotFoundError" })).toBe(true);
    expect(isMissingDeviceError({ name: "NotAllowedError" })).toBe(false);
  });
});
