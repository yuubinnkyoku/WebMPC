import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "../i18n/useT";
import { midiService } from "../services/midi";
import { requestMidiAccess } from "../services/midiControl";
import { useAppStore } from "../store/useAppStore";
import type { Project } from "../types/models";
import { useMediaQuery } from "../utils/useMediaQuery";
import { TempoField } from "./TempoField";
import { useAudioControl } from "./useAudioControl";
import { useTouchActivation } from "./useTouchActivation";
import { useSequencerTransport } from "./useSequencerTransport";

type Props = {
  project?: Project;
  /** Tempo is edited in the app bar, and in the pattern card on a phone. */
  onBpmChange?: (bpm: number, projectId: string) => void;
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
  const { snapshot, ready, canUseTransport, armedIdle, togglePlayback, toggleRecording } = useSequencerTransport(project?.id);
  const showNotice = useAppStore((state) => state.showNotice);
  // Starting audio is the second documented step and the drawer is closed for
  // it, so the gesture lives where the transport does.
  const { start, stopAll } = useAudioControl();
  // A labelled start button is 158 px of app bar. On a phone that left the
  // project name at "新し…", so the label goes and the icon keeps the gesture.
  const compact = useMediaQuery("(max-width: 720px)");

  // Tempo lives here at every width that has room for it: the field it replaces
  // sat in a disclosure 1 509 px down the page, four actions from the pattern.
  // Play, Record, and Stop all must answer while a thumb rests on a pad. A
  // click-only control is dead during any multi-touch gesture, so these act on
  // pointerup for touch and on click for everything else.
  const audioActivation = useTouchActivation(() => (audioReady ? stopAll() : void start()));
  const playActivation = useTouchActivation(() => {
    if (!audioReady) {
      showNotice({ key: "snackbar.transportNeedsAudio" });
      return;
    }
    togglePlayback();
  });
  const recordActivation = useTouchActivation(() => {
    if (!canUseTransport) {
      showNotice({ key: "snackbar.transportNeedsAudio" });
      return;
    }
    toggleRecording();
  });

  const playing = ready && snapshot.playing;
  const recording = ready && snapshot.recording;
  // Armed while stopped is not recording: the button said "Stop recording" on a
  // transport that had already stopped, which reads as a stuck mode.
  const recordLabel = !recording
    ? t("sequencer.record")
    : armedIdle
      ? t("sequencer.disarm")
      : t("sequencer.stopRecording");

  const midiEnabled = useAppStore((state) => state.midiEnabled);
  const midiDenied = useAppStore((state) => state.midiDenied);
  const midiSupported = useRef(midiService.isSupported()).current;
  const [enablingMidi, setEnablingMidi] = useState(false);
  const enableMidi = useCallback(async () => {
    setEnablingMidi(true);
    try {
      await requestMidiAccess();
    } finally {
      setEnablingMidi(false);
    }
  }, []);

  // An armed transport has to be visible without looking at the record button:
  // the app bar carries a line and the stage carries a ring while it is on.
  useEffect(() => {
    const root = document.documentElement;
    if (recording) root.dataset.recording = playing ? "recording" : "armed";
    else delete root.dataset.recording;
    return () => {
      delete root.dataset.recording;
    };
  }, [recording, playing]);

  return (
    <div slot="trailing" className="app-bar-transport">
      {project && !compact && onBpmChange ? (
        <div className="app-bar-tempo">
          <TempoField projectId={project.id} bpm={project.bpm} onChange={onBpmChange} />
        </div>
      ) : null}
      {/* One button, two jobs. Starting the engine and silencing everything are
          never both available at once, and swapping the element for another one
          the moment the engine came up dropped the focus ring onto BODY: a
          keyboard user lost their place on the app's first call to action. The
          same element now changes its label, icon, and variant in place, which
          keeps focus where the press happened and shows a word instead of an
          unlabelled icon when the engine is running. */}
      {/* The icon-only form exists to protect a long project name, and there is
          no project name on the empty screen. Widening the label there cost the
          app title instead: at 390 px it read "We…", the same truncation this
          bar was fixed for. The empty screen carries its own labelled action
          where the bar can only show an icon. */}
      {compact ? (
        <m3e-icon-button
          aria-label={audioReady ? t("audio.stopAll") : t("audio.start")}
          title={audioReady ? t("audio.stopAll") : t("audio.start")}
          {...audioActivation}
        >
          <m3e-icon name={audioReady ? "volume_off" : "volume_up"}></m3e-icon>
        </m3e-icon-button>
      ) : (
        <m3e-button
          variant={audioReady ? "tonal" : "filled"}
          {...audioActivation}
        >
          <m3e-icon slot="icon" name={audioReady ? "volume_off" : "volume_up"}></m3e-icon>
          {/* The label carries its own width. A bare text node was measured from
              whichever font answered for Japanese at that moment: a cold start
              that resolved the platform font late kept a half-width box and the
              button rendered "オーディ…" over copy that had room. The span
              reserves the label's width in em, so the box no longer depends on
              the font that measured it. */}
          <span className="app-bar-action-label">{audioReady ? t("audio.stopAll") : t("audio.start")}</span>
        </m3e-button>
      )}
      {/* A disabled transport explained nothing where it stood: the reason sat
          in the pattern card 400-700 px away, and a press on the disabled Play
          changed 0 of 26 600 pixels. The verbs stay pressable and say why. */}
      <m3e-icon-button
        aria-label={playing ? t("sequencer.stop") : t("sequencer.play")}
        title={playing ? t("sequencer.stop") : t("sequencer.play")}
        toggle
        selected={playing}
        aria-disabled={!audioReady}
        disabled={!ready}
        {...playActivation}
      >
        <m3e-icon name={playing ? "stop" : "play_arrow"}></m3e-icon>
      </m3e-icon-button>
      <m3e-icon-button
        aria-label={recordLabel}
        title={recordLabel}
        toggle
        selected={recording}
        className={recording ? "recording" : undefined}
        aria-disabled={!canUseTransport}
        disabled={!ready}
        {...recordActivation}
      >
        <m3e-icon name="fiber_manual_record" filled={recording}></m3e-icon>
      </m3e-icon-button>
      {/* The pads print "MIDI 36" the moment a mapping exists, which reads as
          "connected". Access is requested from a gesture and lives only for the
          session, so after a reload nothing is listening until this is pressed —
          and this is the one strip that is on screen on every layout. */}
      {midiSupported && !midiEnabled ? (
        // A refusal used to leave this button reading "not connected yet" and
        // pressable forever, while the panel inside the drawer said permission
        // was denied. The refusal is now the bar's state, and the press leads to
        // the panel that explains it instead of silently asking again.
        midiDenied ? (
          <m3e-icon-button
            aria-label={t("midi.deniedAria")}
            title={t("midi.deniedAria")}
            className="midi-denied"
            onClick={onOpenSettings}
          >
            <m3e-icon name="error"></m3e-icon>
          </m3e-icon-button>
        ) : (
          <m3e-icon-button
            aria-label={t("midi.enableAria")}
            title={t("midi.enableAria")}
            disabled={enablingMidi}
            onClick={() => void enableMidi()}
          >
            <m3e-icon name="graphic_eq"></m3e-icon>
          </m3e-icon-button>
        )
      ) : null}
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
