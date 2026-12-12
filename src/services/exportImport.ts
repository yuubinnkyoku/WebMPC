import { LocalizedError, t } from "../i18n/translate";
import type { ExportedProject, MidiMapping, Pad, Project, Sample, SequenceEvent, SequencePattern } from "../types/models";
import { dataUrlToBlob, blobToDataUrl, downloadJson, isAudioDataUrl } from "../utils/file";
import { makeId } from "../utils/id";
import { stripProjectRemoteId, stripSampleRemoteFileId } from "../utils/localSyncMetadata";
import { importedProjectName, nextAvailableName } from "../utils/projectName";
import { findMissingSampleBlobNames } from "../utils/remoteSamples";
import { sampleFailureParams } from "../utils/sampleLoadMessage";
import { db, getMidiMappings, getSequenceEvents, getSequencePattern, replaceProjectBundle } from "./storage";

/** Counts what the bundle had to leave out; the caller reports it. */
export type ExportSummary = { detachedPads: number };

export async function exportProject(projectId: string, summary?: ExportSummary): Promise<ExportedProject> {
  const project = await db.projects.get(projectId);
  if (!project) throw new LocalizedError("error.project.notFound");
  const pads = await db.pads.where("projectId").equals(projectId).toArray();
  const samples = await db.samples.where("projectId").equals(projectId).toArray();
  const blobs = await db.sampleBlobs.where("projectId").equals(projectId).toArray();
  const pattern = await getSequencePattern(projectId);
  const sequenceEvents = pattern
    ? (await getSequenceEvents(projectId)).filter((event) => event.patternId === pattern.id)
    : [];
  const blobBySample = new Map(blobs.map((entry) => [entry.sampleId, entry.blob]));
  const missingBlobNames = findMissingSampleBlobNames(samples, samples.map((sample) => ({ blob: blobBySample.get(sample.id) })));
  if (missingBlobNames.length > 0) {
    // The engine already names the samples it cannot load; the export used to
    // throw a plain Error, which the banner replaced with "could not export".
    // The moment a profile is damaged is the moment the backup must explain
    // itself, so this carries the same counts and names.
    throw new LocalizedError("error.samples.export", sampleFailureParams(missingBlobNames));
  }
  // A pad can point at a sample row that is gone (an interrupted write, a
  // damaged profile). The bundle used to carry that dangling id and was then
  // rejected by this app's own importer: a backup that only fails on restore.
  // The pad is empty on screen, so it is exported empty.
  const sampleIds = new Set(samples.map((sample) => sample.id));
  const detachedPads = pads.filter((pad) => pad.sampleId !== undefined && !sampleIds.has(pad.sampleId)).length;
  const exportablePads = detachedPads === 0 ? pads : pads.map((pad) => (pad.sampleId !== undefined && !sampleIds.has(pad.sampleId) ? { ...pad, sampleId: undefined } : pad));
  if (summary) summary.detachedPads = detachedPads;
  const samplesWithData = await Promise.all(
    samples.map(async (sample) => ({
      ...stripSampleRemoteFileId(sample),
      dataUrl: await blobToDataUrl(blobBySample.get(sample.id) as Blob)
    }))
  );
  return {
    format: "webmpc-project",
    exportedAt: Date.now(),
    project: stripProjectRemoteId(project),
    pads: exportablePads,
    samples: samplesWithData,
    midiMappings: await getMidiMappings(),
    patterns: pattern ? [pattern] : [],
    sequenceEvents
  };
}

export async function downloadProject(projectId: string): Promise<{ filename: string; detachedPads: number }> {
  const summary: ExportSummary = { detachedPads: 0 };
  const exported = await exportProject(projectId, summary);
  const filename = formatProjectExportFilename(exported.project.name);
  downloadJson(filename, exported);
  return { filename, detachedPads: summary.detachedPads };
}

export function formatProjectExportFilename(projectName: string): string {
  const slug = projectName
    .trim()
    .normalize("NFKC")
    .replaceAll(/[^\p{L}\p{N}_]+/gu, "-")
    .replaceAll(/^-+|-+$/g, "")
    .toLowerCase()
    // A 200-character Japanese name is 600 bytes on disk; 80 code points stay
    // under the common 255-byte limit even with the extension.
    .slice(0, 80);
  // Windows refuses CON, PRN, AUX, NUL, COM1-9 and LPT1-9 as file names, and
  // Chromium rewrites them silently. Prefix so the toast names the real file.
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(slug);
  return `${reserved ? `_${slug}` : slug || "webmpc"}.webmpc.json`;
}

export async function importProjectFile(file: File): Promise<Project> {
  const parsed = parseExportedProject(await file.text());
  const now = Date.now();
  const idMap = new Map<string, string>();
  const project: Project = {
    ...stripProjectRemoteId(parsed.project),
    id: makeId("project"),
    name: nextAvailableName(
      importedProjectName(parsed.project.name, t("project.importSuffix")),
      (await db.projects.toArray()).map((item) => item.name)
    ),
    createdAt: now,
    updatedAt: now
  };
  const samples = await Promise.all(
    parsed.samples.map(async (sample) => {
      const newId = makeId("sample");
      idMap.set(sample.id, newId);
      const importedSample: Sample = { ...stripSampleRemoteFileId(sample), id: newId, projectId: project.id, createdAt: now, updatedAt: now };
      return { sample: importedSample, blob: await dataUrlToBlob(sample.dataUrl) };
    })
  );
  const padIdMap = new Map<string, string>();
  const pads: Pad[] = parsed.pads.map((pad) => {
    const newId = makeId("pad");
    padIdMap.set(pad.id, newId);
    return {
      ...pad,
      id: newId,
      projectId: project.id,
      sampleId: pad.sampleId ? idMap.get(pad.sampleId) : undefined,
      updatedAt: now
    };
  });
  const mappings: MidiMapping[] = parsed.midiMappings.map((mapping) => ({ ...mapping, id: makeId("mapping"), updatedAt: now }));
  const patternIdMap = new Map<string, string>();
  const patterns: SequencePattern[] = (parsed.patterns ?? []).map((pattern) => {
    const newId = makeId("pattern");
    patternIdMap.set(pattern.id, newId);
    return { ...pattern, id: newId, projectId: project.id, createdAt: now, updatedAt: now };
  });
  const sequenceEvents: SequenceEvent[] = (parsed.sequenceEvents ?? []).flatMap((event) => {
    const patternId = patternIdMap.get(event.patternId);
    const padId = padIdMap.get(event.padId);
    if (!patternId || !padId) return [];
    return [
      {
        ...event,
        id: makeId("event"),
        projectId: project.id,
        patternId,
        padId,
        createdAt: now,
        updatedAt: now
      }
    ];
  });
  await replaceProjectBundle(project, pads, samples, mappings, { patterns, events: sequenceEvents });
  return project;
}

export function parseExportedProject(text: string): ExportedProject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new LocalizedError("error.bundle.invalidJson");
  }
  if (!isRecord(parsed) || parsed.format !== "webmpc-project") {
    throw new LocalizedError("error.bundle.unsupportedFormat");
  }
  if (!isFiniteNumber(parsed.exportedAt) || parsed.exportedAt < 0) {
    throw new LocalizedError("error.bundle.missingExportMeta");
  }
  validateProjectBundlePayload({
    project: parsed.project,
    pads: parsed.pads,
    samples: parsed.samples,
    midiMappings: parsed.midiMappings,
    patterns: parsed.patterns,
    sequenceEvents: parsed.sequenceEvents,
    requireSampleDataUrl: true
  });
  return parsed as ExportedProject;
}

export function validateProjectBundlePayload(payload: {
  project: unknown;
  pads: unknown;
  samples: unknown;
  midiMappings?: unknown;
  patterns?: unknown;
  sequenceEvents?: unknown;
  requireSampleDataUrl?: boolean;
}): void {
  if (
    !isRecord(payload.project) ||
    typeof payload.project.id !== "string" ||
    typeof payload.project.name !== "string" ||
    !isFiniteNumber(payload.project.bpm) ||
    payload.project.bpm < 20 ||
    payload.project.bpm > 300 ||
    !isFiniteNumber(payload.project.createdAt) ||
    payload.project.createdAt < 0 ||
    !isFiniteNumber(payload.project.updatedAt) ||
    payload.project.updatedAt < 0 ||
    !isIntegerInRange(payload.project.version, 1, Number.MAX_SAFE_INTEGER)
  ) {
    throw new LocalizedError("error.bundle.missingProjectMeta");
  }
  const midiMappings = payload.midiMappings ?? [];
  const patterns = payload.patterns ?? [];
  const sequenceEvents = payload.sequenceEvents ?? [];
  if (
    !Array.isArray(payload.pads) ||
    !Array.isArray(payload.samples) ||
    !Array.isArray(midiMappings) ||
    !Array.isArray(patterns) ||
    !Array.isArray(sequenceEvents)
  ) {
    throw new LocalizedError("error.bundle.missingArrays");
  }
  if (!payload.pads.every(isExportedPad)) {
    throw new LocalizedError("error.bundle.invalidPads");
  }
  if (!payload.samples.every((sample) => isExportedSample(sample, Boolean(payload.requireSampleDataUrl)))) {
    throw new LocalizedError("error.bundle.invalidSamples");
  }
  if (!midiMappings.every(isExportedMidiMapping)) {
    throw new LocalizedError("error.bundle.invalidMidiMappings");
  }
  if (!patterns.every(isExportedSequencePattern)) {
    throw new LocalizedError("error.bundle.invalidPatterns");
  }
  if (!sequenceEvents.every(isExportedSequenceEvent)) {
    throw new LocalizedError("error.bundle.invalidEvents");
  }
  const samples = payload.samples as Sample[];
  const pads = payload.pads as Pad[];
  const project = payload.project as Project;
  if (pads.some((pad) => pad.projectId !== project.id) || samples.some((sample) => sample.projectId !== project.id)) {
    throw new LocalizedError("error.bundle.otherProject");
  }
  if (!hasCompletePadSet(pads)) {
    throw new LocalizedError("error.bundle.missingPads");
  }
  const midiNotes = pads.flatMap((pad) => (pad.midiNote === undefined ? [] : [pad.midiNote]));
  if (new Set(midiNotes).size !== midiNotes.length) {
    throw new LocalizedError("error.bundle.duplicateNotes");
  }
  const sampleIds = new Set(samples.map((sample) => sample.id));
  if (pads.some((pad) => pad.sampleId !== undefined && !sampleIds.has(pad.sampleId))) {
    throw new LocalizedError("error.bundle.missingSampleRefs");
  }
  validateSequenceReferences(project, pads, patterns as SequencePattern[], sequenceEvents as SequenceEvent[]);
}

function validateSequenceReferences(
  project: Project,
  pads: Pad[],
  patterns: SequencePattern[],
  events: SequenceEvent[]
): void {
  const padIds = new Set(pads.map((pad) => pad.id));
  const patternIds = new Set<string>();
  const stepCountByPattern = new Map<string, number>();
  for (const pattern of patterns) {
    if (pattern.projectId !== project.id || patternIds.has(pattern.id)) {
      throw new LocalizedError("error.bundle.duplicatePatterns");
    }
    patternIds.add(pattern.id);
    stepCountByPattern.set(pattern.id, pattern.stepCount);
  }
  const eventIds = new Set<string>();
  const occupied = new Set<string>();
  for (const event of events) {
    const stepCount = stepCountByPattern.get(event.patternId);
    const key = `${event.patternId}:${event.padId}:${event.step}`;
    if (
      event.projectId !== project.id ||
      eventIds.has(event.id) ||
      stepCount === undefined ||
      !padIds.has(event.padId) ||
      event.step < 0 ||
      event.step >= stepCount ||
      event.lengthSteps > stepCount ||
      occupied.has(key)
    ) {
      throw new LocalizedError("error.bundle.duplicateEvents");
    }
    eventIds.add(event.id);
    occupied.add(key);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isExportedPad(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.projectId === "string" &&
    (value.bank === "A" || value.bank === "B" || value.bank === "C" || value.bank === "D") &&
    isIntegerInRange(value.padIndex, 0, 15) &&
    isFiniteNumber(value.gain) &&
    value.gain >= 0 &&
    value.gain <= 1.5 &&
    isFiniteNumber(value.pan) &&
    value.pan >= -1 &&
    value.pan <= 1 &&
    isFiniteNumber(value.pitch) &&
    value.pitch >= -24 &&
    value.pitch <= 24 &&
    isFiniteNumber(value.startMs) &&
    value.startMs >= 0 &&
    typeof value.oneShot === "boolean" &&
    isFiniteNumber(value.updatedAt) &&
    value.updatedAt >= 0 &&
    (value.sampleId === undefined || typeof value.sampleId === "string") &&
    (value.midiNote === undefined || isIntegerInRange(value.midiNote, 0, 127)) &&
    (value.endMs === undefined || (isFiniteNumber(value.endMs) && value.endMs >= 0)) &&
    (value.chokeGroup === undefined || typeof value.chokeGroup === "string")
  );
}

function isExportedSample(value: unknown, requireDataUrl: boolean): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.projectId === "string" &&
    typeof value.hash === "string" &&
    /^[a-f0-9]{64}$/i.test(value.hash) &&
    typeof value.name === "string" &&
    typeof value.mimeType === "string" &&
    isFiniteNumber(value.size) &&
    value.size > 0 &&
    (value.durationMs === undefined || (isFiniteNumber(value.durationMs) && value.durationMs >= 0)) &&
    isFiniteNumber(value.createdAt) &&
    value.createdAt >= 0 &&
    isFiniteNumber(value.updatedAt) &&
    value.updatedAt >= 0 &&
    (requireDataUrl ? typeof value.dataUrl === "string" && isAudioDataUrl(value.dataUrl) : value.dataUrl === undefined || (typeof value.dataUrl === "string" && isAudioDataUrl(value.dataUrl)))
  );
}

function isExportedMidiMapping(value: unknown): boolean {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    !isRecord(value.mappings) ||
    !Object.keys(value.mappings).every(isMidiNoteKey) ||
    !Object.values(value.mappings).every(isMidiMappingTarget) ||
    !isFiniteNumber(value.updatedAt) ||
    value.updatedAt < 0
  ) {
    return false;
  }
  const targets = Object.values(value.mappings).map((target) => {
    const mappingTarget = target as { bank: string; padIndex: number };
    return `${mappingTarget.bank}:${mappingTarget.padIndex}`;
  });
  return new Set(targets).size === targets.length;
}

function isMidiMappingTarget(value: unknown): boolean {
  return (
    isRecord(value) &&
    (value.bank === "A" || value.bank === "B" || value.bank === "C" || value.bank === "D") &&
    isIntegerInRange(value.padIndex, 0, 15)
  );
}

function isExportedSequencePattern(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.projectId === "string" &&
    typeof value.name === "string" &&
    isIntegerInRange(value.stepCount, 1, 32) &&
    isFiniteNumber(value.createdAt) &&
    value.createdAt >= 0 &&
    isFiniteNumber(value.updatedAt) &&
    value.updatedAt >= 0
  );
}

function isExportedSequenceEvent(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.projectId === "string" &&
    typeof value.patternId === "string" &&
    typeof value.padId === "string" &&
    isIntegerInRange(value.step, 0, 31) &&
    isFiniteNumber(value.velocity) &&
    value.velocity >= 0 &&
    value.velocity <= 1 &&
    isIntegerInRange(value.lengthSteps, 1, 32) &&
    isFiniteNumber(value.createdAt) &&
    value.createdAt >= 0 &&
    isFiniteNumber(value.updatedAt) &&
    value.updatedAt >= 0
  );
}

function isMidiNoteKey(value: string): boolean {
  return /^(?:[0-9]|[1-9][0-9]|1[01][0-9]|12[0-7])$/.test(value);
}

function hasCompletePadSet(pads: Pad[]): boolean {
  if (pads.length !== 64) return false;
  const positions = new Set(pads.map((pad) => `${pad.bank}:${pad.padIndex}`));
  return positions.size === 64;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}
