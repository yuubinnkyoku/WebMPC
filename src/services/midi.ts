import { LocalizedError, t } from "../i18n/translate";
import type { MidiAccess, MidiCapableNavigator, MidiInput, MidiMessageEventLike } from "../types/webmidi";
import type { MidiMessage } from "../types/models";
import { makeId } from "../utils/id";
import { labelMidiMessage } from "../utils/midi";

type MidiListener = (message: MidiMessage) => void;
type MidiInputsListener = (inputs: MidiInput[]) => void;

export class MidiService {
  private access?: MidiAccess;
  private listeners = new Set<MidiListener>();
  private inputListeners = new Set<MidiInputsListener>();
  inputs: MidiInput[] = [];
  enabled = false;

  isSupported(): boolean {
    return typeof navigator !== "undefined" && Boolean((navigator as unknown as MidiCapableNavigator).requestMIDIAccess);
  }

  async requestAccess(): Promise<MidiInput[]> {
    if (typeof navigator === "undefined") {
      throw new LocalizedError("error.midi.unavailable");
    }
    const capable = navigator as unknown as MidiCapableNavigator;
    if (!capable.requestMIDIAccess) {
      throw new LocalizedError("error.midi.unavailable");
    }
    let access: MidiAccess;
    try {
      access = await capable.requestMIDIAccess({ sysex: false });
    } catch (error) {
      const denied = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
      // A translated string would freeze in the language it was raised in.
      if (denied) throw new LocalizedError("error.midi.permissionDenied");
      throw new Error(error instanceof Error ? error.message : t("error.midi.enable"));
    }
    if (this.access) {
      this.access.onstatechange = null;
    }
    this.access = access;
    this.enabled = true;
    this.refreshInputs();
    access.onstatechange = () => this.refreshInputs();
    return this.inputs;
  }

  subscribe(listener: MidiListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  subscribeInputs(listener: MidiInputsListener): () => void {
    this.inputListeners.add(listener);
    listener(this.inputs);
    return () => this.inputListeners.delete(listener);
  }

  private refreshInputs(): void {
    if (!this.access) return;
    this.inputs.forEach((input) => {
      input.onmidimessage = null;
    });
    this.inputs = Array.from(this.access.inputs.values());
    this.inputs.forEach((input) => {
      input.onmidimessage = (event) => this.handleMessage(event);
    });
    this.inputListeners.forEach((listener) => listener(this.inputs));
  }

  private handleMessage(event: MidiMessageEventLike): void {
    const [status = 0, data1 = 0, data2 = 0] = Array.from(event.data);
    const command = status & 0xf0;
    const channel = (status & 0x0f) + 1;
    const inputId = event.currentTarget?.id ?? "midi-input";
    const inputName = event.currentTarget?.name ?? "MIDI input";
    const label = labelMidiMessage(command, data1, data2);
    const message: MidiMessage = {
      id: makeId("midi"),
      receivedAt: Date.now(),
      inputId,
      inputName,
      status,
      command,
      channel,
      data1,
      data2,
      label
    };
    this.listeners.forEach((listener) => listener(message));
  }
}

export const midiService = new MidiService();
