import { useEffect } from "react";
import { toAppError } from "../i18n/translate";
import { audioEngine } from "../services/audio";
import { sequencer } from "../services/sequencer";
import { useAppStore } from "../store/useAppStore";

/**
 * Starting audio and stopping everything, shared by the setup card in the
 * drawer and the app bar. Chrome only allows the context to start from a
 * gesture, so the two surfaces must not drift: whichever the user reaches for,
 * the same start runs.
 */
export function useAudioControl() {
  const masterGain = useAppStore((state) => state.settings.masterGain);
  const setAudio = useAppStore((state) => state.setAudio);
  const setError = useAppStore((state) => state.setError);

  // The browser can suspend the context without asking; follow it instead of
  // showing a stale "ready".
  useEffect(
    () =>
      audioEngine.onStateChange((state) => {
        setAudio(state);
        if (!state.ready) sequencer.stop();
      }),
    [setAudio]
  );

  async function start() {
    try {
      setError(undefined);
      const state = await audioEngine.start();
      audioEngine.setMasterGain(masterGain);
      setAudio(state);
    } catch (error) {
      // Reflect the engine's real state ("blocked") instead of leaving the UI
      // on the previous one.
      setAudio(audioEngine.state);
      setError(toAppError(error, "error.audio.start"));
    }
  }

  function stopAll() {
    sequencer.stop();
    sequencer.setRecording(false);
    audioEngine.stopAll();
  }

  return { start, stopAll };
}
