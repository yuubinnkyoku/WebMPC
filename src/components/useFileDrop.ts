import { useEffect, useRef, useState } from "react";
import { toAppError } from "../i18n/translate";
import { useAppStore } from "../store/useAppStore";
import type { Pad, Project, Sample } from "../types/models";
import { partitionDroppedFiles } from "../utils/droppedFiles";
import { formatSampleName } from "../utils/sampleLoadMessage";
import { buildImportNotice } from "./sampleImportNotice";

type Args = {
  project?: Project;
  pads: Pad[];
  samples: Sample[];
  onRefresh: (projectId?: string) => Promise<void>;
};

const hasFiles = (event: DragEvent): boolean => Array.from(event.dataTransfer?.types ?? []).includes("Files");

/** The pad under the pointer, so a drop lands where the file was let go. */
function padUnderPointer(event: DragEvent): number | undefined {
  const target = document.elementFromPoint(event.clientX, event.clientY);
  const index = target?.closest?.<HTMLElement>("[data-pad-index]")?.dataset.padIndex;
  return index === undefined ? undefined : Number(index);
}

/**
 * Dropping files onto the app.
 *
 * There was no drop handling at all: 72 synthetic drops over four targets
 * produced zero notices, zero rows, and zero prevented defaults. A browser that
 * is not told otherwise opens the dropped file, which throws away the screen the
 * user was working on. The window now accepts the drop, reads audio onto the pad
 * under the pointer, and imports a project bundle as a new project.
 */
export function useFileDrop({ project, pads, samples, onRefresh }: Args) {
  const [dragging, setDragging] = useState(false);
  const setError = useAppStore((state) => state.setError);
  const showNotice = useAppStore((state) => state.showNotice);
  const selectedPadIndex = useAppStore((state) => state.selectedPadIndex);
  const selectedBank = useAppStore((state) => state.selectedBank);
  const setSelectedPadIndex = useAppStore((state) => state.setSelectedPadIndex);
  // The listeners are bound once; the values they need are read from refs.
  const latest = useRef({ project, pads, samples, onRefresh, selectedPadIndex, selectedBank });
  latest.current = { project, pads, samples, onRefresh, selectedPadIndex, selectedBank };

  useEffect(() => {
    let depth = 0;

    async function readDroppedFiles(files: File[], target?: number) {
      const { project: currentProject, pads: currentPads, samples: currentSamples, onRefresh: refresh } = latest.current;
      const { projects, audio, unsupported } = partitionDroppedFiles(files);
      if (projects.length > 0) {
        if (files.length > 1) {
          setError({ key: "error.drop.oneProject" });
          return;
        }
        try {
          // Loaded on demand: a drop is a gesture, and the import pipeline is part
          // of the 244 kB entry chunk nobody needs until a file arrives.
          const { importProjectFile } = await import("../services/exportImport");
          const imported = await importProjectFile(projects[0]);
          await refresh(imported.id);
          showNotice({ key: "snackbar.projectImported", params: { name: imported.name } });
        } catch (error) {
          setError(toAppError(error, "error.project.import"));
        }
        return;
      }
      if (audio.length === 0) {
        setError({ key: "error.drop.unsupported", params: { name: unsupported[0]?.name ?? "" } });
        return;
      }
      if (!currentProject) {
        setError({ key: "error.drop.needsProject" });
        return;
      }
      // The pad surface draws one bank at a time, so the visible bank is the target.
      const padIndex = target ?? latest.current.selectedPadIndex;
      const bank = latest.current.selectedBank;
      const pad = currentPads.find((item) => item.bank === bank && item.padIndex === padIndex);
      if (pad) setSelectedPadIndex(padIndex);
      const previousSampleId = pad?.sampleId;
      const previousSampleName = pad?.sampleId
        ? currentSamples.find((item) => item.id === pad.sampleId)?.name
        : undefined;
      const previousTrim = { startMs: pad?.startMs ?? 0, endMs: pad?.endMs };
      const { assignSampleToPad, intakeSampleFile } = await import("../services/sampleIntake");
      const accepted: Sample[] = [];
      let reused = 0;
      let rejected: { name: string; reason: "invalid" | "empty" | "decode" } | undefined;
      for (const file of audio) {
        const result = await intakeSampleFile(currentProject.id, file);
        if (result.kind === "rejected") {
          rejected = { name: result.name, reason: result.reason };
          continue;
        }
        if (result.reused) reused += 1;
        accepted.push(result.sample);
      }
      const first = accepted[0];
      let trimAdjusted = false;
      if (first && pad) {
        const assignment = await assignSampleToPad(pad, first);
        trimAdjusted = assignment.trimAdjusted;
      }
      await refresh();
      if (rejected) {
        setError(
          rejected.reason === "decode"
            ? { key: "error.sample.decode", params: { name: formatSampleName(rejected.name) } }
            : rejected.reason === "empty"
              ? { key: "error.sample.empty" }
              : { key: "error.sample.notAudio" }
        );
      }
      // The same sentence the picker uses: a drop replaces the pad's sound just
      // as an import does, and it used to say only "imported".
      const notice = buildImportNotice({
        accepted,
        reused,
        trimAdjusted,
        pad,
        previousSampleId,
        previousSampleName,
        previousTrim
      });
      if (notice) showNotice(notice);
    }

    function onDragEnter(event: DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth += 1;
      setDragging(true);
    }
    function onDragOver(event: DragEvent) {
      if (!hasFiles(event)) return;
      // Without this the browser takes the drop and opens the file.
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    }
    function onDragLeave(event: DragEvent) {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    }
    function onDrop(event: DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setDragging(false);
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length === 0) return;
      const target = padUnderPointer(event);
      void readDroppedFiles(files, target);
    }

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [setError, setSelectedPadIndex, showNotice]);

  return { dragging };
}
