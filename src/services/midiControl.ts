import { LocalizedError, toAppError } from "../i18n/translate";
import { midiService } from "./midi";
import { useAppStore } from "../store/useAppStore";

/**
 * Asks for Web MIDI from a gesture and records the answer in the session store.
 *
 * It lives outside the settings drawer because the drawer is not where a
 * controller user finds out that the controller is not connected: the pads
 * showed "MIDI 36" while nothing was listening, and the only control that
 * changed that was two screens away inside a panel that had not been mounted.
 */
export async function requestMidiAccess(): Promise<void> {
  const store = useAppStore.getState();
  try {
    const inputs = await midiService.requestAccess();
    store.setMidi(true, inputs.map((input) => input.name ?? input.id));
    store.setMidiDenied(false);
  } catch (error) {
    // A timeout is not a denial: the panel must not claim the user refused.
    if (!(error instanceof LocalizedError && error.key === "error.midi.timeout")) store.setMidiDenied(true);
    store.setError(toAppError(error, "error.midi.enable"));
  }
}
