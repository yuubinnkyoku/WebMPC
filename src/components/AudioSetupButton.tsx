import { useT } from "../i18n/useT";
import { useAppStore } from "../store/useAppStore";
import { PanelHeader } from "./PanelHeader";
import { useAudioControl } from "./useAudioControl";

type Props = {
  /** Filled only when starting audio is the next step; restarting is secondary. */
  primary?: boolean;
};

export function AudioSetupButton({ primary = true }: Props) {
  const t = useT();
  const audio = useAppStore((state) => state.audio);
  const { start, stopAll } = useAudioControl();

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
