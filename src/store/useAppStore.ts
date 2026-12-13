import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AppError, LocalizedMessage, LanguagePreference } from "../i18n/translate";
import type { AudioEngineState } from "../services/audio";
import type { Bank, MidiMessage, Pad } from "../types/models";
import { normalizeBank } from "../utils/banks";
import { prependMidiMessage } from "../utils/midiHistory";
import type { PadParameter } from "../utils/padDefaults";
import type { PadSound } from "../utils/padSound";
import { defaultUserSettings, normalizeMasterGain, normalizeMicDeviceId, normalizeUserSettings, type UserSettings } from "../utils/settings";

function isPadIndex(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 16;
}

/** Where the persisted session lives; the crash screen rewrites it too. */
export const SETTINGS_STORAGE_KEY = "webmpc-settings";

/** Distinguishes repeats of the same message so the live region re-announces. */
let nextNoticeId = 1;

/**
 * `action` is a discriminator plus the data the undo needs, not a callback: a
 * closure kept in the store would outlive the component that could undo it and
 * cannot be serialised. Resetting a pad needs the values it replaced, so the
 * patch travels with the notice.
 */
export type NoticeAction =
  | { kind: "undoSequenceClear" }
  | { kind: "undoStepEdit" }
  | { kind: "undoPadReset"; padId: string; patch: Pick<Pad, PadParameter> }
  // A pasted sound replaces the sample too, so its undo carries the sample id.
  | { kind: "undoPadPaste"; padId: string; patch: PadPatchUndo };
export type Notice = LocalizedMessage & { id: number; action?: NoticeAction };

type PadPatchUndo = Partial<Pick<Pad, PadParameter | "sampleId">>;

type SyncViewState = {
  configured: boolean;
  signedIn: boolean;
  syncing: boolean;
  message: LocalizedMessage;
};

type SettingsState = UserSettings;

/** Narrow screens show the instrument or the pattern, never both. */
export type StagePane = "pads" | "pattern";

type AppState = {
  currentProjectId?: string;
  selectedBank: Bank;
  selectedPadIndex: number;
  stagePane: StagePane;
  midiEnabled: boolean;
  /** The browser refused, or timed out on, the MIDI permission. */
  midiDenied: boolean;
  midiInputs: string[];
  midiMessages: MidiMessage[];
  learningPad?: { bank: Bank; padIndex: number };
  audio: AudioEngineState;
  sync: SyncViewState;
  settings: SettingsState;
  triggeredPads: Record<string, number>;
  /** The last pad sound copied on the stage; a session value, never persisted. */
  padClipboard?: { sound: PadSound; label: string };
  error?: AppError;
  /** Bumped per failure so a repeated identical error is announced again. */
  errorId: number;
  notice?: Notice;
  setCurrentProjectId: (id?: string) => void;
  setSelectedBank: (bank: Bank) => void;
  setSelectedPadIndex: (index: number) => void;
  setStagePane: (pane: StagePane) => void;
  setMidi: (enabled: boolean, inputs: string[]) => void;
  setMidiDenied: (denied: boolean) => void;
  pushMidiMessage: (message: MidiMessage) => void;
  setLearningPad: (pad?: { bank: Bank; padIndex: number }) => void;
  setAudio: (audio: AudioEngineState) => void;
  setSync: (sync: SyncViewState) => void;
  setMasterGain: (masterGain: number) => void;
  setLanguage: (language: LanguagePreference) => void;
  setMicDeviceId: (deviceId?: string) => void;
  flashPad: (bank: Bank, padIndex: number) => void;
  setPadClipboard: (clipboard?: { sound: PadSound; label: string }) => void;
  setError: (error?: AppError) => void;
  showNotice: (notice: LocalizedMessage & { action?: NoticeAction }) => void;
  dismissNotice: () => void;
};

// The open project and the visible bank are session state too: coming back to
// a reload in a different project than the one you left reads as data loss.
type PersistedAppState = Pick<AppState, "settings" | "currentProjectId" | "selectedBank">;

export const useAppStore = create<AppState>()(
  persist<AppState, [], [], PersistedAppState>((set) => ({
  selectedBank: "A",
  selectedPadIndex: 0,
  stagePane: "pads",
  midiEnabled: false,
  midiDenied: false,
  midiInputs: [],
  midiMessages: [],
  audio: { ready: false, usingWorklet: false, message: { key: "audio.status.stopped" } },
  sync: { configured: false, signedIn: false, syncing: false, message: { key: "sync.status.notConfigured" } },
  settings: defaultUserSettings,
  triggeredPads: {},
  errorId: 0,
  setCurrentProjectId: (id) => set({ currentProjectId: id }),
  setSelectedBank: (bank) => set({ selectedBank: bank }),
  setSelectedPadIndex: (index) => set({ selectedPadIndex: index }),
  setStagePane: (pane) => set({ stagePane: pane }),
  setMidi: (enabled, inputs) => set({ midiEnabled: enabled, midiInputs: inputs }),
  setMidiDenied: (midiDenied) => set({ midiDenied }),
  pushMidiMessage: (message) =>
    set((state) => ({ midiMessages: prependMidiMessage(state.midiMessages, message) })),
  setLearningPad: (pad) => set({ learningPad: pad }),
  setAudio: (audio) => set({ audio }),
  setSync: (sync) => set({ sync }),
  setMasterGain: (masterGain) =>
    set((state) => ({ settings: { ...state.settings, masterGain: normalizeMasterGain(masterGain) } })),
  setLanguage: (language) =>
    set((state) => ({ settings: { ...state.settings, language } })),
  setMicDeviceId: (deviceId) =>
    set((state) => {
      // A merge patch cannot express "no choice any more": the key has to go,
      // otherwise the normaliser would keep reading a stale device id back.
      const micDeviceId = normalizeMicDeviceId(deviceId);
      const settings: UserSettings = { ...state.settings };
      delete settings.micDeviceId;
      return { settings: micDeviceId ? { ...settings, micDeviceId } : settings };
    }),
  setPadClipboard: (clipboard) => set({ padClipboard: clipboard }),
  flashPad: (bank, padIndex) => {
    const key = `${bank}:${padIndex}`;
    const triggeredAt = Date.now();
    set((state) => ({ triggeredPads: { ...state.triggeredPads, [key]: triggeredAt } }));
    window.setTimeout(() => {
      set((state) => {
        if (state.triggeredPads[key] !== triggeredAt) return state;
        const next = { ...state.triggeredPads };
        delete next[key];
        return { triggeredPads: next };
      });
    }, 180);
  },
  setError: (error) =>
    set((state) => ({
      error,
      errorId: error ? state.errorId + 1 : state.errorId
    })),
  showNotice: (notice) => set({ notice: { ...notice, id: nextNoticeId++ } }),
  dismissNotice: () => set({ notice: undefined })
}), {
  name: SETTINGS_STORAGE_KEY,
  partialize: (state) => ({
    settings: state.settings,
    currentProjectId: state.currentProjectId,
    selectedBank: state.selectedBank,
    selectedPadIndex: state.selectedPadIndex
  }),
  merge: (persistedState, currentState) => {
    const persisted = typeof persistedState === "object" && persistedState !== null ? persistedState : {};
    // A reload used to drop the selected pad and jump back to the first one, so
    // a user working on pad 12 lost their place every time.
    const persistedPadIndex = (persisted as { selectedPadIndex?: unknown }).selectedPadIndex;
    return {
      ...currentState,
      settings: normalizeUserSettings("settings" in persisted ? persisted.settings : undefined),
      currentProjectId:
        "currentProjectId" in persisted && typeof persisted.currentProjectId === "string" ? persisted.currentProjectId : undefined,
      selectedBank: normalizeBank("selectedBank" in persisted ? persisted.selectedBank : undefined),
      selectedPadIndex: isPadIndex(persistedPadIndex) ? (persistedPadIndex as number) : 0
    };
  }
}));
