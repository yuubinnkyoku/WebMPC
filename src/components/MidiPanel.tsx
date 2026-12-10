import { useCallback, useEffect, useRef, useState } from "react";
import { LocalizedError, toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { audioEngine } from "../services/audio";
import { midiService } from "../services/midi";
import { triggerPad } from "../services/padTrigger";
import { applyMidiMapping, patchPad } from "../services/storage";
import { useAppStore } from "../store/useAppStore";
import type { MidiMessage, Pad } from "../types/models";
import { ActiveInputs } from "../utils/activeInputs";
import { isNoteOff, isNoteOn, velocityToGain } from "../utils/midi";
import { MidiMonitor } from "./MidiMonitor";
import { PanelHeader } from "./PanelHeader";

type Props = {
  projectId: string;
  pads: Pad[];
  onRefresh: (projectId?: string) => Promise<void>;
};

export function MidiPanel({ projectId, pads, onRefresh }: Props) {
  const t = useT();
  const activeMidiPads = useRef(new ActiveInputs<Pad>());
  const padsRef = useRef(pads);
  const onRefreshRef = useRef(onRefresh);
  const learningPadRef = useRef(useAppStore.getState().learningPad);
  const midiSupported = midiService.isSupported();
  const midiEnabled = useAppStore((state) => state.midiEnabled);
  const midiInputs = useAppStore((state) => state.midiInputs);
  const midiMessages = useAppStore((state) => state.midiMessages);
  const learningPad = useAppStore((state) => state.learningPad);
  const setLearningPad = useAppStore((state) => state.setLearningPad);
  const setMidi = useAppStore((state) => state.setMidi);
  const pushMidiMessage = useAppStore((state) => state.pushMidiMessage);
  const flashPad = useAppStore((state) => state.flashPad);
  const setError = useAppStore((state) => state.setError);
  const showNotice = useAppStore((state) => state.showNotice);
  const [enabling, setEnabling] = useState(false);
  const [denied, setDenied] = useState(false);

  const releaseActiveMidiPads = useCallback(() => {
    activeMidiPads.current.drain().forEach((pad) => audioEngine.stopPad(pad));
  }, []);

  const handleMidi = useCallback(async (message: MidiMessage) => {
    pushMidiMessage(message);
    const inputKey = `${message.inputId}:${message.channel}:${message.data1}`;
    if (isNoteOff(message.command, message.data2)) {
      const pad = activeMidiPads.current.release(inputKey);
      if (pad) audioEngine.stopPad(pad);
      return;
    }
    if (!isNoteOn(message.command, message.data2)) return;
    const learning = learningPadRef.current;
    if (learning) {
      try {
        const learned = padsRef.current.find((pad) => pad.bank === learning.bank && pad.padIndex === learning.padIndex);
        if (learned) {
          await patchPad(learned.id, { midiNote: message.data1 });
          await onRefreshRef.current();
        }
      } catch (error) {
        setError(toAppError(error, "error.midi.learn"));
      } finally {
        setLearningPad(undefined);
      }
      return;
    }
    const pad = padsRef.current.find((item) => item.midiNote === message.data1);
    if (!pad) return;
    const previous = activeMidiPads.current.release(inputKey);
    if (previous) audioEngine.stopPad(previous);
    if (!pad.oneShot) activeMidiPads.current.hold(inputKey, pad);
    try {
      flashPad(pad.bank, pad.padIndex);
      await triggerPad(pad, velocityToGain(message.data2));
    } catch (error) {
      setError(toAppError(error, "error.midi.trigger"));
    }
  }, [flashPad, pushMidiMessage, setError, setLearningPad]);

  useEffect(() => {
    padsRef.current = pads;
    onRefreshRef.current = onRefresh;
  }, [pads, onRefresh]);

  useEffect(() => {
    learningPadRef.current = learningPad;
  }, [learningPad]);

  useEffect(() => {
    return midiService.subscribe((message) => void handleMidi(message));
  }, [handleMidi]);

  useEffect(() => {
    return midiService.subscribeInputs((inputs) => {
      releaseActiveMidiPads();
      setMidi(midiService.enabled, inputs.map((input) => input.name ?? input.id));
    });
  }, [releaseActiveMidiPads, setMidi]);

  useEffect(() => releaseActiveMidiPads, [projectId, releaseActiveMidiPads]);

  async function enable() {
    setEnabling(true);
    try {
      const inputs = await midiService.requestAccess();
      setMidi(true, inputs.map((input) => input.name ?? input.id));
      setDenied(false);
    } catch (error) {
      // A timeout is not a denial: the panel must not claim the user refused.
      if (!(error instanceof LocalizedError && error.key === "error.midi.timeout")) setDenied(true);
      setError(toAppError(error, "error.midi.enable"));
    } finally {
      setEnabling(false);
    }
  }

  async function applyDefaultMapping() {
    try {
      await applyMidiMapping(projectId);
      await onRefresh();
      showNotice({ key: "snackbar.mappingApplied" });
    } catch (error) {
      setError(toAppError(error, "error.midi.applyMapping"));
    }
  }

  return (
    <m3e-card variant="outlined" className="panel midi-panel">
      <PanelHeader title="MIDI">
        <m3e-button variant="outlined" onClick={() => void applyDefaultMapping()}>
          <m3e-icon slot="icon" name="tune"></m3e-icon>
          {t("midi.applyPreset")}
        </m3e-button>
        <m3e-button variant="tonal" disabled={!midiSupported || enabling} aria-describedby="midi-reason" onClick={() => void enable()}>
          <m3e-icon slot="icon" name="refresh"></m3e-icon>
          {enabling ? t("midi.requesting") : midiEnabled ? t("midi.refresh") : t("midi.enable")}
        </m3e-button>
      </PanelHeader>
      <div slot="content" className="panel-stack">
        <p className="supporting-text" id="midi-reason">
          {!midiSupported ? t("midi.unavailable") : denied ? t("midi.denied") : t("midi.available")}
        </p>
        <p className="supporting-text">{midiInputs.length === 0 ? t("midi.noInputs") : midiInputs.join(" · ")}</p>
        <MidiMonitor messages={midiMessages} />
      </div>
    </m3e-card>
  );
}
