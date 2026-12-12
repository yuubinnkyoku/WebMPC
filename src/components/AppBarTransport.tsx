import { useT } from "../i18n/useT";
import { useAppStore } from "../store/useAppStore";
import type { Project } from "../types/models";
import { useAudioControl } from "./useAudioControl";
import { useSequencerTransport } from "./useSequencerTransport";

type Props = {
  project?: Project;
  /** Opens the data/settings drawer. */
  onOpenSettings: () => void;
  settingsOpen: boolean;
};

/**
 * Play, arm, and stop live here so they stay reachable while the pad surface
 * and the step grid scroll. The card header used to own them, which put them
 * 1 400 px above the grid they act on.
 */
export function AppBarTransport({ project, onOpenSettings, settingsOpen }: Props) {
  const t = useT();
  const audioReady = useAppStore((state) => state.audio.ready);
  const selectedBank = useAppStore((state) => state.selectedBank);
  const { snapshot, ready, armedIdle, canUseTransport, togglePlayback, toggleRecording } = useSequencerTransport(project?.id);
  // Starting audio is the second documented step and the drawer is closed for
  // it, so the gesture lives where the transport does.
  const { start } = useAudioControl();

  const playing = ready && snapshot.playing;
  const recording = ready && snapshot.recording;
  const bankHits = ready ? snapshot.events.length : 0;

  return (
    <div slot="trailing" className="app-bar-transport">
      {project && ready ? (
        <span className="app-bar-summary">
          {t("sequencer.summary", { bpm: snapshot.bpm, steps: snapshot.stepCount, bank: selectedBank, hits: bankHits })}
          {recording ? ` · ${armedIdle ? t("sequencer.recordArmed") : t("sequencer.recording")}` : ""}
        </span>
      ) : null}
      {audioReady ? null : (
        <m3e-button variant="filled" onClick={() => void start()}>
          <m3e-icon slot="icon" name="volume_up"></m3e-icon>
          {t("audio.start")}
        </m3e-button>
      )}
      <m3e-icon-button
        aria-label={playing ? t("sequencer.stop") : t("sequencer.play")}
        title={playing ? t("sequencer.stop") : t("sequencer.play")}
        toggle
        selected={playing}
        disabled={!ready || !audioReady}
        onClick={togglePlayback}
      >
        <m3e-icon name={playing ? "stop" : "play_arrow"}></m3e-icon>
      </m3e-icon-button>
      <m3e-icon-button
        aria-label={recording ? t("sequencer.stopRecording") : t("sequencer.record")}
        title={recording ? t("sequencer.stopRecording") : t("sequencer.record")}
        toggle
        selected={recording}
        className={recording ? "recording" : undefined}
        disabled={!canUseTransport}
        onClick={toggleRecording}
      >
        <m3e-icon name="fiber_manual_record" filled={recording}></m3e-icon>
      </m3e-icon-button>
      <m3e-icon-button
        aria-label={t("app.openSettings")}
        title={t("app.openSettings")}
        aria-expanded={settingsOpen}
        aria-controls="settings-drawer"
        onClick={onOpenSettings}
      >
        <m3e-icon name="tune"></m3e-icon>
      </m3e-icon-button>
    </div>
  );
}
