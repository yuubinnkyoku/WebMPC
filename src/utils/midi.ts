import { t } from "../i18n/translate";

export function isNoteOn(command: number, velocity: number): boolean {
  return command === 0x90 && velocity > 0;
}

export function isNoteOff(command: number, velocity: number): boolean {
  return command === 0x80 || (command === 0x90 && velocity === 0);
}

export function velocityToGain(velocity: number): number {
  return Math.max(0, Math.min(1, velocity / 127));
}

export function labelMidiMessage(command: number, data1: number, data2: number): string {
  if (isNoteOn(command, data2)) return t("midi.noteOn", { note: data1, velocity: data2 });
  if (isNoteOff(command, data2)) return t("midi.noteOff", { note: data1 });
  if (command === 0xb0) return t("midi.cc", { cc: data1, value: data2 });
  if ((command & 0xf0) === 0xd0) return t("midi.aftertouch", { value: data1 });
  if ((command & 0xf0) === 0xf0) return t("midi.sysex");
  return t("midi.unknown", { command: command.toString(16), data1, data2 });
}
