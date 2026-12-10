import { useEffect } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { audioEngine } from "../services/audio";
import { sequencer } from "../services/sequencer";
import { useAppStore } from "../store/useAppStore";
import { PanelHeader } from "./PanelHeader";

type Props = {
  /** Filled only when starting audio is the next step; restarting is secondary. */
  primary?: boolean;
};

export function AudioSetupButton({ primary = true }: Props) {
  const t = useT();
  const audio = useAppStore((state) => state.audio);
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
      // Reflect the engine's real state ("blocked") instead of leaving the card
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

  return (
    <m3e-card variant="outlined" className="panel audio-panel">
      <PanelHeader title={t("audio.title")} subtitle={t(audio.message.key, audio.message.params)} status>
        <m3e-button variant={primary ? "filled" : "tonal"} onClick={() => void start()}>
          <m3e-icon slot="icon" name="volume_up"></m3e-icon>
          {audio.ready ? t("audio.restart") : t("audio.start")}
        </m3e-button>
        <m3e-button variant="text" disabled={!audio.ready} onClick={stopAll}>
          {t("audio.stopAll")}
        </m3e-button>
      </PanelHeader>
    </m3e-card>
  );
}
