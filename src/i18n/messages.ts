/**
 * User-facing messages. `en` is the source of the key set and `ja` must cover
 * every key; `src/i18n/translate.test.ts` checks parity and placeholders.
 */

import { joinJapanese } from "../utils/japanese";

export type TranslateParams = Record<string, string | number>;
export type Message = string | ((params: TranslateParams) => string);

const number = (value: string | number | undefined): number => Number(value ?? 0);
const text = (value: string | number | undefined): string => String(value ?? "");

export const en = {
  "app.title": "WebMPC — local-first sampler",
  "app.titleProject": ({ name }) => `${name} · WebMPC`,
  "app.description":
    "WebMPC is a local-first browser sampler for Chrome, USB MIDI controllers, and touch pads. Projects, samples, and sequences stay in your browser.",
  "app.skipToContent": "Skip to content",
  "app.subtitle": "Local-first sampler for Chrome, MPD218, and touch pads",
  "app.loadingProjects": "Loading projects",
  "app.loadingSettings": "Loading settings",
  "app.errorTitle": "Something went wrong",
  "app.dismissError": "Dismiss error",
  "app.crashTitle": "This screen stopped",
  "app.crashBody": "Your projects and samples are stored in this browser and were not affected. If a reload brings this screen back, close the project that was open, or reset the local data below.",
  "app.crashReload": "Reload",
  "app.crashClearSelection": "Close the open project and reload",
  "app.crashReset": "Reset local data",
  "app.crashResetConfirm":
    "This deletes every project and sample stored in this browser. It cannot be undone. Continue?",
  "app.crashResetHint":
    "Reset only if you have nothing to keep, or you exported the projects you need.",
  "app.projectsLabel": "Projects",
  "app.openSettings": "Settings and data",
  "app.closeSettings": "Close settings",
  "app.settingsTitle": "Projects and settings",
  "error.app.init": "Unable to initialize app.",
  "error.storage.quota":
    "This browser is out of storage space, so nothing was saved. The projects already here are intact. Delete a sample or a project, or export a project first, then try again.",
  "error.storage.unavailable":
    "This browser will not let the app store data locally, so nothing can be saved or played. Private browsing and some managed browser profiles block it. Open the app in a normal window, or allow site data for this page, then reload.",
  "error.storage.blocked":
    "Another tab is holding an older version of the local database. Close the other WebMPC tabs, then reload this one.",

  "projects.title": "Projects",
  "projects.count": ({ count }) => `${number(count)} ${number(count) === 1 ? "project" : "projects"}`,
  "projects.newName": "Project name",
  "projects.create": "Create",
  "projects.creating": "Creating…",
  "projects.empty": "Create a project, then assign samples to pads.",
  "projects.deleteAria": ({ name }) => `Delete ${text(name)}`,
  "projects.deleteTitle": "Delete project?",
  "projects.deleteMessage": ({ name }) =>
    `Delete "${text(name)}" and all of its local pads, samples, and sequence steps? This cannot be undone.`,
  "projects.deleteConfirm": "Delete",
  "projects.defaultName": "New project",
  "error.project.create": "Unable to create project.",
  "error.project.open": "Unable to open project.",
  "error.project.delete": "Unable to delete project.",
  "error.project.notFound": "Project not found.",
  "error.data.changedElsewhere":
    "That record was changed or deleted in another tab, so this edit was not saved. Reload the page to pick up the latest data.",
  "error.project.update": "Unable to update project.",
  "error.project.loadAudio": "Unable to load project audio.",
  "error.project.import": "Unable to import project.",
  "error.project.export": "Unable to export project.",

  "audio.title": "Audio",
  "audio.start": "Start audio",
  "audio.restart": "Restart audio",
  "audio.stopAll": "Stop all",
  "audio.status.stopped": "Audio stopped",
  "audio.status.worklet": "Audio ready",
  "audio.status.buffer": "Audio ready",
  "audio.status.resumePending": "Audio initialized. If nothing plays, tap a pad.",
  "audio.status.interrupted": "Audio interrupted. Restart audio to keep playing.",
  "audio.status.blocked": "Audio is blocked by the browser",
  "error.audio.start": "Unable to start audio.",
  "error.audio.blocked":
    "The browser did not let audio start. Allow sound for this page from the address-bar icon, then press Start audio again.",
  "error.audio.notStarted": "Start audio before loading samples.",
  "error.audio.playNotStarted": "Start audio before playing.",
  "error.audio.sampleMissing": ({ name }) => `Missing local sample data for ${text(name)}.`,
  "error.audio.sampleNotLoaded": "Sample is not loaded into the audio engine.",
  "error.audio.sampleLoading": "The sample is still loading.",

  "project.none": "No project selected",
  "project.noneHint": "Create or import a project to start assigning samples.",
  "project.noneHintExisting": ({ count }) =>
    `${number(count)} ${number(count) === 1 ? "project is" : "projects are"} stored in this browser. Open one from the list to start.`,
  "project.openList": "Open a project",
  "project.createFirst": "Create a project",
  "project.importFirst": "Import from a file",
  "project.dropHint": "You can also drop a .webmpc.json file anywhere on this screen.",
  "drop.title": "Drop to load",
  "drop.hint": "Audio lands on the pad under the pointer · a project file opens as a new project",
  "drop.titlePad": ({ pad }) => `Load into pad ${text(pad)}`,
  "drop.hintPad": "Release to replace this pad's sound · the previous sound can be put back",
  "sample.dropHint": "You can also drop audio files onto the pad surface.",
  "project.importSuffix": " import",
  "project.summary": ({ bpm, version }) => `${bpm} BPM · version ${version}`,
  "project.name": "Current project name",
  "project.stageLabel": "Pad surface and pattern",
  "project.paneSwitch": "Show",
  "project.panePads": "Pads",
  "project.panePattern": "Pattern",
  "project.savedLocally": "Changes are saved in this browser as you make them.",
  "project.bpm": "BPM",
  "project.bpmRange": "20–300",
  "project.bpmError": "Enter a BPM between 20 and 300.",

  "pads.title": "Pads",
  "pads.noSamples": "Load a sample to give these pads a sound.",
  "pads.bank": "Bank",
  "pads.shortcutsSummary": "Keyboard shortcuts",
  "pads.hintReady": "Click a pad or use 1–4, Q W E R, A S D F, Z X C V. Arrow keys move between pads.",
  "pads.hintNoAudio": "Click Start audio to hear pads and record.",
  "pads.bankGrid": ({ bank }) => `Pads, bank ${text(bank)}`,
  "error.pad.play": "Unable to play pad.",
  "error.pad.notFound": "Pad not found.",
  "error.pad.identity": "Pad identity cannot be changed.",
  "error.pad.projectMissing": "Pad project does not exist.",
  "error.pad.sampleCrossProject": "Assigned sample does not belong to this project.",
  "error.pad.update": "Unable to update pad.",
  "error.pad.projectMismatch": "Pad does not belong to this project.",

  "pad.sample.empty": "Empty",
  "pad.midi.none": "No MIDI",
  "pad.midi.number": ({ note }) => `MIDI ${note}`,
  "pad.aria": ({ pad, sample, midi, shortcut, level }) =>
    `Pad ${text(pad)}, ${text(sample)}, ${text(midi)}${shortcut ? `, shortcut ${text(shortcut)}` : ""}${
      level ? `, ${text(level)}` : ""
    }`,
  "pad.gainDb": ({ value }) => `${text(value)} dB`,
  "pad.gainMuted": "Muted",

  "sample.title": "Sample",
  "sample.learnNeedsMidi": "Enable MIDI and connect a device to learn a note.",
  "sample.learn": "MIDI Learn",
  "sample.learning": "Learning…",
  "sample.cancel": "Cancel",
  "sample.pad": ({ pad }) => `Pad ${text(pad)}`,
  "sample.midiNote": ({ note }) => `MIDI note ${note}`,
  "sample.midiUnmapped": "No MIDI note mapped",
  "sample.waitingNote": "waiting for note",
  "sample.clearMidi": "Clear note",
  "sample.importAudio": "Import sample",
  "sample.clearSample": "Clear sample",
  "sample.assigned": "Sample for this pad",
  "sample.previousPad": "Previous pad",
  "sample.copySound": "Copy this sound",
  "sample.pasteSound": "Paste the copied sound",
  "sample.clipboardSource": ({ pad }) => `Copied from pad ${text(pad)}`,
  "sample.nextPad": "Next pad",
  "sample.emptyOption": "None",
  "sample.unknownType": "unknown type",
  "sample.delete": "Delete sample",
  "sample.library": ({ count, size, unused }) =>
    `Sample library: ${number(count)} · ${text(size)}${number(unused) > 0 ? ` · ${number(unused)} unused` : ""}`,
  "sample.libraryHint":
    "Every file in this project. A sample no pad uses takes up space and can be deleted here.",
  "sample.libraryEmpty": "No samples yet. Import an audio file to fill the library.",
  "sample.libraryUnused": "unused",
  "sample.libraryUsedBy": ({ pads }) => `used by ${text(pads)}`,
  "sample.libraryDeleteAria": ({ name }) => `Delete ${text(name)}`,
  "sample.libraryFreed": ({ name, size }) => `Deleted ${text(name)} and freed ${text(size)}.`,
  "sample.cleared": ({ pad }) => `Cleared the sample from pad ${text(pad)}.`,
  "sample.reused": ({ name }) =>
    `${text(name)} is already in this project, so the existing copy is used.`,
  "sample.field.gain": "Gain",
  "sample.field.pan": "Pan",
  "sample.field.pitch": "Pitch",
  "sample.field.start": "Start ms",
  "sample.field.end": "End (ms, 0 = end)",
  "sample.trimStartError": "Start must be before the sample ends.",
  "sample.trimEndError": "End must be after Start.",
  "sample.paramsSummary": "Gain, pan, pitch, trim, and choke",
  "sample.paramsSummaryChanged": ({ count }) => `Pad settings (${text(count)} changed)`,
  "sample.resetPad": "Reset to the default sound",
  "sample.resetPadDefault": "Every setting is still at its default.",
  "sample.range.gain": "0 to 1.5 in 0.05 steps; 1 is 0 dB",
  "sample.range.pan": "-1 is hard left, 1 is hard right",
  "sample.range.pitch": "-24 to 24 semitones",
  "sample.range.start": ({ duration }) => `0 to ${text(duration)} ms`,
  "sample.range.end": ({ duration }) => `0 plays to the end; at most ${text(duration)} ms`,
  "sample.range.note": "0 to 127",
  "sample.clamped": ({ applied }) => `Out of range, so it was set to ${text(applied)}.`,
  "sample.trimAdjusted": ({ start, end }) =>
    `The previous trim did not fit this sample, so it was set to ${text(start)}-${text(end)} ms.`,
  "sample.clearKept": ({ count }) => `Sample cleared. The pad keeps ${text(count)} sound settings; use the reset to clear them.`,
  "sample.gestureHints": "Pads in the same choke group cut each other off. A one-shot plays to its end after release.",
  "sample.field.note": "MIDI note",
  "sample.field.choke": "Choke group",
  "sample.field.chokeNone": "None",
  "sample.field.oneShot": "One-shot",
  "sample.deleteTitle": "Delete sample?",
  "sample.deleteMessage": ({ name, pads, hits }) => {
    // Deleting a sample also deletes every step that played it. The dialog named
    // the pads and stopped there, so the pattern lost hits the user was never
    // told about.
    const base = `Delete "${text(name)}" and clear it from ${text(pads)}?`;
    const loss = hits === 0 ? "" : ` ${hits} step${hits === 1 ? "" : "s"} in this pattern go with it.`;
    return `${base}${loss} This cannot be undone.`;
  },
  "sample.deletePadsFallback": "the pads using it",
  "sample.deleteConfirm": "Delete sample",
  "error.sample.import": "Unable to import sample.",
  "error.drop.oneProject": "Drop one project file at a time. Remove the other files and try again.",
  "error.drop.needsProject": "Create or open a project first, then drop the audio file on a pad.",
  "error.drop.unsupported": ({ name }) => `${text(name)} is not an audio file or a project file, so it was not read.`,
  "error.sample.decode": ({ name }) =>
    `Could not decode ${text(name)} as audio. The file may be corrupt.`,
  "error.sample.delete": "Unable to delete sample.",
  "error.sample.notAudio": "Sample file must be an audio file.",
  "error.sample.empty": "Sample file must not be empty.",
  "error.sample.dataUrl": "Sample data URL must be an audio base64 data URL.",

  "midi.title": "MIDI",
  "midi.applyPreset": "Apply MPD218",
  "midi.requesting": "Requesting MIDI…",
  "midi.refresh": "Refresh MIDI",
  "midi.enable": "Enable MIDI",
  "midi.enableAria": "Enable MIDI — the controller is not connected yet",
  "midi.deniedAria": "MIDI permission was refused — open the settings to see why",
  "midi.available": "Web MIDI is supported in this browser",
  "midi.unavailable": "Web MIDI unavailable in this browser",
  "midi.denied": "Web MIDI permission was not granted. Allow MIDI for this site, then retry.",
  "midi.noInputs": "No inputs",
  "midi.notEnabled": "MIDI has not been enabled in this session yet.",
  "midi.monitorEmpty": "No MIDI messages yet.",
  "midi.noteOn": ({ note, velocity }) => `Note on ${note} velocity ${velocity}`,
  "midi.noteOff": ({ note }) => `Note off ${note}`,
  "midi.cc": ({ cc, value }) => `CC ${cc} value ${value}`,
  "midi.aftertouch": ({ value }) => `Aftertouch value ${value}`,
  "midi.sysex": "SysEx message",
  "midi.unknown": ({ command, data1, data2 }) => `MIDI ${command} ${data1} ${data2}`,
  "error.midi.unavailable": "Web MIDI is not available in this browser.",
  "error.midi.learn": "Unable to save MIDI Learn mapping.",
  "error.midi.timeout":
    "The browser did not answer the MIDI request. It may not support Web MIDI, or the permission prompt was dismissed.",
  "error.midi.trigger": "Unable to trigger MIDI pad.",
  "error.midi.permissionDenied": "MIDI access was not granted. Allow MIDI for this site and try again.",
  "error.midi.enable": "Unable to enable MIDI.",
  "error.midi.applyMapping": "Unable to apply MIDI mapping.",
  "error.midi.mappingExists": ({ name }) => `MIDI mapping "${text(name)}" already exists.`,
  "error.midi.mappingMissing": ({ name }) => `MIDI mapping "${text(name)}" was not found.`,
  "error.midi.mappingRequired": "MIDI mapping requires an ID and name.",
  "error.midi.mappingDuplicateTarget": "MIDI mapping contains an invalid or duplicate target.",

  "sequencer.title": "Pattern",
  "sequencer.play": "Play",
  "sequencer.stop": "Stop",
  "sequencer.record": "Record",
  "sequencer.recording": "Recording",
  "sequencer.playing": "Playing",
  "sequencer.stopped": "Stopped",
  "sequencer.clear": "Clear",
  // The pattern is one bar of sixteenths; nothing else in the UI said so, and a
  // first-time reader looked for a way to make eight bars.
  // The bank is named because the grid draws only that bank, and the rest of the
  // pattern is counted separately: an empty grid over a project whose other banks
  // hold eight hits used to read "0 hits" while all eight played.
  "sequencer.toolbarCounts": ({ steps, bank, hits, others }) =>
    [
      number(steps) === 16 ? "1 bar of 16ths" : `${number(steps)} steps`,
      `bank ${bank}`,
      `${number(hits)} ${number(hits) === 1 ? "hit" : "hits"}`,
      number(others) > 0 ? `+${number(others)} in other banks` : ""
    ]
      .filter(Boolean)
      .join(" · "),
  "sequencer.loading": "Loading pattern…",
  "sequencer.stepWithoutSample":
    "Pad {pad} has no sample, so this step will be silent. Load a sample and assign it to the pad.",
  "sequencer.cellTitleOn": ({ pad, step, level }) => `Pad ${text(pad)}, step ${text(step)}, strength ${text(level)}%`,
  "sequencer.cellTitleDormant": ({ pad, step, level }) =>
    `Pad ${text(pad)}, step ${text(step)}, strength ${text(level)}%, no sample assigned`,
  "sequencer.armed": "notes snap to the nearest step",
  "sequencer.armedIdle": "start playback to record",
  "sequencer.recordArmed": "Armed",
  "sequencer.stopRecording": "Stop recording",
  "sequencer.disarm": "Disarm recording",
  "sequencer.grid": "Step grid",
  "sequencer.padColumn": "Pad",
  "sequencer.stepColumn": ({ step }) => `Step ${step}`,
  // A dot in the step-number row: this step holds a hit the visible bank cannot
  // draw, so an empty grid over a playing pattern says where the sound is.
  "sequencer.stepOtherBank": "also holds a hit in another bank",
  "sequencer.noSample": "No sample assigned",
  "sequencer.empty": "none",
  "sequencer.cellAria": ({ pad, step }) => `Pad ${pad}, step ${step}`,
  "sequencer.cellAriaOn": ({ pad, step, level }) => `Pad ${pad}, step ${step}, set, strength ${level}%`,
  "sequencer.cellAriaDormant": ({ pad, step, level }) =>
    `Pad ${pad}, step ${step}, set, strength ${level}%, no sample assigned`,
  "sequencer.dormantHits": ({ hits }) => `${hits} with no sample`,
  "sequencer.hintNoAudio":
    "Click a cell to toggle a step, or shift-click it to raise its strength. Click Start audio before playing or recording the sequence.",
  // Says what the action removes, which is not what the grid shows: clearing
  // from a bank that looks empty still deletes the other banks' hits, and an
  // undo is offered for nine seconds afterwards, so the dialog must not claim
  // the deletion is final.
  "sequencer.clearTitle": "Clear pattern?",
  "sequencer.clearMessage": ({ hits, others }) =>
    `Remove all ${number(hits)} hits from this pattern?${number(others) > 0 ? ` ${number(others)} of them are in other banks, off this grid.` : ""} You can undo for a few seconds afterwards.`,
  "error.sequence.load": "Unable to load the sequence.",
  "error.sequence.start": "Unable to start the sequence.",
  "error.sequence.noProject": "Select a project before playing the sequence.",
  "error.sequence.audio": "Start audio before playing the sequence.",
  "error.sequence.patternMismatch": "Sequence pattern does not belong to this project.",
  "error.sequence.stepRange": "Sequence step is out of range.",

  "sync.title": "Sync",
  "sync.now": "Sync now",
  "sync.loadRemote": "Load remote",
  "sync.lastSynced": ({ time }) => `Last synced ${text(time)}`,
  "sync.notSynced": "Not synced yet",
  "sync.offline": "This device is offline. Syncing needs a connection; playback and editing keep working.",
  "sync.notSyncedOffline": "Not synced yet — no connection",
  "sync.email": "PocketBase email",
  "sync.password": "PocketBase password",
  "sync.signIn": "Sign in",
  "sync.signOut": "Sign out",
  "sync.sampleCount": ({ count }) => `${number(count)} ${number(count) === 1 ? "sample" : "samples"}`,
  "sync.restoreAria": ({ name }) => `Restore ${text(name)}`,
  "sync.restore": "Restore",
  "sync.status.configured": "PocketBase configured",
  "sync.status.notConfigured": "PocketBase is not configured",
  "sync.status.signedIn": "Signed in",
  "sync.status.signedOut": "Signed out",
  "sync.status.signInFirst": "Sign in before syncing",
  "sync.status.synced": ({ name }) => `Synced ${text(name)}`,
  "sync.status.syncing": "Syncing…",
  "sync.status.syncFailed": "Sync failed",
  "sync.status.loadingRemote": "Loading remote projects…",
  "sync.status.loaded": ({ count }) =>
    `Loaded ${number(count)} remote ${number(count) === 1 ? "project" : "projects"}`,
  "sync.status.remoteListFailed": "Remote list failed",
  "sync.status.restoring": "Restoring project…",
  "sync.status.restored": ({ name }) => `Restored ${text(name)}`,
  "sync.status.restoreFailed": "Restore failed",
  "sync.emptyRemote": "No remote projects yet.",
  "sync.conflict.remoteNewer":
    "Remote project is newer. Use Load remote and Restore to keep both copies.",
  "error.sync.notConfigured": "PocketBase URL is not configured.",
  "error.sync.signInToList": "Sign in before listing remote projects.",
  "error.sync.signInToRestore": "Sign in before restoring remote projects.",
  "error.sync.remoteFields": "Remote project is missing required WebMPC fields.",
  "error.sync.remoteInvalid": ({ detail }) =>
    `Remote project contains invalid WebMPC data: ${text(detail)}`,
  "error.sync.invalidData": "Remote project contains invalid WebMPC data.",
  "error.sync.missingBlob": "Missing sample file data.",
  "error.sync.upload": ({ name }) => `Unable to upload sample file ${text(name)}.`,
  "error.sync.signIn": "Unable to sign in.",
  "error.sync.sync": "Unable to sync.",
  "error.sync.listRemote": "Unable to list remote projects.",
  "error.sync.restore": "Unable to restore project.",
  "error.samples.missing": "Missing sample file data.",

  "settings.title": "Settings",
  "settings.masterGain": "Master gain",
  "settings.importExport": "Import and export",
  "settings.exportAria": "Export current project",
  "settings.export": "Export project",
  "settings.exporting": "Exporting…",
  "settings.import": "Import project",
  "settings.importAria": "Import project bundle",
  "settings.language": "Language",
  "settings.language.auto": "Auto (browser)",
  "settings.language.ja": "日本語",
  "settings.language.en": "English",
  "settings.storage": "Where your work is stored",
  "settings.storageHint":
    "Projects and samples are kept in this browser's storage on this device. Nothing is uploaded, so there is no copy anywhere else. Clearing the browser's site data, or the browser reclaiming space when the disk runs low, deletes them. Export a project to keep a copy you can restore.",
  "settings.storageUsage": ({ used, quota }) => `${text(used)} used of ${text(quota)} available`,
  "settings.storageUsageUnknown": "This browser does not report how much space the app uses.",
  "settings.storagePersisted": "This browser has agreed to keep the data when space runs low.",
  "settings.storageNotPersisted":
    "This browser may delete the data when space runs low. Export the projects you want to keep.",
  "settings.storageRequest": "Ask the browser to keep this data",
  "settings.storageRequested": "Storage is now protected from automatic cleanup.",
  "settings.storageRefused":
    "The browser did not grant protected storage. Keep an exported copy of anything you cannot lose.",

  "dialog.cancel": "Cancel",
  "dialog.close": "Close",

  "snackbar.projectDeleted": ({ name }) => `Deleted ${text(name)}.`,
  "snackbar.projectCreated": ({ name }) => `Created ${text(name)}.`,
  "snackbar.sampleDeleted": ({ name }) => `Deleted sample ${text(name)}.`,
  "snackbar.undo": "Undo",
  "snackbar.stepRemoved": ({ pad, step }) => `Removed step ${text(step)} on pad ${text(pad)}.`,
  "snackbar.padEmptyMidi": ({ bank, pad }) => `Pad ${text(bank)}${text(pad)} has no sample, so the controller is silent.`,
  "snackbar.midiNoteMoved": ({ note, bank, pad }) =>
    `Note ${text(note)} was in use by pad ${text(bank)}${text(pad)}; it belongs to the learned pad now.`,
  "snackbar.sequenceCleared": "Pattern cleared.",
  "snackbar.padReset": ({ pad }) => `${text(pad)} is back to its default sound.`,
  "snackbar.mappingApplied": "MPD218 mapping applied.",
  "snackbar.projectImported": ({ name }) => `Imported ${text(name)}.`,
  "snackbar.projectExported": ({ name }) => `Exported ${text(name)}.`,
  "snackbar.projectExportedDetached": ({ name, count }) =>
    `Exported ${text(name)}. ${number(count)} pad${number(count) === 1 ? "" : "s"} pointed at a sample that no longer exists, so they were written empty.`,
  "snackbar.projectExists": "A project with that name already exists.",
  "snackbar.sampleImported": ({ name }) => `Imported ${text(name)}.`,
  "snackbar.sampleImportedReplaced": ({ name, pad, previous }) =>
    `Imported ${text(name)} and replaced ${text(previous)} on pad ${text(pad)}.`,
  "snackbar.sampleImportedTrimAdjusted": ({ name, end }) =>
    `Imported ${text(name)}; the previous trim did not fit, so it now plays 0-${number(end)} ms.`,
  "snackbar.samplesImported": ({ count, name, pad }) =>
    `Imported ${number(count)} files; ${text(name)} is on pad ${text(pad)}.`,
  "snackbar.audioNeeded": "Start audio first to hear pads.",
  "snackbar.transportNeedsAudio": "Start audio to play or record the pattern.",
  "snackbar.audioStarted": "Audio started. Press play to run the pattern.",
  "snackbar.midiCleared": "Note assignment cleared.",
  "snackbar.padEmpty": "This pad has no sample. Import one from the Sample card and assign it.",
  "snackbar.padSoundCopied":
    "Copied the sound of pad {pad}. Choose the pad to paste onto, then paste.",
  "snackbar.padSoundPasted": "Pasted the sound of pad {source} onto pad {target}.",
  "snackbar.dataChangedElsewhere":
    "This project was changed or deleted in another tab, so this tab reloaded the latest data.",
  "snackbar.projectMissing":
    "The project you had open is no longer here, so nothing was opened. Choose one from the project list, or create a new one.",

  "format.unknownDuration": "Unknown duration",
  "format.unknownTime": "Unknown time",
  "format.updatedUnknown": "Updated unknown",
  "format.unnamedSample": "Unnamed sample",

  "error.samples.load": ({ count, names, remaining }) =>
    `Unable to load ${number(count)} ${number(count) === 1 ? "sample" : "samples"}: ${text(names)}${
      number(remaining) > 0 ? `, and ${number(remaining)} more` : ""
    }`,
  "error.samples.export": ({ count, names, remaining }) =>
    `Unable to export missing sample file data for ${number(count)} ${
      number(count) === 1 ? "sample" : "samples"
    }: ${text(names)}${number(remaining) > 0 ? `, and ${number(remaining)} more` : ""}`,
  "error.samples.restore": ({ count, names, remaining }) =>
    `Unable to restore missing remote sample file data for ${number(count)} ${
      number(count) === 1 ? "sample" : "samples"
    }: ${text(names)}${number(remaining) > 0 ? `, and ${number(remaining)} more` : ""}`,
  "error.samples.upload": ({ count, names, remaining }) =>
    `Unable to upload missing sample file data for ${number(count)} ${
      number(count) === 1 ? "sample" : "samples"
    }: ${text(names)}${number(remaining) > 0 ? `, and ${number(remaining)} more` : ""}`,

  "error.bundle.invalidJson": "The project file is not in a valid format.",
  "error.bundle.unsupportedFormat": "Unsupported project export format.",
  "error.bundle.missingExportMeta": "Project bundle is missing export metadata.",
  "error.bundle.missingProjectMeta": "Project bundle is missing project metadata.",
  "error.bundle.missingArrays": "Project bundle is missing pad, sample, or MIDI mapping arrays.",
  "error.bundle.invalidPads": "Project bundle contains invalid pad data.",
  "error.bundle.invalidSamples": "Project bundle contains invalid sample data.",
  "error.bundle.invalidMidiMappings": "Project bundle contains invalid MIDI mapping data.",
  "error.bundle.invalidPatterns": "Project bundle contains invalid sequence pattern data.",
  "error.bundle.invalidEvents": "Project bundle contains invalid sequence event data.",
  "error.bundle.otherProject": "Project bundle contains data for a different project.",
  "error.bundle.missingPads": "Project bundle must contain one pad for each bank position.",
  "error.bundle.duplicateNotes": "Project bundle contains duplicate MIDI note assignments.",
  "error.bundle.missingSampleRefs": "Project bundle contains pad sample references that do not exist.",
  "error.bundle.duplicatePatterns": "Project bundle contains invalid or duplicate sequence pattern data.",
  "error.bundle.duplicateEvents": "Project bundle contains invalid or duplicate sequence event data.",
  "error.bundle.padOwnedByOther": "Project bundle contains a pad ID owned by another project.",
  "error.bundle.sampleOwnedByOther": "Project bundle contains a sample ID owned by another project.",
  "error.bundle.patternOwnedByOther": "Project bundle contains a sequence pattern ID owned by another project.",
  "error.bundle.mappingOwnedByOther": "Project bundle contains a MIDI mapping ID owned by another mapping.",
  "error.bundle.invalidProjectMeta": "Project bundle contains invalid project metadata.",
  "error.bundle.duplicatePads": "Project bundle contains invalid or duplicate pad data.",
  "error.bundle.duplicateSamples": "Project bundle contains invalid or duplicate sample data.",
  "error.bundle.missingSampleFile": ({ name }) => `Project bundle is missing sample file data for ${text(name)}.`,
  "error.bundle.sampleSizeMismatch": ({ name }) =>
    `Project bundle sample file size does not match metadata for ${text(name)}.`,
  "error.bundle.sampleHashMismatch": ({ name }) =>
    `Project bundle sample file hash does not match metadata for ${text(name)}.`
} satisfies Record<string, Message>;

export type MessageKey = keyof typeof en;

export const ja: Record<MessageKey, Message> = {
  "app.title": "WebMPC — ローカルファースト・サンプラー",
  "app.titleProject": ({ name }) => `${name} · WebMPC`,
  "app.description":
    "WebMPC は Chrome・USB MIDI コントローラー・タッチ操作のパッドで使えるローカルファーストのブラウザサンプラーです。プロジェクト・サンプル・シーケンスはブラウザ内に保存されます。",
  "app.skipToContent": "本文へスキップ",
  "app.subtitle": "Chrome・MPD218・タッチ操作のパッドに対応したローカルファーストサンプラー",
  "app.loadingProjects": "プロジェクトを読み込み中",
  "app.loadingSettings": "設定を読み込み中",
  "app.errorTitle": "エラーが発生しました",
  "app.dismissError": "エラーを閉じる",
  "app.crashTitle": "画面の表示が中断されました",
  "app.crashBody": "プロジェクトとサンプルはこのブラウザに保存されているため失われていません。再読み込みしてもこの画面に戻る場合は、開いていたプロジェクトを閉じるか、下のローカルデータ初期化をお試しください。",
  "app.crashReload": "再読み込み",
  "app.crashClearSelection": "開いていたプロジェクトを閉じて再読み込み",
  "app.crashReset": "ローカルデータを初期化",
  "app.crashResetConfirm":
    "このブラウザに保存されているすべてのプロジェクトとサンプルを削除します。元に戻せません。実行しますか？",
  "app.crashResetHint": "残したいデータがない場合か、必要なプロジェクトを書き出し済みの場合だけ実行してください。",
  "app.projectsLabel": "プロジェクト",
  "app.openSettings": "設定とデータ",
  "app.closeSettings": "設定を閉じる",
  "app.settingsTitle": "プロジェクトと設定",
  "error.app.init": "アプリを初期化できませんでした。",
  "error.storage.quota":
    "ブラウザの保存領域が不足しているため保存できませんでした。既存のプロジェクトはそのまま残っています。サンプルかプロジェクトを削除するか、プロジェクトを書き出してから再試行してください。",

  "error.storage.unavailable":
    "このブラウザではローカル保存が許可されておらず、データを保存も再生もできません。プライベートモードや管理されたブラウザではブロックされることがあります。通常のウィンドウで開くか、このページのサイトデータを許可してから再読み込みしてください。",
  "error.storage.blocked":
    "ほかのタブが古いバージョンのローカルデータベースを開いています。ほかの WebMPC のタブを閉じてから、このタブを再読み込みしてください。",
  "projects.title": "プロジェクト",
  "projects.count": ({ count }) => `${number(count)} 件`,
  "projects.newName": "新しいプロジェクト名",
  "projects.create": "作成",
  "projects.creating": "作成中…",
  "projects.empty": "プロジェクトを作成して、パッドにサンプルを割り当てましょう。",
  "projects.deleteAria": ({ name }) => joinJapanese(text(name), "を削除"),
  "projects.deleteTitle": "プロジェクトを削除しますか？",
  "projects.deleteMessage": ({ name }) =>
    `「${text(name)}」と、そのパッド・サンプル・シーケンスをすべて削除しますか？この操作は取り消せません。`,
  "projects.deleteConfirm": "削除",
  "projects.defaultName": "新しいプロジェクト",
  "error.project.create": "プロジェクトを作成できませんでした。",
  "error.project.open": "プロジェクトを開けませんでした。",
  "error.project.delete": "プロジェクトを削除できませんでした。",
  "error.project.notFound": "プロジェクトが見つかりません。",
  "error.data.changedElsewhere":
    "ほかのタブでこのデータが変更または削除されたため、この編集は保存できませんでした。ページを再読み込みすると最新の状態になります。",
  "error.project.update": "プロジェクトを更新できませんでした。",
  "error.project.loadAudio": "プロジェクトの音声を読み込めませんでした。",
  "error.project.import": "プロジェクトを読み込めませんでした。",
  "error.project.export": "プロジェクトを書き出せませんでした。",

  "audio.title": "オーディオ",
  "audio.start": "オーディオを開始",
  "audio.restart": "オーディオを再起動",
  "audio.stopAll": "すべて停止",
  "audio.status.stopped": "オーディオ停止中",
  "audio.status.worklet": "オーディオ準備完了",
  "audio.status.buffer": "オーディオ準備完了",
  "audio.status.resumePending": "オーディオを初期化しました。音が出ないときはパッドをタップしてください。",
  "audio.status.interrupted": "オーディオが中断されました。再起動すると再生を続けられます。",
  "audio.status.blocked": "ブラウザにオーディオをブロックされています",
  "error.audio.start": "オーディオを開始できませんでした。",
  "error.audio.blocked":
    "ブラウザがオーディオの開始を許可しませんでした。アドレスバーのアイコンからこのページの音声を許可し、もう一度「オーディオを開始」を押してください。",
  "error.audio.notStarted": "サンプルを読み込む前にオーディオを開始してください。",
  "error.audio.playNotStarted": "再生する前にオーディオを開始してください。",
  "error.audio.sampleMissing": ({ name }) => `${text(name)} のローカルサンプルデータが見つかりません。`,
  "error.audio.sampleNotLoaded": "サンプルがオーディオエンジンに読み込まれていません。",
  "error.audio.sampleLoading": "サンプルを読み込み中です。",

  "project.none": "プロジェクトが選択されていません",
  "project.noneHint": "プロジェクトを作成または読み込んで、サンプルの割り当てを始めましょう。",
  "project.noneHintExisting": ({ count }) =>
    `このブラウザに ${number(count)} 件のプロジェクトが保存されています。一覧から開いてください。`,
  "project.openList": "プロジェクトを開く",
  "project.createFirst": "プロジェクトを作成",
  "project.importFirst": "プロジェクトファイルを読み込む",
  "project.dropHint": "この画面に .webmpc.json をドロップしても読み込めます。",
  "drop.title": "ドロップして読み込む",
  "drop.hint": "音声はポインタの下のパッドへ · プロジェクトファイルは新しいプロジェクトとして開きます",
  "drop.titlePad": ({ pad }) => `パッド ${text(pad)} に読み込む`,
  "drop.hintPad": "離すとこのパッドの音を置き換えます · 元に戻せます",
  "sample.dropHint": "パッド面に音声ファイルをドロップしても読み込めます。",
  "project.importSuffix": "（読み込み）",
  "project.summary": ({ bpm, version }) => `${bpm} BPM · バージョン ${version}`,
  "project.name": "現在のプロジェクト名",
  "project.stageLabel": "パッド面とパターン",
  "project.paneSwitch": "表示",
  "project.panePads": "パッド",
  "project.panePattern": "パターン",
  "project.savedLocally": "変更はこのブラウザに自動で保存されます。",
  "project.bpm": "BPM",
  "project.bpmRange": "20〜300",
  "project.bpmError": "BPM は 20〜300 の範囲で入力してください。",

  "pads.title": "パッド",
  "pads.noSamples": "パッドに音を割り当てるには、サンプルを読み込んでください。",
  "pads.bank": "バンク",
  "pads.shortcutsSummary": "キーボードショートカット",
  "pads.hintReady": "パッドをクリックするか、1〜4・Q W E R・A S D F・Z X C V で演奏できます。矢印キーでパッド間を移動できます。",
  "pads.hintNoAudio": "パッドを鳴らして録音するには、オーディオを開始してください。",
  "pads.bankGrid": ({ bank }) => `パッド、バンク ${text(bank)}`,
  "error.pad.play": "パッドを再生できませんでした。",
  "error.pad.notFound": "パッドが見つかりません。",
  "error.pad.identity": "パッドの識別情報は変更できません。",
  "error.pad.projectMissing": "パッドのプロジェクトが存在しません。",
  "error.pad.sampleCrossProject": "割り当てられたサンプルはこのプロジェクトのものではありません。",
  "error.pad.update": "パッドを更新できませんでした。",
  "error.pad.projectMismatch": "パッドはこのプロジェクトのものではありません。",

  "pad.sample.empty": "なし",
  "pad.midi.none": "MIDI 未設定",
  "pad.midi.number": ({ note }) => `MIDI ${note}`,
  "pad.aria": ({ pad, sample, midi, shortcut, level }) =>
    `パッド ${text(pad)}、${text(sample)}、${text(midi)}${
      shortcut ? `、ショートカット ${text(shortcut)}` : ""
    }${level ? `、${text(level)}` : ""}`,
  "pad.gainDb": ({ value }) => `${text(value)} dB`,
  "pad.gainMuted": "消音",

  "sample.title": "サンプル",
  "sample.learnNeedsMidi": "MIDI を有効にしてデバイスを接続すると、ラーニングでノートを割り当てられます。",
  "sample.learn": "MIDI ラーニング",
  "sample.learning": "ラーニング中…",
  "sample.cancel": "キャンセル",
  "sample.pad": ({ pad }) => `パッド ${text(pad)}`,
  "sample.midiNote": ({ note }) => `MIDI ノート ${note}`,
  "sample.midiUnmapped": "MIDI ノート未設定",
  "sample.waitingNote": "ノート待機中",
  "sample.clearMidi": "ノート解除",
  "sample.importAudio": "サンプルを読み込む",
  "sample.clearSample": "サンプルを解除",
  "sample.assigned": "このパッドのサンプル",
  "sample.previousPad": "前のパッド",
  "sample.copySound": "この音をコピー",
  "sample.pasteSound": "コピーした音を貼り付ける",
  "sample.clipboardSource": ({ pad }) => `コピー元: パッド ${text(pad)}`,
  "sample.nextPad": "次のパッド",
  "sample.emptyOption": "未割り当て",
  "sample.unknownType": "種類不明",
  "sample.delete": "サンプルを削除",
  "sample.library": ({ count, size, unused }) =>
    `サンプル在庫: ${number(count)} 件 · ${text(size)}${number(unused) > 0 ? ` · 未使用 ${number(unused)} 件` : ""}`,
  "sample.libraryHint":
    "このプロジェクトのファイル一覧です。どのパッドも使っていないサンプルは容量を占めるので、ここから削除できます。",
  "sample.libraryEmpty": "まだサンプルがありません。音声ファイルを読み込むと在庫に並びます。",
  "sample.libraryUnused": "未使用",
  "sample.libraryUsedBy": ({ pads }) => `${text(pads)} で使用`,
  "sample.libraryDeleteAria": ({ name }) => `${text(name)} を削除`,
  "sample.libraryFreed": ({ name, size }) => `「${text(name)}」を削除し、${text(size)} 空けました。`,
  "sample.cleared": ({ pad }) => `パッド ${text(pad)} のサンプルを解除しました`,
  "sample.reused": ({ name }) => `「${text(name)}」はこのプロジェクトに既にあるため、そのまま使います。`,
  "sample.field.gain": "ゲイン",
  "sample.field.pan": "パン",
  "sample.field.pitch": "ピッチ",
  "sample.field.start": "開始位置（ms）",
  "sample.field.end": "終了（ms・0=最後）",
  "sample.trimStartError": "開始位置はサンプルの長さより前にしてください。",
  "sample.trimEndError": "終了位置は開始位置より後にしてください。",
  "sample.paramsSummary": "ゲイン・パン・ピッチ・トリム・チョーク",
  "sample.paramsSummaryChanged": ({ count }) => `パッドの設定（${text(count)} 件変更）`,
  "sample.resetPad": "音作りを初期状態に戻す",
  "sample.resetPadDefault": "すべて初期値のままです。",
  "sample.range.gain": "0〜1.5・0.05 刻み、1 が 0 dB",
  "sample.range.pan": "−1 が左いっぱい、1 が右いっぱい",
  "sample.range.pitch": "−24〜24 半音",
  "sample.range.start": ({ duration }) => `0〜${text(duration)} ms`,
  "sample.range.end": ({ duration }) => `0 で最後まで、最長 ${text(duration)} ms`,
  "sample.range.note": "0〜127",
  "sample.clamped": ({ applied }) => `範囲外だったので ${text(applied)} にしました。`,
  "sample.trimAdjusted": ({ start, end }) =>
    `前のトリムがこのサンプルに収まらないため、${text(start)}〜${text(end)} ms に合わせました。`,
  "sample.clearKept": ({ count }) => `サンプルを解除しました。音作り ${text(count)} 項目は残しています。初期状態に戻すボタンで消せます。`,
  "sample.gestureHints": "同じチョークグループのパッドは同時に鳴りません。ワンショットは指を離しても最後まで鳴ります。",
  "sample.field.note": "MIDI ノート",
  "sample.field.choke": "チョークグループ",
  "sample.field.chokeNone": "なし",
  "sample.field.oneShot": "ワンショット",
  "sample.deleteTitle": "サンプルを削除しますか？",
  "sample.deleteMessage": ({ name, pads, hits }) => {
    // サンプルを消すと、その音を鳴らしていたステップも一緒に消えます。
    const base = `「${text(name)}」を削除し、${text(pads)} の割り当ても解除しますか？`;
    const loss = hits === 0 ? "" : `このパターンの${hits}か所のステップも一緒に消えます。`;
    return `${base}${loss}この操作は取り消せません。`;
  },
  "sample.deletePadsFallback": "使用中のパッド",
  "sample.deleteConfirm": "サンプルを削除",
  "error.sample.import": "サンプルを読み込めませんでした。",
  "error.drop.oneProject": "プロジェクトファイルは 1 つずつドロップしてください。ほかのファイルを外してから試してください。",
  "error.drop.needsProject": "先にプロジェクトを作成するか開いてから、音声ファイルをパッドにドロップしてください。",
  "error.drop.unsupported": ({ name }) => `${text(name)} は音声ファイルでもプロジェクトファイルでもないため読み込みませんでした。`,
  "error.sample.decode": ({ name }) =>
    `「${text(name)}」を音声としてデコードできませんでした。ファイルが壊れている可能性があります。`,
  "error.sample.delete": "サンプルを削除できませんでした。",
  "error.sample.notAudio": "サンプルファイルは音声ファイルである必要があります。",
  "error.sample.empty": "サンプルファイルが空です。",
  "error.sample.dataUrl": "サンプルのデータ URL は音声の base64 データ URL である必要があります。",

  "midi.title": "MIDI",
  "midi.applyPreset": "MPD218 を適用",
  "midi.requesting": "MIDI を要求中…",
  "midi.refresh": "MIDI を再取得",
  "midi.enable": "MIDI を有効化",
  "midi.enableAria": "MIDI を有効化（コントローラはまだ接続されていません）",
  "midi.deniedAria": "MIDI の使用が許可されていません。設定を開いて確認します",
  "midi.available": "このブラウザは Web MIDI に対応しています",
  "midi.unavailable": "このブラウザでは Web MIDI を利用できません",
  "midi.denied": "MIDI の使用が許可されていません。このサイトで MIDI を許可してから再試行してください。",
  "midi.noInputs": "入力デバイスなし",
  "midi.notEnabled": "このセッションでは MIDI をまだ有効にしていません",
  "midi.monitorEmpty": "MIDI メッセージはまだありません。",
  "midi.noteOn": ({ note, velocity }) => `ノートオン ${note} ベロシティ ${velocity}`,
  "midi.noteOff": ({ note }) => `ノートオフ ${note}`,
  "midi.cc": ({ cc, value }) => `CC ${cc} 値 ${value}`,
  "midi.aftertouch": ({ value }) => `アフタータッチ 値 ${value}`,
  "midi.sysex": "SysEx メッセージ",
  "midi.unknown": ({ command, data1, data2 }) => `MIDI ${command} ${data1} ${data2}`,
  "error.midi.unavailable": "このブラウザでは Web MIDI を利用できません。",
  "error.midi.learn": "MIDI ラーニングの割り当てを保存できませんでした。",
  "error.midi.timeout":
    "ブラウザから MIDI の応答がありませんでした。Web MIDI に対応していないか、許可の確認が閉じられた可能性があります。",
  "error.midi.trigger": "MIDI パッドを再生できませんでした。",
  "error.midi.permissionDenied": "MIDI の使用が許可されませんでした。このサイトで MIDI を許可してから再試行してください。",
  "error.midi.enable": "MIDI を有効化できませんでした。",
  "error.midi.applyMapping": "MIDI マッピングを適用できませんでした。",
  "error.midi.mappingExists": ({ name }) => `MIDI マッピング「${text(name)}」は既に存在します。`,
  "error.midi.mappingMissing": ({ name }) => `MIDI マッピング「${text(name)}」が見つかりません。`,
  "error.midi.mappingRequired": "MIDI マッピングには ID と名前が必要です。",
  "error.midi.mappingDuplicateTarget": "MIDI マッピングに対象の重複または不正な値があります。",

  "sequencer.title": "パターン",
  "sequencer.play": "再生",
  "sequencer.stop": "停止",
  "sequencer.record": "録音",
  "sequencer.recording": "録音中",
  "sequencer.playing": "再生中",
  "sequencer.stopped": "停止中",
  "sequencer.clear": "クリア",
  "sequencer.toolbarCounts": ({ steps, bank, hits, others }) =>
    [
      steps === 16 ? "1小節（16分音符）" : `${steps} ステップ`,
      `バンク ${bank}`,
      `${hits} ヒット`,
      number(others) > 0 ? `ほか${number(others)}件` : ""
    ]
      .filter(Boolean)
      .join(" · "),
  "sequencer.loading": "パターンを読み込み中…",
  "sequencer.stepWithoutSample":
    "パッド {pad} にサンプルが無いため、このステップは無音です。サンプルを読み込んで割り当ててください。",
  "sequencer.cellTitleOn": ({ pad, step, level }) => `パッド ${text(pad)}・ステップ ${text(step)}・強さ ${text(level)}%`,
  "sequencer.cellTitleDormant": ({ pad, step, level }) =>
    `パッド ${text(pad)}・ステップ ${text(step)}・強さ ${text(level)}%・サンプル未割り当て`,
  "sequencer.armed": "ノートは最寄りのステップにクオンタイズ",
  "sequencer.armedIdle": "再生すると録音します",
  "sequencer.recordArmed": "録音待機",
  "sequencer.stopRecording": "録音を停止",
  "sequencer.disarm": "録音待機を解除",
  "sequencer.grid": "ステップグリッド",
  "sequencer.padColumn": "パッド",
  "sequencer.stepColumn": ({ step }) => `ステップ ${step}`,
  "sequencer.stepOtherBank": "他のバンクにもヒットがあります",
  "sequencer.noSample": "サンプル未割り当て",
  "sequencer.empty": "なし",
  "sequencer.cellAria": ({ pad, step }) => `パッド ${pad}、ステップ ${step}`,
  "sequencer.cellAriaOn": ({ pad, step, level }) => `パッド ${pad}、ステップ ${step}、設定済み、強さ ${level}%`,
  "sequencer.cellAriaDormant": ({ pad, step, level }) =>
    `パッド ${pad}、ステップ ${step}、設定済み、強さ ${level}%、サンプル未割り当て`,
  "sequencer.dormantHits": ({ hits }) => `うち ${hits} 件はサンプル未割り当て`,
  "sequencer.hintNoAudio":
    "セルをクリックするとステップを切り替え、Shift+クリックで強さが変わります。再生・録音の前にオーディオを開始してください。",
  "sequencer.clearTitle": "パターンをクリアしますか？",
  "sequencer.clearMessage": ({ hits, others }) =>
    `このパターンの${hits}件のヒットを削除しますか？${number(others) > 0 ? `うち${number(others)}件は表示中のバンクではなく、このグリッドには出ていません。` : ""}削除後しばらくは「元に戻す」で復元できます。`,
  "error.sequence.load": "シーケンスを読み込めませんでした。",
  "error.sequence.start": "シーケンスを開始できませんでした。",
  "error.sequence.noProject": "シーケンスを再生する前にプロジェクトを選択してください。",
  "error.sequence.audio": "シーケンスを再生する前にオーディオを開始してください。",
  "error.sequence.patternMismatch": "シーケンスパターンはこのプロジェクトのものではありません。",
  "error.sequence.stepRange": "シーケンスのステップが範囲外です。",

  "sync.title": "同期",
  "sync.now": "今すぐ同期",
  "sync.loadRemote": "リモートを読み込む",
  "sync.lastSynced": ({ time }) => `最終同期：${text(time)}`,
  "sync.notSynced": "未同期",
  "sync.offline": "この端末はオフラインです。同期には接続が必要ですが、再生と編集はそのまま続けられます。",
  "sync.notSyncedOffline": "未同期（接続なし）",
  "sync.email": "PocketBase メールアドレス",
  "sync.password": "PocketBase パスワード",
  "sync.signIn": "サインイン",
  "sync.signOut": "サインアウト",
  "sync.sampleCount": ({ count }) => `${number(count)} 件のサンプル`,
  "sync.restoreAria": ({ name }) => joinJapanese(text(name), "を復元"),
  "sync.restore": "復元",
  "sync.status.configured": "PocketBase 設定済み",
  "sync.status.notConfigured": "PocketBase が設定されていません",
  "sync.status.signedIn": "サインインしました",
  "sync.status.signedOut": "サインアウトしました",
  "sync.status.signInFirst": "同期する前にサインインしてください",
  "sync.status.synced": ({ name }) => `「${text(name)}」を同期しました`,
  "sync.status.syncing": "同期中…",
  "sync.status.syncFailed": "同期に失敗しました",
  "sync.status.loadingRemote": "リモートプロジェクトを読み込み中…",
  "sync.status.loaded": ({ count }) => `リモートプロジェクトを ${number(count)} 件読み込みました`,
  "sync.status.remoteListFailed": "リモート一覧の取得に失敗しました",
  "sync.status.restoring": "プロジェクトを復元中…",
  "sync.status.restored": ({ name }) => `「${text(name)}」を復元しました`,
  "sync.status.restoreFailed": "復元に失敗しました",
  "sync.emptyRemote": "リモートにプロジェクトはまだありません。",
  "sync.conflict.remoteNewer":
    "リモートのプロジェクトが新しいため同期を中止しました。「リモートを読み込む」から復元して、両方のデータを残してください。",
  "error.sync.notConfigured": "PocketBase の URL が設定されていません。",
  "error.sync.signInToList": "リモートプロジェクトを取得する前にサインインしてください。",
  "error.sync.signInToRestore": "リモートプロジェクトを復元する前にサインインしてください。",
  "error.sync.remoteFields": "リモートプロジェクトに必要な WebMPC の項目がありません。",
  "error.sync.remoteInvalid": ({ detail }) =>
    `リモートプロジェクトに不正な WebMPC データがあります: ${text(detail)}`,
  "error.sync.invalidData": "リモートプロジェクトに不正な WebMPC データがあります。",
  "error.sync.missingBlob": "サンプルファイルのデータがありません。",
  "error.sync.upload": ({ name }) => `サンプルファイル「${text(name)}」をアップロードできませんでした。`,
  "error.sync.signIn": "サインインできませんでした。",
  "error.sync.sync": "同期できませんでした。",
  "error.sync.listRemote": "リモートプロジェクトを取得できませんでした。",
  "error.sync.restore": "プロジェクトを復元できませんでした。",
  "error.samples.missing": "サンプルファイルのデータがありません。",

  "settings.title": "設定",
  "settings.masterGain": "マスターゲイン",
  "settings.importExport": "インポート / エクスポート",
  "settings.exportAria": "現在のプロジェクトを書き出す",
  "settings.export": "プロジェクトを書き出す",
  "settings.exporting": "書き出し中…",
  "settings.import": "プロジェクトを読み込む",
  "settings.importAria": "プロジェクトファイルを読み込む",
  "settings.language": "言語",
  "settings.language.auto": "自動（ブラウザ）",
  "settings.language.ja": "日本語",
  "settings.language.en": "English",
  "settings.storage": "データの保存場所",
  "settings.storageHint":
    "プロジェクトとサンプルは、この端末のこのブラウザ内にだけ保存されます。どこにも送信していないため、ほかの場所に控えはありません。サイトデータの削除、またはディスクの空きが少ないときにブラウザが行う領域の解放で、失われます。残しておきたいプロジェクトは書き出してください。",
  "settings.storageUsage": ({ used, quota }) => `使用量 ${text(used)} / 上限 ${text(quota)}`,
  "settings.storageUsageUnknown": "このブラウザは使用量を報告しません。",
  "settings.storagePersisted": "このブラウザは、空き容量が少なくなってもデータを保持する設定です。",
  "settings.storageNotPersisted":
    "このブラウザは、空き容量が少なくなるとデータを削除する可能性があります。残したいプロジェクトは書き出してください。",
  "settings.storageRequest": "ブラウザに保持を依頼する",
  "settings.storageRequested": "データが自動削除の対象外になりました。",
  "settings.storageRefused":
    "ブラウザは保持を許可しませんでした。失えないものは書き出した控えを残してください。",

  "dialog.cancel": "キャンセル",
  "dialog.close": "閉じる",

  "snackbar.projectDeleted": ({ name }) => `「${text(name)}」を削除しました`,
  "snackbar.projectCreated": ({ name }) => `「${text(name)}」を作成しました`,
  "snackbar.sampleDeleted": ({ name }) => `サンプル「${text(name)}」を削除しました`,
  "snackbar.undo": "元に戻す",
  "snackbar.stepRemoved": ({ pad, step }) => `パッド ${text(pad)} のステップ ${text(step)} を消しました`,
  "snackbar.padEmptyMidi": ({ bank, pad }) => `パッド ${text(bank)}${text(pad)} にはサンプルがないため、コントローラからは音が出ません`,
  "snackbar.midiNoteMoved": ({ note, bank, pad }) =>
    `ノート ${text(note)} はパッド ${text(bank)}${text(pad)} が使っていたため、そのパッドから外れました`,
  "snackbar.sequenceCleared": "パターンをクリアしました",
  "snackbar.padReset": ({ pad }) => `${text(pad)} の音作りを初期状態に戻しました`,
  "snackbar.mappingApplied": "MPD218 のマッピングを適用しました",
  "snackbar.projectImported": ({ name }) => `「${text(name)}」を読み込みました`,
  "snackbar.projectExported": ({ name }) => `「${text(name)}」を書き出しました`,
  "snackbar.projectExportedDetached": ({ name, count }) =>
    `「${text(name)}」を書き出しました。${number(count)} 件のパッドは参照先のサンプルが見つからないため、空として書き出しました`,
  "snackbar.projectExists": "同じ名前のプロジェクトがすでにあります",
  "snackbar.sampleImported": ({ name }) => `「${text(name)}」を読み込みました`,
  "snackbar.sampleImportedReplaced": ({ name, pad, previous }) =>
    `「${text(name)}」を読み込み、パッド ${text(pad)} の「${text(previous)}」と入れ替えました`,
  "snackbar.sampleImportedTrimAdjusted": ({ name, end }) =>
    `「${text(name)}」を読み込みました。前のトリムが収まらないため 0〜${number(end)} ms に合わせました`,
  "snackbar.samplesImported": ({ count, name, pad }) =>
    `${number(count)} 件読み込みました。1 件目の「${text(name)}」をパッド ${text(pad)} に割り当てています`,
  "snackbar.audioNeeded": "パッドを鳴らすにはオーディオを開始してください",
  "snackbar.transportNeedsAudio": "パターンを再生・録音するにはオーディオを開始してください",
  "snackbar.audioStarted": "オーディオを開始しました。▶ で再生できます",
  "snackbar.midiCleared": "ノート割り当てを解除しました",
  "snackbar.padEmpty": "このパッドにはサンプルがありません。「サンプル」から読み込んで割り当ててください。",
  "snackbar.padSoundCopied": "パッド {pad} の音をコピーしました。貼り付け先のパッドを選んでから貼り付けてください",
  "snackbar.padSoundPasted": "パッド {source} の音をパッド {target} に貼り付けました",
  "snackbar.dataChangedElsewhere":
    "ほかのタブでこのプロジェクトが変更または削除されたため、最新の状態に更新しました",
  "snackbar.projectMissing":
    "前回開いていたプロジェクトが見つからないため、何も開きませんでした。プロジェクト一覧から選ぶか、新しく作成してください",

  "format.unknownDuration": "長さ不明",
  "format.unknownTime": "日時不明",
  "format.updatedUnknown": "更新日時不明",
  "format.unnamedSample": "名称未設定のサンプル",

  "error.samples.load": ({ count, names, remaining }) =>
    `${number(count)} 件のサンプルを読み込めませんでした：${text(names)}${
      number(remaining) > 0 ? ` ほか ${number(remaining)} 件` : ""
    }。`,
  "error.samples.export": ({ count, names, remaining }) =>
    `書き出しに必要なサンプルデータが ${number(count)} 件ありません：${text(names)}${
      number(remaining) > 0 ? ` ほか ${number(remaining)} 件` : ""
    }。`,
  "error.samples.restore": ({ count, names, remaining }) =>
    `復元に必要なリモートのサンプルデータが ${number(count)} 件ありません：${text(names)}${
      number(remaining) > 0 ? ` ほか ${number(remaining)} 件` : ""
    }。`,
  "error.samples.upload": ({ count, names, remaining }) =>
    `アップロードに必要なサンプルデータが ${number(count)} 件ありません：${text(names)}${
      number(remaining) > 0 ? ` ほか ${number(remaining)} 件` : ""
    }。`,

  "error.bundle.invalidJson": "プロジェクトファイルの形式が正しくありません。",
  "error.bundle.unsupportedFormat": "対応していないプロジェクト形式です。",
  "error.bundle.missingExportMeta": "プロジェクトファイルに書き出し情報がありません。",
  "error.bundle.missingProjectMeta": "プロジェクトファイルにプロジェクト情報がありません。",
  "error.bundle.missingArrays": "プロジェクトファイルにパッド・サンプル・MIDI マッピングの配列がありません。",
  "error.bundle.invalidPads": "プロジェクトファイルのパッドデータが不正です。",
  "error.bundle.invalidSamples": "プロジェクトファイルのサンプルデータが不正です。",
  "error.bundle.invalidMidiMappings": "プロジェクトファイルの MIDI マッピングデータが不正です。",
  "error.bundle.invalidPatterns": "プロジェクトファイルのシーケンスパターンデータが不正です。",
  "error.bundle.invalidEvents": "プロジェクトファイルのシーケンスイベントデータが不正です。",
  "error.bundle.otherProject": "プロジェクトファイルに別のプロジェクトのデータが含まれています。",
  "error.bundle.missingPads": "プロジェクトファイルには各バンク位置のパッドが 1 つずつ必要です。",
  "error.bundle.duplicateNotes": "プロジェクトファイルの MIDI ノート割り当てが重複しています。",
  "error.bundle.missingSampleRefs": "プロジェクトファイルに存在しないサンプルへの参照があります。",
  "error.bundle.duplicatePatterns": "プロジェクトファイルのシーケンスパターンが不正または重複しています。",
  "error.bundle.duplicateEvents": "プロジェクトファイルのシーケンスイベントが不正または重複しています。",
  "error.bundle.padOwnedByOther": "プロジェクトファイルのパッド ID が別のプロジェクトに属しています。",
  "error.bundle.sampleOwnedByOther": "プロジェクトファイルのサンプル ID が別のプロジェクトに属しています。",
  "error.bundle.patternOwnedByOther": "プロジェクトファイルのシーケンスパターン ID が別のプロジェクトに属しています。",
  "error.bundle.mappingOwnedByOther": "プロジェクトファイルの MIDI マッピング ID が別のマッピングに属しています。",
  "error.bundle.invalidProjectMeta": "プロジェクトファイルのプロジェクト情報が不正です。",
  "error.bundle.duplicatePads": "プロジェクトファイルのパッドデータが不正または重複しています。",
  "error.bundle.duplicateSamples": "プロジェクトファイルのサンプルデータが不正または重複しています。",
  "error.bundle.missingSampleFile": ({ name }) =>
    `プロジェクトファイルに ${text(name)} のサンプルファイルデータがありません。`,
  "error.bundle.sampleSizeMismatch": ({ name }) =>
    `${text(name)} のサンプルファイルサイズがメタデータと一致しません。`,
  "error.bundle.sampleHashMismatch": ({ name }) =>
    `${text(name)} のサンプルファイルハッシュがメタデータと一致しません。`
};
