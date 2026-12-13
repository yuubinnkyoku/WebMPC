# Architecture

WebMPC is a routing-free Vite React app split into UI, state, storage, audio, MIDI, sync, and import/export modules.

## UI Layer

Components live in `src/components`.

- `ProjectList` creates, selects, and deletes local projects.
- `ProjectEditor` owns the main workspace and project metadata editing.
- `PadGrid` and `PadButton` render the 4x4 banked pad surface, desktop keyboard shortcuts for the selected bank, and release-based stopping for non-one-shot screen or keyboard triggers. The surface is a single tab stop with a roving tabindex: arrows move by pad or row, Home/End by row edge, ctrl+Home/End to the grid edges, and Space or Enter plays the focused pad. Shortcuts stay inert while a modal dialog is open. Keyboard presses retain the original pad until release and drain held gated pads on bank changes, focus loss, page hiding, or unmount.
- `SamplePanel` imports audio (one or many files), assigns or clears samples, shows a project-wide **sample inventory** with each file's size, duration and the pads that play it, deletes any sample from that inventory, shows sample and MIDI mapping metadata, edits pad parameters including trim, gain, pan, pitch, MIDI note, and choke group, starts/cancels MIDI Learn, and can clear a pad MIDI note.
- `SequencerPanel` shows the 16-step pattern for the visible bank, toggles steps, and controls transport playback, recording arm, and pattern clearing.
- `MidiPanel` and `MidiMonitor` request Web MIDI access and show incoming messages.
- `AudioSetupButton` starts the browser audio engine after a user gesture.
- `SyncPanel` exposes optional PocketBase sign-in and manual sync.
- `SettingsPanel` exposes persisted user settings such as master gain, hosts project import/export, and reports this origin's storage: `estimate()` usage against quota, whether the browser granted persistent storage, and a button that asks for it when it has not.
- `TempoField` is the one tempo control; the app bar renders it above 720 px and the pattern card below it, so both doors debounce and persist identically.
- `ProjectImportButton` owns the hidden file input it triggers, so the empty stage can import a bundle before the settings drawer has ever mounted.
- `useFileDrop` binds window-level `dragenter`/`dragover`/`drop`: it prevents the browser's default "open the dropped file", shows a drop overlay, imports a `.webmpc.json` as a new project, and reads audio onto the pad under the pointer.
- `PanelHeader` renders the shared card header (title-medium, optional supporting line, trailing actions) so every card uses one header pattern.
- `AppSnackbar` renders `m3e-snackbar` while the store holds a notice, so project, sample, and sequence deletion report a result without a layout shift.

## Design System Layer

The UI renders Material 3 web components from `@m3e/web` and is themed only through the `--md-sys-*` custom properties in `src/styles/material-tokens.css`. `src/styles/app.css` owns layout, spacing, and the two native performance surfaces; component internals stay in the package.

- `src/m3e/elements.ts` imports only the component modules the page uses.
- `src/m3e/icons.ts` registers the bundled Material Symbols SVGs used by buttons and status content.
- `src/m3e/controls.tsx` wraps the form and dialog components that need controlled values or custom events (`form-field` with native inputs, segmented bank control, switch, slider, confirmation dialog).
- `DESIGN.md` records the palette, component choices, deviations, and delivery bar.

`m3e-dialog` uses `display: contents` on the host and renders a fixed native dialog inside its shadow root. It must not sit in a card's default slot, because the card places that slot as fallback content inside its `content` slot; the confirmation dialog is rendered as a sibling of the project card. The sample picker uses a native `select` inside `m3e-form-field` because the `m3e-select` build in `@m3e/web` 2.14.1 renders an empty shadow root.

The pad keys and step cells are native buttons. They use the same token colors, state-layer opacity, focus ring, and shape scale as the m3e components. The step matrix keeps one tab stop and moves focus with arrow keys, `Home`, and `End` so a keyboard user does not have to tab through 256 cells.

## Localization Layer

`src/i18n/messages.ts` holds the English and Japanese dictionaries. English defines the key type and the Japanese dictionary is typed as a complete `Record<MessageKey, Message>`, so a missing translation fails the build. Messages are either strings with `{placeholders}` or functions for pluralisation.

- `src/i18n/translate.ts` resolves the language preference (`auto` follows `navigator.language`), keeps the active locale for non-React code, and exposes `t(key, params)`.
- `src/i18n/useT.ts` is the React binding. It re-renders on a language change, updates the module locale, and keeps `document.documentElement.lang` in sync.
- `src/main.tsx` applies the persisted preference before the first render, so the first paint is already in the right language.
- Status messages held in Zustand (`audio.message`, `sync.message`) store `{ key, params }` instead of finished strings, so existing banners re-translate when the language changes. Errors thrown by services are translated at throw time.

## State Layer

`src/store/useAppStore.ts` uses Zustand for UI/session state only:

- current project ID
- selected bank and pad
- MIDI inputs and monitor messages
- audio and sync status
- session settings such as master gain
- the transient result notice shown by the snackbar
- MIDI Learn state
- transient pad trigger feedback
- visible errors

Only the `settings` slice is persisted to browser localStorage. Audio blobs, decoded buffers, MIDI monitor history, active audio state, and transient pad feedback are intentionally kept out of persisted Zustand state.

`src/App.tsx` tracks project-selection intent separately from background refreshes. Only the latest IndexedDB refresh may update the rendered project, pads, and samples, so a completed save or sync cannot overwrite a newer user selection with stale data.

## Storage Layer

`src/services/storage.ts` wraps Dexie and IndexedDB tables:

- `projects`
- `pads`
- `samples`
- `sampleBlobs`
- `midiMappings`
- `syncMetadata`
- `sequencePatterns`
- `sequenceEvents`

Project creation seeds four banks of sixteen pads. Bank A includes an MPD218-style note preset for notes 36-51. The sequence tables were added in Dexie schema version 2, so existing local projects upgrade in place.

Pads are drawn bottom-up like the hardware: the row holding pads 13-16 is the top row and pad 1 is the lower-left pad, so MIDI note 36 and the `1` shortcut sit at the bottom-left corner. `padIndex` itself stays 0-first in storage; `src/utils/padLayout.ts` converts it to a grid placement, and the step matrix uses the same helper so each row label matches the pad above it.

Sample deletion runs in an IndexedDB transaction that removes the sample metadata and blob while clearing any pad assignments that referenced that sample. The UI also asks the audio engine to unload the decoded sample from memory.

Project deletion runs in an IndexedDB transaction that removes the project, pads, samples, sample blobs, sync metadata, sequence events, and sequence patterns for that local project. The UI stops active audio and unloads decoded samples for the project before deleting it.

## Audio Layer

`src/services/audio.ts` creates `AudioContext` only from the `Start Audio` user action. It decodes local sample blobs into `AudioBuffer`s, updates decoded sample duration metadata in IndexedDB, and sends sample channel data to `public/sample-worklet.js` when AudioWorklet is available. The editor activates the selected project in the audio engine: switching projects releases the previous project's voices and decoded samples, loads the new project's local blobs when audio is ready, and discards stale project loads or directly imported samples that finish decoding after another project becomes active. The Worklet processor handles one-shot and MIDI-gated voices, pitch, pan, velocity gain, start/end trimming, choke groups, sample unload, and short fades. If AudioWorklet loading fails, the same pad trigger, pad stop, stop-all, and sample unload path falls back to `AudioBufferSourceNode`.

`playPad` also accepts an optional AudioContext start time and gate length. The fallback path passes them to `AudioBufferSourceNode.start(when, offset, duration)` and schedules gain fades from that time. The Worklet receives a relative `delaySeconds` and a `gateSeconds`, schedules an absolute start frame and stop frame, and applies choke groups at the scheduled start instead of the message arrival time.

## Sequencer Layer

`src/services/sequencer.ts` runs the pattern transport. It is session state, not persisted Zustand state: the service holds the active project, pads, sequence events, BPM, and playhead and exposes a stable snapshot to the React panel through `useSyncExternalStore`.

- The transport uses a 25 ms `window.setInterval` and schedules every step inside a 100 ms lookahead against `AudioContext.currentTime`.
- `planSequenceSteps` in `src/utils/sequencer.ts` maps absolute step indexes to pattern positions, caps the work per tick, and skips a stale backlog after background-tab throttling instead of firing missed notes.
- Playback calls `audioEngine.playPad(pad, velocity, { when, gateSeconds })`. One-shot pads play their full playback window; gated pads use the event's `lengthSteps` as the gate, and the transport releases still-sounding gates when it stops.
- Live pad, keyboard, and MIDI hits route through `src/services/padTrigger.ts`. When Record is armed during playback, `noteLiveHit` quantizes the hit to the nearest 16th-note step and upserts it through `storage.saveSequenceEvent`, which enforces one event per pattern, pad, and step.
- Events whose pad has no assigned sample are skipped at playback time.

Sequence patterns and events are not part of the PocketBase sync payload. They are included in `.webmpc.json` export/import, with fresh IDs and pad references remapped on import.

## MIDI Layer

`src/services/midi.ts` wraps Web MIDI:

- requests access from a user action
- lists inputs
- updates UI state when browser MIDI input ports change
- subscribes to note and control messages
- treats note-on velocity zero as note-off in labels
- feeds messages to the monitor and pad trigger logic
- tracks gated note-on events by input ID, channel, and note so note-off stops the original pad even if its mapping changes
- releases held MIDI pads when inputs refresh, disconnect, or the current project changes
- reapplies stored MIDI mapping presets such as the MPD218 default

MIDI Learn updates the selected pad's note mapping in IndexedDB.

## Sync Layer

`src/services/sync.ts` uses PocketBase only when `VITE_POCKETBASE_URL` is configured. Local IndexedDB remains authoritative while playing. Manual sync uploads project metadata, pads, sample metadata, and sample files. When a newly created remote record is linked locally, sync updates only the current project's `remoteId` so local edits made while the network request was in flight are preserved. The same service can list remote projects and restore one as a new local IndexedDB project, preserving existing local data while relinking the restored copy to the remote record. Sync and restore update the `syncMetadata` table with local last-sync and remote updated timestamps. When the remote timestamp is newer, sync avoids overwriting it and asks the user to restore the remote copy instead.

The Docker frontend uses `/pb` as its default PocketBase base URL. nginx removes that prefix and proxies requests to the Compose PocketBase service, keeping browser sync traffic on the same origin when the frontend is exposed through Tailscale Serve HTTPS.

## Import / Export

`src/services/exportImport.ts` exports `.webmpc.json` bundles with metadata, sequence patterns and events, and sample blobs encoded as data URLs. Import creates new project, pad, sample, pattern, and event IDs to avoid overwriting existing local projects.

## File intake

`src/services/sampleIntake.ts` is the single path a file takes into a project, shared by the picker and by a drop:

- rejects a file that is not audio or is empty before any write;
- looks the SHA-256 up first, so importing the same bytes twice reuses the row and the blob instead of doubling storage;
- decodes through the engine when audio is running, otherwise probes with an `OfflineAudioContext`, and deletes the row it just wrote when the file cannot be decoded;
- `assignSampleToPad` keeps a trim that still fits the new sample, resets it and reports when it does not, and keeps the pad's seven sound parameters on a clear.

`src/utils/droppedFiles.ts` classifies a dropped file by name and type only: `.json` is a project candidate (validated by the importer), audio by type or extension, everything else is unsupported and named in the error.

## Microphone capture

`src/services/micRecorder.ts` is the third way a sample enters a project, and it reuses `sampleIntake.ts` after the audio is a file:

- `src/services/micMeter.ts` reads the live input for the waveform: it opens its own `AudioContext` with the take and closes it with the take, because recording has to work before `Start audio` and the playback context must never be created outside a gesture. A refused context only removes the drawing.
- `getUserMedia` runs with `echoCancellation`, `noiseSuppression`, and `autoGainControl` off. A sampler has to keep what the microphone heard; the browser's speech processing removes exactly the sustained noise a hi-hat is made of and rides the level of a drum take.
- The stream goes to `MediaRecorder` (Opus in WebM on Chrome, AAC in MP4 on Safari, whichever `isTypeSupported` admits first). The container is temporary: `OfflineAudioContext.decodeAudioData` turns it into channel data, and `src/utils/wav.ts` writes 16-bit PCM WAV, so a recording is stored exactly like an imported file and its length comes from the samples rather than from a container header.
- The decoded length also decides the outcome: under 50 ms is a button press, not a take, and is rejected before any row is written.
- The chosen device lives in `UserSettings.micDeviceId` (`src/utils/settings.ts`), persisted with the rest of the settings in `webmpc-settings`. `src/utils/micInputs.ts` decides whether that id still exists: before the origin holds permission, `enumerateDevices` reports one input with an empty id and no label, so a saved id is only abandoned once the browser is naming real devices. When it is gone, the default input is opened, the preference is cleared, and the notice says so.
- Permission is asked from the picker, not from the record button. `src/utils/micInputs.ts` (`shouldAskForMicPermission`) allows the question only while the Permissions API is neither `granted` nor `denied` and no input has a label; `requestMicPermission` opens the default input and stops its tracks at once, so the system's recording indicator does not stay on. The list is read again after the answer, which is what makes the names readable. A refusal is remembered and the panel explains how to unblock the site instead of prompting again.
- Nothing here starts the playback engine: decoding uses an `OfflineAudioContext`, so a recording can be made before `Start audio`, and the pad plays the take once audio is running.

## PWA Layer

`vite.config.ts` configures Vite PWA with an app manifest rooted at `/` and auto-updating service worker registration. The generated precache includes the public `sample-worklet.js` asset so installed/offline Chrome sessions can still load the AudioWorklet script.
