import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { sequencer } from "../services/sequencer";
import { useAppStore } from "../store/useAppStore";

/**
 * The transport's verbs and state, shared by the app bar in the stage layout
 * and by the sequencer card. Playing, arming, and clearing a pattern are the
 * same three actions wherever they appear, so both surfaces read one hook and
 * cannot disagree about whether the transport is running.
 */
export function useSequencerTransport(projectId: string | undefined) {
  const t = useT();
  const audioReady = useAppStore((state) => state.audio.ready);
  const setError = useAppStore((state) => state.setError);
  const snapshot = useSyncExternalStore(sequencer.subscribe, sequencer.getSnapshot);
  const [confirmClear, setConfirmClear] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const announced = useRef<string | null>(null);

  const ready = projectId !== undefined && snapshot.projectId === projectId;
  // Arming is independent of the transport, but nothing is captured until it
  // plays. Saying "Recording" while stopped promised a take that could not exist.
  const armedIdle = snapshot.recording && !snapshot.playing;
  const canUseTransport = ready && audioReady;

  const togglePlayback = () => {
    try {
      sequencer.togglePlayback();
    } catch (error) {
      setError(toAppError(error, "error.sequence.start"));
    }
  };

  const toggleRecording = () => {
    if (!canUseTransport) return;
    sequencer.setRecording(!snapshot.recording);
  };

  // Announce the changed verb, not the whole summary: the summary is a long
  // context line that was re-read on every Play/Stop and could mask the Clear
  // confirmation that followed it.
  const verb = !snapshot.playing
    ? t("sequencer.stopped")
    : snapshot.recording
      ? armedIdle
        ? t("sequencer.recordArmed")
        : t("sequencer.recording")
      : t("sequencer.playing");
  useEffect(() => {
    if (announced.current === null) {
      announced.current = verb;
      return;
    }
    if (announced.current === verb) return;
    announced.current = verb;
    setAnnouncement("");
    const timer = window.setTimeout(() => setAnnouncement(verb), 50);
    return () => window.clearTimeout(timer);
  }, [verb]);

  return {
    snapshot,
    ready,
    audioReady,
    canUseTransport,
    armedIdle,
    verb,
    announcement,
    togglePlayback,
    toggleRecording,
    confirmClear,
    setConfirmClear
  };
}
