import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "../i18n/useT";
import { TextField } from "../m3e/controls";
import { parseRequiredNumberInput } from "../utils/numberInput";
import { sequencer } from "../services/sequencer";
import { midiService } from "../services/midi";
import { requestMidiAccess } from "../services/midiControl";
import { useAppStore } from "../store/useAppStore";
import type { Project } from "../types/models";
import { useMediaQuery } from "../utils/useMediaQuery";
import { useAudioControl } from "./useAudioControl";
import { useTouchActivation } from "./useTouchActivation";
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

  const [draftBpm, setDraftBpm] = useState(String(project?.bpm ?? 120));
  const [bpmError, setBpmError] = useState(false);
  // Typing a tempo and closing the laptop used to reopen at the old one: only
  // blur wrote the project, while the pattern was already playing at the new
  // tempo. The debounce keeps a half-typed number out of IndexedDB but makes
  // the tempo survive anything that ends the session.
  const bpmSaveTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => {
    if (bpmSaveTimer.current !== undefined) window.clearTimeout(bpmSaveTimer.current);
  }, []);
  useEffect(() => {
    setDraftBpm(String(project?.bpm ?? 120));
    setBpmError(false);
  }, [project?.id, project?.bpm]);

  function commitBpm() {
    if (bpmSaveTimer.current !== undefined) {
      window.clearTimeout(bpmSaveTimer.current);
      bpmSaveTimer.current = undefined;
    }
    const stored = project?.bpm ?? 120;
    const bpm = parseRequiredNumberInput(draftBpm);
    if (bpm === undefined || bpm < 20 || bpm > 300) {
      // An empty or out-of-range draft cannot be saved. Restore the stored
      // value so the field never looks erased, and say why nothing changed.
      setBpmError(true);
      setDraftBpm(String(stored));
      // The live tempo followed the digits while they were in range; put it
      // back now that the field falls back to the stored value.
      sequencer.setBpm(stored);
      return;
    }
    setBpmError(false);
    if (bpm !== stored) onBpmChange?.(bpm);
  }

  /**
   * The pattern follows the digits, not the blur. Typing 240 used to leave the
   * field reading 240 while the transport kept running at 120 BPM until the
   * field lost focus, which reads as a tempo that does not work. Only the live
   * tempo moves here; the project write still happens on blur, so a four-digit
   * typo does not reach IndexedDB.
   */
  /**
   * The field and the transport disagree while a rejected tempo sits in it.
   * Typing "19" over a playing pattern left the digits on screen, the tempo at
   * 120, and no error until the field was left: the number the user was looking
   * at was not the number the pattern was running at.
   */
  function applyLiveBpm(value: string) {
    const next = parseRequiredNumberInput(value);
    if (next === undefined || next < 20 || next > 300) {
      setBpmError(true);
      return;
    }
    setBpmError(false);
    sequencer.setBpm(next);
    if (next === (project?.bpm ?? 120)) return;
    if (bpmSaveTimer.current !== undefined) window.clearTimeout(bpmSaveTimer.current);
    bpmSaveTimer.current = window.setTimeout(() => {
      bpmSaveTimer.current = undefined;
      onBpmChange?.(next);
    }, 450);
  }

  const playing = ready && snapshot.playing;
  const recording = ready && snapshot.recording;

  const midiEnabled = useAppStore((state) => state.midiEnabled);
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
              applyLiveBpm(value);
            }}
            onBlur={commitBpm}
            onKeyDown={(event) => {
              // Enter commits without leaving the field. Blurring it dropped the
              // focus ring onto BODY and sent the next Tab back to the top of
              // the page, on the control a keyboard user visits most.
              if (event.key === "Enter") {
                commitBpm();
                return;
              }
              // type="number" still accepts e, +, - and . and empties the field
              // when a letter slips in; a BPM is a whole number, so the key is
              // refused before the browser can wipe the value.
              if (event.key.length === 1 && !/[0-9]/.test(event.key) && !event.ctrlKey && !event.metaKey) {
                event.preventDefault();
              }
            }}
          />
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
          {audioReady ? t("audio.stopAll") : t("audio.start")}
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
        aria-label={recording ? t("sequencer.stopRecording") : t("sequencer.record")}
        title={recording ? t("sequencer.stopRecording") : t("sequencer.record")}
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
        <m3e-icon-button
          aria-label={t("midi.enableAria")}
          title={t("midi.enableAria")}
          disabled={enablingMidi}
          onClick={() => void enableMidi()}
        >
          <m3e-icon name="graphic_eq"></m3e-icon>
        </m3e-icon-button>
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
