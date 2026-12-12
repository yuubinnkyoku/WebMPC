import { useEffect, useState } from "react";
import { useT } from "../i18n/useT";
import { TextField } from "../m3e/controls";
import { parseRequiredNumberInput } from "../utils/numberInput";
import { useAppStore } from "../store/useAppStore";
import type { Project } from "../types/models";
import { useMediaQuery } from "../utils/useMediaQuery";
import { useAudioControl } from "./useAudioControl";
import { useSequencerTransport } from "./useSequencerTransport";

type Props = {
  project?: Project;
  /** Tempo is edited in the app bar, and in the pattern card on a phone. */
  onBpmChange?: (bpm: number) => void;
  /** Opens the data/settings drawer. */
  onOpenSettings: () => void;
  settingsOpen: boolean;
};

/**
 * Play, arm, and stop live here so they stay reachable while the pad surface
 * and the step grid scroll. The card header used to own them, which put them
 * 1 400 px above the grid they act on.
 */
export function AppBarTransport({ project, onBpmChange, onOpenSettings, settingsOpen }: Props) {
  const t = useT();
  const audioReady = useAppStore((state) => state.audio.ready);
  const { snapshot, ready, canUseTransport, togglePlayback, toggleRecording } = useSequencerTransport(project?.id);
  // Starting audio is the second documented step and the drawer is closed for
  // it, so the gesture lives where the transport does.
  const { start, stopAll } = useAudioControl();
  // A labelled start button is 158 px of app bar. On a phone that left the
  // project name at "新し…", so the label goes and the icon keeps the gesture.
  const compact = useMediaQuery("(max-width: 720px)");

  // Tempo lives here at every width that has room for it: the field it replaces
  // sat in a disclosure 1 509 px down the page, four actions from the pattern.
  const [draftBpm, setDraftBpm] = useState(String(project?.bpm ?? 120));
  const [bpmError, setBpmError] = useState(false);
  useEffect(() => {
    setDraftBpm(String(project?.bpm ?? 120));
    setBpmError(false);
  }, [project?.id, project?.bpm]);

  function commitBpm() {
    const stored = project?.bpm ?? 120;
    const bpm = parseRequiredNumberInput(draftBpm);
    if (bpm === undefined || bpm < 20 || bpm > 300) {
      // An empty or out-of-range draft cannot be saved. Restore the stored
      // value so the field never looks erased, and say why nothing changed.
      setBpmError(true);
      setDraftBpm(String(stored));
      return;
    }
    setBpmError(false);
    if (bpm !== stored) onBpmChange?.(bpm);
  }

  const playing = ready && snapshot.playing;
  const recording = ready && snapshot.recording;

  return (
    <div slot="trailing" className="app-bar-transport">
      {project && !compact && onBpmChange ? (
        <div className="app-bar-tempo">
          <TextField
            label={t("project.bpm")}
            type="number"
            min={20}
            max={300}
            value={draftBpm}
            error={bpmError}
            errorText={t("project.bpmError")}
            onChange={(value) => {
              setDraftBpm(value);
            }}
            onBlur={commitBpm}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
        </div>
      ) : null}
      {audioReady ? (
        // The audio card that owned this button only renders before the engine
        // starts, so "stop all" disappeared from the whole UI the moment there
        // was something to stop. It lives beside the transport it silences.
        <m3e-icon-button aria-label={t("audio.stopAll")} title={t("audio.stopAll")} onClick={stopAll}>
          <m3e-icon name="volume_off"></m3e-icon>
        </m3e-icon-button>
      ) : compact ? (
        <m3e-icon-button
          aria-label={t("audio.start")}
          title={t("audio.start")}
          onClick={() => void start()}
        >
          <m3e-icon name="volume_up"></m3e-icon>
        </m3e-icon-button>
      ) : (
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
