import { isAudioFile } from "./file";

export type DroppedKind = "project" | "audio" | "unsupported";

/**
 * What a dropped file is, decided by name and type only.
 *
 * A dropped bundle is validated by the importer, not here: a `.json` is a
 * candidate, and a malformed one fails with the import error the settings panel
 * already uses. Anything that is neither audio nor JSON cannot be read at all,
 * and says so instead of vanishing.
 */
export function classifyDroppedFile(file: { name: string; type: string }): DroppedKind {
  const name = file.name.trim().toLowerCase();
  if (name.endsWith(".webmpc.json") || name.endsWith(".json")) return "project";
  if (isAudioFile(file)) return "audio";
  return "unsupported";
}

export type DroppedFilePartition = {
  projects: File[];
  audio: File[];
  unsupported: File[];
};

export function partitionDroppedFiles(files: File[]): DroppedFilePartition {
  const partition: DroppedFilePartition = { projects: [], audio: [], unsupported: [] };
  for (const file of files) {
    const kind = classifyDroppedFile(file);
    if (kind === "project") partition.projects.push(file);
    else if (kind === "audio") partition.audio.push(file);
    else partition.unsupported.push(file);
  }
  return partition;
}

/**
 * Which edge of the screen the drop card moves to.
 *
 * The card was centred, so on a phone it covered the middle two pad rows, and
 * the outline of the pad under the pointer — the thing it exists to show — sat
 * behind it. It now takes the half of the screen the pad is not in.
 */
export function dropCardAnchor(padTop: number, padBottom: number, viewportHeight: number): "top" | "bottom" {
  return (padTop + padBottom) / 2 < viewportHeight / 2 ? "bottom" : "top";
}
