import { LocalizedError, t } from "../i18n/translate";
import Dexie, { type Table } from "dexie";
import { notifyDataChanged } from "./crossTab";
import type { Bank, MidiMapping, Pad, Project, Sample, SampleBlob, SequenceEvent, SequencePattern, SyncMetadata } from "../types/models";
import { BANKS } from "../utils/banks";
import { isAudioFile } from "../utils/file";
import { makeId } from "../utils/id";
import { sha256Blob } from "../utils/hash";
import { createMpd218Mappings, getMpd218NoteForPad, MPD218_DEVICE_NAME, MPD218_MAPPING_NAME, MPD218_NOTES } from "../utils/mpd218";
import { PAD_DEFAULTS } from "../utils/padDefaults";
import { normalizeProjectName } from "../utils/projectName";
import { normalizeLengthSteps, normalizeSequenceVelocity, SEQUENCER_STEP_COUNT } from "../utils/sequencer";

class WebMpcDatabase extends Dexie {
  projects!: Table<Project, string>;
  pads!: Table<Pad, string>;
  samples!: Table<Sample, string>;
  sampleBlobs!: Table<SampleBlob, string>;
  midiMappings!: Table<MidiMapping, string>;
  syncMetadata!: Table<SyncMetadata, string>;
  sequencePatterns!: Table<SequencePattern, string>;
  sequenceEvents!: Table<SequenceEvent, string>;

  constructor() {
    super("webmpc");
    this.version(1).stores({
      projects: "id, updatedAt",
      pads: "id, [projectId+bank+padIndex], projectId, sampleId, midiNote, updatedAt",
      samples: "id, projectId, hash, updatedAt",
      sampleBlobs: "sampleId, projectId, updatedAt",
      midiMappings: "id, name, updatedAt",
      syncMetadata: "id, projectId, remoteId, updatedAt"
    });
    this.version(2).stores({
      projects: "id, updatedAt",
      pads: "id, [projectId+bank+padIndex], projectId, sampleId, midiNote, updatedAt",
      samples: "id, projectId, hash, updatedAt",
      sampleBlobs: "sampleId, projectId, updatedAt",
      midiMappings: "id, name, updatedAt",
      syncMetadata: "id, projectId, remoteId, updatedAt",
      sequencePatterns: "id, projectId, updatedAt",
      sequenceEvents: "id, projectId, patternId, [patternId+padId+step], padId, step, updatedAt"
    });
  }
}

export const db = new WebMpcDatabase();

/**
 * Dexie reports an upgrade blocked by another connection as an event, never as
 * a rejection: the open simply never settles. The app used to sit on an empty
 * library and a spinner while the data was intact, so both edges are exposed.
 */
const blockedListeners = new Set<() => void>();
const readyListeners = new Set<() => void>();

export function onDatabaseBlocked(listener: () => void): () => void {
  blockedListeners.add(listener);
  return () => blockedListeners.delete(listener);
}

export function onDatabaseReady(listener: () => void): () => void {
  readyListeners.add(listener);
  return () => readyListeners.delete(listener);
}

db.on("blocked", () => blockedListeners.forEach((listener) => listener()));
db.on("ready", () => readyListeners.forEach((listener) => listener()));

// Every committed write is announced to the other tabs, in one place, so a new
// write path cannot forget to. Reads do not touch `mutate`.
db.use({
  stack: "dbcore",
  name: "webmpc-cross-tab",
  create: (downlevel) => ({
    ...downlevel,
    table: (tableName: string) => {
      const table = downlevel.table(tableName);
      return {
        ...table,
        mutate: (request) =>
          table.mutate(request).then((response) => {
            notifyDataChanged();
            return response;
          })
      };
    }
  })
});

function defaultPad(projectId: string, bank: Bank, padIndex: number, note?: number): Pad {
  const now = Date.now();
  return {
    id: makeId("pad"),
    projectId,
    bank,
    padIndex,
    midiNote: note,
    gain: PAD_DEFAULTS.gain,
    pan: PAD_DEFAULTS.pan,
    pitch: PAD_DEFAULTS.pitch,
    startMs: PAD_DEFAULTS.startMs,
    oneShot: PAD_DEFAULTS.oneShot,
    updatedAt: now
  };
}

export const mpd218Notes = MPD218_NOTES;

export async function createProject(name: string): Promise<Project> {
  const now = Date.now();
  const project: Project = {
    id: makeId("project"),
    name: normalizeProjectName(name),
    bpm: 120,
    createdAt: now,
    updatedAt: now,
    version: 1
  };
  const pads = BANKS.flatMap((bank) =>
    Array.from({ length: 16 }, (_, index) => defaultPad(project.id, bank, index, getMpd218NoteForPad(bank, index)))
  );
  await db.transaction("rw", db.projects, db.pads, async () => {
    await db.projects.add(project);
    await db.pads.bulkAdd(pads);
  });
  return project;
}

/**
 * Rows in IndexedDB can come from another version of the app, a partial write or
 * a hand-edited profile. Rendering them directly threw and trapped the user on
 * the crash screen, so every read repairs the fields the UI depends on and drops
 * rows that cannot be made usable.
 */
function sanitizeProject(row: unknown): Project | undefined {
  if (!row || typeof row !== "object") return undefined;
  const value = row as Partial<Project> & Record<string, unknown>;
  if (typeof value.id !== "string" || value.id.length === 0) return undefined;
  return {
    ...(value as Project),
    id: value.id,
    name: normalizeProjectName(typeof value.name === "string" ? value.name : ""),
    bpm: clampFinite(value.bpm as number, 20, 300, 120),
    createdAt: clampFinite(value.createdAt as number, 0, Number.MAX_SAFE_INTEGER, Date.now()),
    updatedAt: clampFinite(value.updatedAt as number, 0, Number.MAX_SAFE_INTEGER, Date.now()),
    version: Math.max(1, Math.round(clampFinite(value.version as number, 1, Number.MAX_SAFE_INTEGER, 1)))
  };
}

function sanitizeSample(row: unknown): Sample | undefined {
  if (!row || typeof row !== "object") return undefined;
  const value = row as Partial<Sample> & Record<string, unknown>;
  if (typeof value.id !== "string" || value.id.length === 0) return undefined;
  if (typeof value.projectId !== "string" || value.projectId.length === 0) return undefined;
  return {
    ...(value as Sample),
    id: value.id,
    projectId: value.projectId,
    name: typeof value.name === "string" && value.name.length > 0 ? value.name : "…",
    hash: typeof value.hash === "string" ? value.hash : "",
    mimeType: typeof value.mimeType === "string" ? value.mimeType : "application/octet-stream",
    size: clampFinite(value.size as number, 0, Number.MAX_SAFE_INTEGER, 0),
    createdAt: clampFinite(value.createdAt as number, 0, Number.MAX_SAFE_INTEGER, Date.now()),
    updatedAt: clampFinite(value.updatedAt as number, 0, Number.MAX_SAFE_INTEGER, Date.now())
  };
}

function sanitizePad(row: unknown): Pad | undefined {
  if (!row || typeof row !== "object") return undefined;
  const value = row as Partial<Pad> & Record<string, unknown>;
  if (typeof value.id !== "string" || value.id.length === 0) return undefined;
  if (typeof value.projectId !== "string" || value.projectId.length === 0) return undefined;
  if (!BANKS.includes(value.bank as Bank)) return undefined;
  if (!isIntegerInRange(value.padIndex as number, 0, 15)) return undefined;
  return normalizePad(value as Pad);
}

export async function listProjects(): Promise<Project[]> {
  const rows = await db.projects.orderBy("updatedAt").reverse().toArray();
  return rows.map(sanitizeProject).filter((project): project is Project => project !== undefined);
}

export async function getProject(projectId: string): Promise<Project | undefined> {
  return sanitizeProject(await db.projects.get(projectId));
}

export async function updateProjectDetails(
  projectId: string,
  patch: Partial<Pick<Project, "name" | "bpm">>
): Promise<void> {
  await db.transaction("rw", db.projects, async () => {
    const existing = await db.projects.get(projectId);
    if (!existing) {
      throw new LocalizedError("error.data.changedElsewhere");
    }
    const name = patch.name === undefined ? existing.name : normalizeProjectName(patch.name);
    const bpm = patch.bpm === undefined ? existing.bpm : clampFinite(patch.bpm, 20, 300, existing.bpm);
    if (existing.name === name && existing.bpm === bpm) return;
    await db.projects.put({
      ...existing,
      name,
      bpm,
      updatedAt: Date.now(),
      version: existing.version + 1
    });
  });
}

export async function deleteProject(projectId: string): Promise<void> {
  await db.transaction(
    "rw",
    [db.projects, db.pads, db.samples, db.sampleBlobs, db.syncMetadata, db.sequencePatterns, db.sequenceEvents],
    async () => {
      await db.projects.delete(projectId);
      await db.pads.where("projectId").equals(projectId).delete();
      await db.samples.where("projectId").equals(projectId).delete();
      await db.sampleBlobs.where("projectId").equals(projectId).delete();
      await db.syncMetadata.where("projectId").equals(projectId).delete();
      await db.sequenceEvents.where("projectId").equals(projectId).delete();
      await db.sequencePatterns.where("projectId").equals(projectId).delete();
    }
  );
}

export async function getPads(projectId: string): Promise<Pad[]> {
  const rows = await db.pads.where("projectId").equals(projectId).toArray();
  return rows.map(sanitizePad).filter((pad): pad is Pad => pad !== undefined);
}

async function writePad(existing: Pad, normalizedPad: Pad, now: number): Promise<void> {
  if (
    existing.projectId !== normalizedPad.projectId ||
    existing.bank !== normalizedPad.bank ||
    existing.padIndex !== normalizedPad.padIndex
  ) {
    throw new LocalizedError("error.pad.identity");
  }
  if (!(await db.projects.get(normalizedPad.projectId))) {
    throw new LocalizedError("error.pad.projectMissing");
  }
  if (normalizedPad.sampleId) {
    const sample = await db.samples.get(normalizedPad.sampleId);
    if (!sample || sample.projectId !== normalizedPad.projectId) {
      throw new LocalizedError("error.pad.sampleCrossProject");
    }
  }
  const duplicateMidiPads =
    normalizedPad.midiNote === undefined
      ? []
      : (await db.pads.where("midiNote").equals(normalizedPad.midiNote).toArray()).filter(
          (candidate) => candidate.projectId === normalizedPad.projectId && candidate.id !== normalizedPad.id
        );
  const currentChanged = !arePadsEquivalent(existing, normalizedPad);
  if (!currentChanged && duplicateMidiPads.length === 0) return;
  await db.pads.bulkPut([
    ...duplicateMidiPads.map((candidate) => ({ ...candidate, midiNote: undefined, updatedAt: now })),
    ...(currentChanged ? [{ ...normalizedPad, updatedAt: now }] : [])
  ]);
  await touchProjectRecord(normalizedPad.projectId, now);
}

/** Replace the whole pad row. Used by imports and restores, where the row is new. */
export async function savePad(pad: Pad): Promise<void> {
  await db.transaction("rw", db.pads, db.projects, db.samples, async () => {
    const existing = await db.pads.get(pad.id);
    if (!existing) {
      throw new LocalizedError("error.pad.notFound");
    }
    await writePad(existing, normalizePad(pad), Date.now());
  });
}

export type PadPatch = Partial<Omit<Pad, "id" | "projectId" | "bank" | "padIndex">>;

/**
 * Change only the fields the user touched. Writing the whole row from a tab's
 * in-memory snapshot silently reverted a field another tab had just changed;
 * merging onto the stored row keeps both edits.
 */
export async function patchPad(padId: string, patch: PadPatch): Promise<void> {
  await db.transaction("rw", db.pads, db.projects, db.samples, async () => {
    const existing = await db.pads.get(padId);
    if (!existing) {
      throw new LocalizedError("error.data.changedElsewhere");
    }
    await writePad(existing, normalizePad({ ...existing, ...patch }), Date.now());
  });
}

export async function getSamples(projectId: string): Promise<Sample[]> {
  const rows = await db.samples.where("projectId").equals(projectId).toArray();
  return rows.map(sanitizeSample).filter((sample): sample is Sample => sample !== undefined);
}

/**
 * The same bytes imported twice used to become two rows and two blobs: the
 * sha256 was stored and never consulted, so a five-cycle import/clear routine
 * left five copies of the same file (882 044 B each in the round-27 measurement).
 * A sample is identified by its content within a project.
 */
export async function findSampleByHash(projectId: string, hash: string): Promise<Sample | undefined> {
  const normalized = hash.toLowerCase();
  const candidates = await db.samples.where("hash").equals(hash).toArray();
  return (
    candidates.find((sample) => sample.projectId === projectId && sample.hash.toLowerCase() === normalized) ??
    undefined
  );
}

export async function importSample(projectId: string, file: File, durationMs?: number): Promise<Sample> {
  if (!isAudioFile(file)) {
    throw new LocalizedError("error.sample.notAudio");
  }
  if (file.size <= 0) {
    throw new LocalizedError("error.sample.empty");
  }
  const now = Date.now();
  const hash = await sha256Blob(file);
  const sample: Sample = {
    id: makeId("sample"),
    projectId,
    hash,
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    size: file.size,
    durationMs: normalizeOptionalDuration(durationMs),
    createdAt: now,
    updatedAt: now
  };
  await db.transaction("rw", db.samples, db.sampleBlobs, db.projects, async () => {
    if (!(await db.projects.get(projectId))) {
      throw new LocalizedError("error.project.notFound");
    }
    await db.samples.add(sample);
    await db.sampleBlobs.add({ sampleId: sample.id, projectId, blob: file, updatedAt: now });
    await touchProjectRecord(projectId, now);
  });
  return sample;
}

export async function getSampleBlob(sampleId: string): Promise<Blob | undefined> {
  return (await db.sampleBlobs.get(sampleId))?.blob;
}

export async function deleteSample(sampleId: string): Promise<void> {
  const sample = await db.samples.get(sampleId);
  if (!sample) return;
  const now = Date.now();
  await db.transaction("rw", [db.samples, db.sampleBlobs, db.pads, db.projects, db.sequenceEvents], async () => {
    const assignedPads = await db.pads.where("sampleId").equals(sampleId).toArray();
    if (assignedPads.length > 0) {
      await db.pads.bulkPut(assignedPads.map((pad) => ({ ...pad, sampleId: undefined, updatedAt: now })));
      // A step that pointed at this sample can never sound again. Leaving it
      // kept a dead event in the grid and a stale hit count.
      await db.sequenceEvents.where("padId").anyOf(assignedPads.map((pad) => pad.id)).delete();
    }
    await db.samples.delete(sampleId);
    await db.sampleBlobs.delete(sampleId);
    await touchProjectRecord(sample.projectId, now);
  });
}

export async function updateSampleDuration(sampleId: string, durationMs: number): Promise<void> {
  const now = Date.now();
  await db.transaction("rw", db.samples, db.projects, async () => {
    const sample = await db.samples.get(sampleId);
    if (!sample) return;
    const normalizedDurationMs = normalizeOptionalDuration(durationMs);
    if (sample.durationMs === normalizedDurationMs) return;
    await db.samples.put({ ...sample, durationMs: normalizedDurationMs, updatedAt: now });
    await touchProjectRecord(sample.projectId, now);
  });
}

export async function getSequencePattern(projectId: string): Promise<SequencePattern | undefined> {
  return db.sequencePatterns.where("projectId").equals(projectId).first();
}

export async function ensureSequencePattern(projectId: string): Promise<SequencePattern> {
  const existing = await getSequencePattern(projectId);
  if (existing) return existing;
  const now = Date.now();
  const pattern: SequencePattern = {
    id: makeId("pattern"),
    projectId,
    name: "Pattern 1",
    stepCount: SEQUENCER_STEP_COUNT,
    createdAt: now,
    updatedAt: now
  };
  await db.transaction("rw", db.sequencePatterns, db.projects, async () => {
    if (!(await db.projects.get(projectId))) {
      throw new LocalizedError("error.project.notFound");
    }
    const current = await db.sequencePatterns.where("projectId").equals(projectId).first();
    if (current) return;
    await db.sequencePatterns.add(pattern);
  });
  return (await getSequencePattern(projectId)) ?? pattern;
}

export async function getSequenceEvents(projectId: string): Promise<SequenceEvent[]> {
  const events = await db.sequenceEvents.where("projectId").equals(projectId).toArray();
  return events.sort((left, right) => left.step - right.step);
}

export type SequenceEventInput = {
  projectId: string;
  patternId: string;
  padId: string;
  step: number;
  velocity: number;
  lengthSteps: number;
};

export async function saveSequenceEvent(input: SequenceEventInput): Promise<SequenceEvent> {
  const now = Date.now();
  return db.transaction("rw", db.sequenceEvents, db.sequencePatterns, db.pads, db.projects, async () => {
    const [pattern, pad] = await Promise.all([db.sequencePatterns.get(input.patternId), db.pads.get(input.padId)]);
    if (!pattern || pattern.projectId !== input.projectId) {
      throw new LocalizedError("error.sequence.patternMismatch");
    }
    if (!pad || pad.projectId !== input.projectId) {
      throw new LocalizedError("error.pad.projectMismatch");
    }
    const step = Math.floor(input.step);
    if (!isIntegerInRange(step, 0, pattern.stepCount - 1)) {
      throw new LocalizedError("error.sequence.stepRange");
    }
    const existing = await db.sequenceEvents
      .where("[patternId+padId+step]")
      .equals([pattern.id, pad.id, step])
      .first();
    const event: SequenceEvent = {
      id: existing?.id ?? makeId("event"),
      projectId: input.projectId,
      patternId: pattern.id,
      padId: pad.id,
      step,
      velocity: normalizeSequenceVelocity(input.velocity),
      lengthSteps: normalizeLengthSteps(input.lengthSteps, pattern.stepCount),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    };
    await db.sequenceEvents.put(event);
    await touchProjectRecord(input.projectId, now);
    return event;
  });
}

export async function deleteSequenceEvent(eventId: string): Promise<void> {
  await db.transaction("rw", db.sequenceEvents, db.projects, async () => {
    const event = await db.sequenceEvents.get(eventId);
    if (!event) return;
    await db.sequenceEvents.delete(eventId);
    await touchProjectRecord(event.projectId);
  });
}

export async function clearSequenceEvents(projectId: string): Promise<void> {
  await db.transaction("rw", db.sequenceEvents, db.projects, async () => {
    const removed = await db.sequenceEvents.where("projectId").equals(projectId).delete();
    if (removed === 0) return;
    await touchProjectRecord(projectId);
  });
}

export async function getMidiMappings(): Promise<MidiMapping[]> {
  return db.midiMappings.toArray();
}

export async function saveMidiMapping(mapping: MidiMapping): Promise<void> {
  const normalized = normalizeMidiMapping(mapping);
  await db.transaction("rw", db.midiMappings, async () => {
    const [existingById, existingByName] = await Promise.all([
      db.midiMappings.get(normalized.id),
      db.midiMappings.where("name").equals(normalized.name).first()
    ]);
    if (existingByName && existingByName.id !== normalized.id) {
      throw new LocalizedError("error.midi.mappingExists", { name: normalized.name });
    }
    if (existingById && areMidiMappingsEquivalent(existingById, normalized)) return;
    await db.midiMappings.put({ ...normalized, updatedAt: Date.now() });
  });
}

export async function applyMidiMapping(projectId: string, mappingName = MPD218_MAPPING_NAME): Promise<void> {
  if (!(await db.projects.get(projectId))) {
    throw new LocalizedError("error.project.notFound");
  }
  const mapping = await db.midiMappings.where("name").equals(mappingName).first();
  if (!mapping) {
    throw new LocalizedError("error.midi.mappingMissing", { name: mappingName });
  }
  const pads = await getPads(projectId);
  const padsByPosition = new Map(pads.map((pad) => [`${pad.bank}:${pad.padIndex}`, pad]));
  const desiredNoteByPadId = new Map<string, number>();
  const mappedNotes = new Set<number>();
  for (const [note, target] of Object.entries(mapping.mappings)) {
    const pad = padsByPosition.get(`${target.bank}:${target.padIndex}`);
    const midiNote = Number(note);
    if (pad && isIntegerInRange(midiNote, 0, 127)) {
      desiredNoteByPadId.set(pad.id, midiNote);
      mappedNotes.add(midiNote);
    }
  }
  const now = Date.now();
  const updatedPads = pads.flatMap((pad) => {
    const desiredNote = desiredNoteByPadId.get(pad.id);
    const midiNote = desiredNote ?? (pad.midiNote !== undefined && mappedNotes.has(pad.midiNote) ? undefined : pad.midiNote);
    if (pad.midiNote === midiNote) return [];
    return [{ ...pad, midiNote, updatedAt: now }];
  });
  if (updatedPads.length === 0) return;
  await db.transaction("rw", db.pads, db.projects, async () => {
    await db.pads.bulkPut(updatedPads);
    await touchProjectRecord(projectId, now);
  });
}

function normalizePad(pad: Pad): Pad {
  return {
    ...pad,
    gain: clampFinite(pad.gain, 0, 1.5, 1),
    pan: clampFinite(pad.pan, -1, 1, 0),
    pitch: clampFinite(pad.pitch, -24, 24, 0),
    startMs: clampFinite(pad.startMs, 0, 600000, 0),
    endMs: pad.endMs === undefined ? undefined : normalizeOptionalPositive(pad.endMs, 600000),
    midiNote: pad.midiNote === undefined || !isIntegerInRange(pad.midiNote, 0, 127) ? undefined : pad.midiNote
  };
}

function normalizeMidiMapping(mapping: MidiMapping): MidiMapping {
  const name = mapping.name.trim();
  if (!mapping.id || !name) {
    throw new LocalizedError("error.midi.mappingRequired");
  }
  const targets = new Set<string>();
  for (const [note, target] of Object.entries(mapping.mappings)) {
    const midiNote = Number(note);
    const targetKey = `${target.bank}:${target.padIndex}`;
    if (
      !/^(?:[0-9]|[1-9][0-9]|1[01][0-9]|12[0-7])$/.test(note) ||
      !isIntegerInRange(midiNote, 0, 127) ||
      !BANKS.includes(target.bank) ||
      !isIntegerInRange(target.padIndex, 0, 15) ||
      targets.has(targetKey)
    ) {
      throw new LocalizedError("error.midi.mappingDuplicateTarget");
    }
    targets.add(targetKey);
  }
  return {
    ...mapping,
    name,
    deviceName: mapping.deviceName?.trim() || undefined
  };
}

function areMidiMappingsEquivalent(left: MidiMapping, right: MidiMapping): boolean {
  return (
    left.id === right.id &&
    left.name === right.name &&
    left.deviceName === right.deviceName &&
    JSON.stringify(left.mappings) === JSON.stringify(right.mappings)
  );
}

function arePadsEquivalent(left: Pad, right: Pad): boolean {
  return (
    left.id === right.id &&
    left.projectId === right.projectId &&
    left.bank === right.bank &&
    left.padIndex === right.padIndex &&
    left.midiNote === right.midiNote &&
    left.sampleId === right.sampleId &&
    left.gain === right.gain &&
    left.pan === right.pan &&
    left.pitch === right.pitch &&
    left.startMs === right.startMs &&
    left.endMs === right.endMs &&
    left.chokeGroup === right.chokeGroup &&
    left.oneShot === right.oneShot
  );
}

function normalizeSample(sample: Sample): Sample {
  return {
    ...sample,
    durationMs: normalizeOptionalDuration(sample.durationMs)
  };
}

function normalizeOptionalPositive(value: number, max: number): number | undefined {
  if (!Number.isFinite(value) || value <= 0) return undefined;
  return Math.min(value, max);
}

function normalizeOptionalDuration(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function isIntegerInRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

function normalizeProject(project: Project): Project {
  return {
    ...project,
    name: normalizeProjectName(project.name),
    bpm: clampFinite(project.bpm, 20, 300, 120)
  };
}

export async function getSyncMetadata(projectId: string): Promise<SyncMetadata | undefined> {
  return db.syncMetadata.where("projectId").equals(projectId).first();
}

export async function saveSyncMetadata(metadata: Omit<SyncMetadata, "id" | "updatedAt">): Promise<SyncMetadata> {
  return db.transaction("rw", db.syncMetadata, db.projects, async () => {
    if (!(await db.projects.get(metadata.projectId))) {
      throw new LocalizedError("error.project.notFound");
    }
    const existing = await getSyncMetadata(metadata.projectId);
    const now = Date.now();
    const next: SyncMetadata = {
      id: existing?.id ?? makeId("sync"),
      ...existing,
      ...normalizeSyncMetadataInput(metadata),
      updatedAt: now
    };
    await db.syncMetadata.put(next);
    return next;
  });
}

function normalizeSyncMetadataInput(metadata: Omit<SyncMetadata, "id" | "updatedAt">): Omit<SyncMetadata, "id" | "updatedAt"> {
  return {
    ...metadata,
    remoteId: metadata.remoteId?.trim() || undefined,
    lastSyncedAt: normalizeOptionalTimestamp(metadata.lastSyncedAt),
    remoteUpdatedAt: normalizeOptionalTimestamp(metadata.remoteUpdatedAt)
  };
}

function normalizeOptionalTimestamp(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

let defaultMappingPending: Promise<MidiMapping> | undefined;

export function ensureDefaultMapping(): Promise<MidiMapping> {
  defaultMappingPending ??= createDefaultMapping().finally(() => {
    defaultMappingPending = undefined;
  });
  return defaultMappingPending;
}

async function createDefaultMapping(): Promise<MidiMapping> {
  const existing = await db.midiMappings.where("name").equals(MPD218_MAPPING_NAME).first();
  if (existing) return existing;
  const mapping: MidiMapping = {
    id: makeId("mapping"),
    name: MPD218_MAPPING_NAME,
    deviceName: MPD218_DEVICE_NAME,
    mappings: createMpd218Mappings(),
    updatedAt: Date.now()
  };
  try {
    await saveMidiMapping(mapping);
  } catch (error) {
    const concurrent = await db.midiMappings.where("name").equals(MPD218_MAPPING_NAME).first();
    if (concurrent) return concurrent;
    throw error;
  }
  return mapping;
}

export async function touchProject(projectId: string): Promise<void> {
  await touchProjectRecord(projectId);
}

async function touchProjectRecord(projectId: string, updatedAt = Date.now()): Promise<void> {
  const project = await db.projects.get(projectId);
  if (project) {
    await db.projects.put({ ...project, updatedAt, version: project.version + 1 });
  }
}

export type ProjectSequenceBundle = {
  patterns: SequencePattern[];
  events: SequenceEvent[];
};

export async function replaceProjectBundle(
  project: Project,
  pads: Pad[],
  samples: Array<{ sample: Sample; blob?: Blob }>,
  mappings: MidiMapping[],
  sequence: ProjectSequenceBundle = { patterns: [], events: [] }
): Promise<void> {
  const normalizedProject = normalizeProject(project);
  const normalizedPads = pads.map(normalizePad);
  const normalizedSamples = samples.map(({ sample, blob }) => ({ sample: normalizeSample(sample), blob }));
  await validateReplacementBundle(normalizedProject, normalizedPads, normalizedSamples, mappings);
  validateReplacementSequence(normalizedProject, normalizedPads, sequence);
  await db.transaction(
    "rw",
    [db.projects, db.pads, db.samples, db.sampleBlobs, db.midiMappings, db.syncMetadata, db.sequencePatterns, db.sequenceEvents],
    async () => {
      await validateReplacementRecordOwnership(normalizedProject.id, normalizedPads, normalizedSamples, sequence);
      await validateReplacementMappingOwnership(mappings);
      await db.projects.put(normalizedProject);
      await db.pads.where("projectId").equals(project.id).delete();
      await db.samples.where("projectId").equals(project.id).delete();
      await db.sampleBlobs.where("projectId").equals(project.id).delete();
      await db.syncMetadata.where("projectId").equals(project.id).delete();
      await db.sequenceEvents.where("projectId").equals(project.id).delete();
      await db.sequencePatterns.where("projectId").equals(project.id).delete();
      await db.pads.bulkPut(normalizedPads);
      if (normalizedSamples.length > 0) {
        await db.samples.bulkPut(normalizedSamples.map(({ sample }) => sample));
        await db.sampleBlobs.bulkPut(
          normalizedSamples.map(({ sample, blob }) => ({
            sampleId: sample.id,
            projectId: sample.projectId,
            blob: blob as Blob,
            updatedAt: Date.now()
          }))
        );
      }
      if (mappings.length > 0) {
        const mappingsToSave = await Promise.all(
          mappings.map(async (mapping) => {
            const existing = await db.midiMappings.where("name").equals(mapping.name).first();
            return existing ? { ...mapping, id: existing.id } : mapping;
          })
        );
        await db.midiMappings.bulkPut(mappingsToSave);
      }
      if (sequence.patterns.length > 0) {
        await db.sequencePatterns.bulkPut(sequence.patterns);
      }
      if (sequence.events.length > 0) {
        await db.sequenceEvents.bulkPut(sequence.events);
      }
    }
  );
}

function validateReplacementSequence(project: Project, pads: Pad[], sequence: ProjectSequenceBundle): void {
  const padIds = new Set(pads.map((pad) => pad.id));
  const patternIds = new Set<string>();
  const stepCountByPattern = new Map<string, number>();
  for (const pattern of sequence.patterns) {
    if (
      !pattern.id ||
      pattern.projectId !== project.id ||
      patternIds.has(pattern.id) ||
      !pattern.name ||
      !Number.isInteger(pattern.stepCount) ||
      pattern.stepCount < 1 ||
      pattern.stepCount > 32 ||
      !Number.isFinite(pattern.createdAt) ||
      pattern.createdAt < 0 ||
      !Number.isFinite(pattern.updatedAt) ||
      pattern.updatedAt < 0
    ) {
      throw new LocalizedError("error.bundle.invalidPatterns");
    }
    patternIds.add(pattern.id);
    stepCountByPattern.set(pattern.id, pattern.stepCount);
  }
  const eventIds = new Set<string>();
  const occupied = new Set<string>();
  for (const event of sequence.events) {
    const stepCount = stepCountByPattern.get(event.patternId);
    const key = `${event.patternId}:${event.padId}:${event.step}`;
    if (
      !event.id ||
      event.projectId !== project.id ||
      eventIds.has(event.id) ||
      stepCount === undefined ||
      !padIds.has(event.padId) ||
      !Number.isInteger(event.step) ||
      event.step < 0 ||
      event.step >= stepCount ||
      !Number.isFinite(event.velocity) ||
      event.velocity < 0 ||
      event.velocity > 1 ||
      !Number.isInteger(event.lengthSteps) ||
      event.lengthSteps < 1 ||
      event.lengthSteps > stepCount ||
      occupied.has(key) ||
      !Number.isFinite(event.createdAt) ||
      event.createdAt < 0 ||
      !Number.isFinite(event.updatedAt) ||
      event.updatedAt < 0
    ) {
      throw new LocalizedError("error.bundle.invalidEvents");
    }
    eventIds.add(event.id);
    occupied.add(key);
  }
}

async function validateReplacementRecordOwnership(
  projectId: string,
  pads: Pad[],
  samples: Array<{ sample: Sample }>,
  sequence: ProjectSequenceBundle
): Promise<void> {
  const existingPads = await db.pads.bulkGet(pads.map((pad) => pad.id));
  if (existingPads.some((pad) => pad && pad.projectId !== projectId)) {
    throw new LocalizedError("error.bundle.padOwnedByOther");
  }
  const existingSamples = await db.samples.bulkGet(samples.map(({ sample }) => sample.id));
  if (existingSamples.some((sample) => sample && sample.projectId !== projectId)) {
    throw new LocalizedError("error.bundle.sampleOwnedByOther");
  }
  const existingPatterns = await db.sequencePatterns.bulkGet(sequence.patterns.map((pattern) => pattern.id));
  if (existingPatterns.some((pattern) => pattern && pattern.projectId !== projectId)) {
    throw new LocalizedError("error.bundle.patternOwnedByOther");
  }
}

async function validateReplacementMappingOwnership(mappings: MidiMapping[]): Promise<void> {
  const existingMappings = await db.midiMappings.bulkGet(mappings.map((mapping) => mapping.id));
  if (existingMappings.some((existing, index) => existing && existing.name !== mappings[index]?.name)) {
    throw new LocalizedError("error.bundle.mappingOwnedByOther");
  }
}

async function validateReplacementBundle(
  project: Project,
  pads: Pad[],
  samples: Array<{ sample: Sample; blob?: Blob }>,
  mappings: MidiMapping[]
): Promise<void> {
  if (
    !project.id ||
    !Number.isFinite(project.createdAt) ||
    project.createdAt < 0 ||
    !Number.isFinite(project.updatedAt) ||
    project.updatedAt < 0 ||
    !Number.isInteger(project.version) ||
    project.version < 1
  ) {
    throw new LocalizedError("error.bundle.invalidProjectMeta");
  }
  if (pads.length !== BANKS.length * 16) {
    throw new LocalizedError("error.bundle.missingPads");
  }
  const padIds = new Set<string>();
  const positions = new Set<string>();
  const midiNotes = new Set<number>();
  for (const pad of pads) {
    const position = `${pad.bank}:${pad.padIndex}`;
    if (
      !pad.id ||
      pad.projectId !== project.id ||
      !BANKS.includes(pad.bank) ||
      !isIntegerInRange(pad.padIndex, 0, 15) ||
      padIds.has(pad.id) ||
      positions.has(position)
    ) {
      throw new LocalizedError("error.bundle.duplicatePads");
    }
    if (pad.midiNote !== undefined && midiNotes.has(pad.midiNote)) {
      throw new LocalizedError("error.bundle.duplicateNotes");
    }
    padIds.add(pad.id);
    positions.add(position);
    if (pad.midiNote !== undefined) midiNotes.add(pad.midiNote);
  }
  const sampleIds = new Set<string>();
  for (const { sample, blob } of samples) {
    if (
      !sample.id ||
      sample.projectId !== project.id ||
      sampleIds.has(sample.id) ||
      !/^[a-f0-9]{64}$/i.test(sample.hash) ||
      !sample.name ||
      !sample.mimeType ||
      !Number.isFinite(sample.size) ||
      sample.size <= 0 ||
      !Number.isFinite(sample.createdAt) ||
      sample.createdAt < 0 ||
      !Number.isFinite(sample.updatedAt) ||
      sample.updatedAt < 0
    ) {
      throw new LocalizedError("error.bundle.duplicateSamples");
    }
    if (!blob || blob.size <= 0) {
      throw new LocalizedError("error.bundle.missingSampleFile", { name: sample.name || t("format.unnamedSample") });
    }
    if (blob.size !== sample.size) {
      throw new LocalizedError("error.bundle.sampleSizeMismatch", { name: sample.name });
    }
    if ((await sha256Blob(blob)).toLowerCase() !== sample.hash.toLowerCase()) {
      throw new LocalizedError("error.bundle.sampleHashMismatch", { name: sample.name });
    }
    sampleIds.add(sample.id);
  }
  if (pads.some((pad) => pad.sampleId && !sampleIds.has(pad.sampleId))) {
    throw new LocalizedError("error.bundle.missingSampleRefs");
  }
  const mappingIds = new Set<string>();
  const mappingNames = new Set<string>();
  for (const mapping of mappings) {
    const mappingTargets = new Set<string>();
    if (
      !mapping.id ||
      !mapping.name ||
      mappingIds.has(mapping.id) ||
      mappingNames.has(mapping.name) ||
      !Number.isFinite(mapping.updatedAt) ||
      mapping.updatedAt < 0 ||
      Object.entries(mapping.mappings).some(([note, target]) => {
        const midiNote = Number(note);
        const targetKey = `${target.bank}:${target.padIndex}`;
        const invalid =
          !/^(?:[0-9]|[1-9][0-9]|1[01][0-9]|12[0-7])$/.test(note) ||
          !isIntegerInRange(midiNote, 0, 127) ||
          !BANKS.includes(target.bank) ||
          !isIntegerInRange(target.padIndex, 0, 15) ||
          mappingTargets.has(targetKey);
        mappingTargets.add(targetKey);
        return invalid;
      })
    ) {
      throw new LocalizedError("error.bundle.invalidMidiMappings");
    }
    mappingIds.add(mapping.id);
    mappingNames.add(mapping.name);
  }
}
