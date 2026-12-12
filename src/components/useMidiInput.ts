import { useCallback, useEffect, useRef } from "react";
import { toAppError } from "../i18n/translate";
import { audioEngine } from "../services/audio";
import { midiService } from "../services/midi";
import { shouldWarnSilentPad, triggerPad } from "../services/padTrigger";
import { patchPad } from "../services/storage";
import { useAppStore } from "../store/useAppStore";
import type { MidiMessage, Pad } from "../types/models";
import { ActiveInputs } from "../utils/activeInputs";
import { isNoteOff, isNoteOn, velocityToGain } from "../utils/midi";

type Options = {
  projectId: string;
  pads: Pad[];
  onRefresh: (projectId?: string) => Promise<void>;
};

/**
 * The MIDI note handler for the project on screen.
 *
 * It used to live inside the settings drawer's MIDI panel, which is only mounted
 * the first time the drawer opens. A reload therefore left the pads labelled
 * "MIDI 36" with nothing subscribed to the device: the controller was silent,
 * no banner said so, and opening the drawer was what brought it back. Handling
 * lives with the project; configuring still lives in the drawer.
 */
export function useMidiInput({ projectId, pads, onRefresh }: Options) {
  const activeMidiPads = useRef(new ActiveInputs<Pad>());
  const padsRef = useRef(pads);
  const onRefreshRef = useRef(onRefresh);
  const learningPadRef = useRef(useAppStore.getState().learningPad);
  const learningPad = useAppStore((state) => state.learningPad);

  const setLearningPad = useAppStore((state) => state.setLearningPad);
  const setMidi = useAppStore((state) => state.setMidi);
  const pushMidiMessage = useAppStore((state) => state.pushMidiMessage);
  const flashPad = useAppStore((state) => state.flashPad);
  const setError = useAppStore((state) => state.setError);
  const showNotice = useAppStore((state) => state.showNotice);

  const releaseActiveMidiPads = useCallback(() => {
    activeMidiPads.current.drain().forEach((pad) => audioEngine.stopPad(pad));
  }, []);

  const handleMidi = useCallback(
    async (message: MidiMessage) => {
      pushMidiMessage(message);
      const inputKey = `${message.inputId}:${message.channel}:${message.data1}`;
      // An all-notes-off or a controller reset is a note-off for every held pad.
      if (message.command === 0xb0 && (message.data1 === 120 || message.data1 === 121 || message.data1 === 123)) {
        activeMidiPads.current.drain().forEach((pad) => audioEngine.stopPad(pad));
        return;
      }
      if (isNoteOff(message.command, message.data2)) {
        // The key is channel-qualified, so a note-off on another channel left the
        // voice running until the project changed. Releasing every key that
        // carries this note stops the pad the performer let go of.
        const direct = activeMidiPads.current.release(inputKey);
        if (direct) audioEngine.stopPad(direct);
        const sameNote = activeMidiPads.current.releaseMatching((key) => key.endsWith(`:${message.data1}`));
        sameNote.forEach((pad) => audioEngine.stopPad(pad));
        return;
      }
      if (!isNoteOn(message.command, message.data2)) return;
      const learning = learningPadRef.current;
      if (learning) {
        try {
          const learned = padsRef.current.find((pad) => pad.bank === learning.bank && pad.padIndex === learning.padIndex);
          if (learned) {
            // A note belongs to one pad per project. Learning a note that is in
            // use takes it off the other pad silently, which reads as a broken
            // controller: the hardware pad that used to work simply stops.
            const holder = padsRef.current.find(
              (pad) => pad.midiNote === message.data1 && pad.id !== learned.id
            );
            await patchPad(learned.id, { midiNote: message.data1 });
            await onRefreshRef.current();
            if (holder) {
              showNotice({
                key: "snackbar.midiNoteMoved",
                params: { note: message.data1, bank: holder.bank, pad: holder.padIndex + 1 }
              });
            }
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
      if (!pad.sampleId) {
        // The controller got no sound and the screen said nothing, while a
        // finger press on the same pad explained itself.
        if (shouldWarnSilentPad(pad.id)) {
          showNotice({ key: "snackbar.padEmptyMidi", params: { bank: pad.bank, pad: pad.padIndex + 1 } });
        }
        return;
      }
      try {
        flashPad(pad.bank, pad.padIndex);
        await triggerPad(pad, velocityToGain(message.data2));
      } catch (error) {
        setError(toAppError(error, "error.midi.trigger"));
      }
    },
    [flashPad, pushMidiMessage, setError, setLearningPad, showNotice]
  );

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
}
