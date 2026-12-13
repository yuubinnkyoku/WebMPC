import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { ConfirmDialog, SelectField, SwitchField, TextField } from "../m3e/controls";
import { audioEngine } from "../services/audio";
import { sequencer } from "../services/sequencer";
import { deleteSample, patchPad } from "../services/storage";
import { assignSampleToPad, intakeSampleFile } from "../services/sampleIntake";
import { useAppStore } from "../store/useAppStore";
import type { Pad, Sample } from "../types/models";
import { formatBytes, formatDurationMs } from "../utils/format";
import { parseOptionalNumberInput, parseRequiredNumberInput } from "../utils/numberInput";
import { buildPadResetPatch, getModifiedPadParameters, snapshotPadParameters } from "../utils/padDefaults";
import { getSampleUsage, summarizeSampleLibrary } from "../utils/sampleUsage";
import { formatSampleName } from "../utils/sampleLoadMessage";
import { PanelHeader } from "./PanelHeader";
import { MicRecorder } from "./MicRecorder";
import { buildImportNotice } from "./sampleImportNotice";
import { copyPadSound, pastePadSound } from "./padSoundTransfer";

type Props = {
  projectId: string;
  pads: Pad[];
  samples: Sample[];
  onRefresh: (projectId?: string) => Promise<void>;
};

export function SamplePanel({ projectId, pads, samples, onRefresh }: Props) {
  const t = useT();
  const selectedBank = useAppStore((state) => state.selectedBank);
  const selectedPadIndex = useAppStore((state) => state.selectedPadIndex);
  const setSelectedPadIndex = useAppStore((state) => state.setSelectedPadIndex);
  const setLearningPad = useAppStore((state) => state.setLearningPad);
  const learningPad = useAppStore((state) => state.learningPad);
  const padClipboard = useAppStore((state) => state.padClipboard);
  const midiEnabled = useAppStore((state) => state.midiEnabled);
  const midiInputs = useAppStore((state) => state.midiInputs);
  const setError = useAppStore((state) => state.setError);
  const showNotice = useAppStore((state) => state.showNotice);
  // Deleting a sample used to be reachable only through the selected pad, so a
  // file that no pad pointed at could not be deleted at all. The inventory below
  // names the row instead of assuming it is the assigned one.
  const [pendingDeleteSampleId, setPendingDeleteSampleId] = useState<string | undefined>(undefined);
  const librarySummary = useRef<HTMLElement | null>(null);
  const [trimError, setTrimError] = useState<"start" | "end" | undefined>(undefined);
  const [chokeDraft, setChokeDraft] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const sampleSelect = useRef<HTMLSelectElement>(null);
  const pad = pads.find((item) => item.bank === selectedBank && item.padIndex === selectedPadIndex);
  const assignedSample = samples.find((sample) => sample.id === pad?.sampleId);
  const assignedSampleName = assignedSample ? formatSampleName(assignedSample.name) : undefined;

  useEffect(() => {
    setChokeDraft(pad?.chokeGroup ?? "");
  }, [pad?.id, pad?.chokeGroup]);

  async function handleFiles(files: File[]) {
    if (files.length === 0) return;
    // A new attempt supersedes the last failure; otherwise a successful retry
    // leaves its own error banner on screen next to the success notice.
    setError(undefined);
    const previousSampleId = pad?.sampleId;
    const previousSampleName = assignedSample?.name;
    const previousTrim = { startMs: pad?.startMs ?? 0, endMs: pad?.endMs };
    const imported: Sample[] = [];
    let reused = 0;
    let rejected: { name: string; reason: "invalid" | "empty" | "decode" } | undefined;
    try {
      for (const file of files) {
        const result = await intakeSampleFile(projectId, file);
        if (result.kind === "rejected") {
          rejected = { name: result.name, reason: result.reason };
          continue;
        }
        if (result.reused) reused += 1;
        imported.push(result.sample);
      }
      const first = imported[0];
      let trimAdjusted = false;
      if (first && pad) {
        const assignment = await assignSampleToPad(pad, first);
        trimAdjusted = assignment.trimAdjusted;
      }
      await onRefresh();
      if (rejected) {
        setError(
          rejected.reason === "decode"
            ? { key: "error.sample.decode", params: { name: formatSampleName(rejected.name) } }
            : rejected.reason === "empty"
              ? { key: "error.sample.empty" }
              : { key: "error.sample.notAudio" }
        );
      }
      const notice = buildImportNotice({
        accepted: imported,
        reused,
        trimAdjusted,
        pad,
        previousSampleId,
        previousSampleName,
        previousTrim
      });
      if (notice) showNotice(notice);
    } catch (error) {
      setError(toAppError(error, "error.sample.import"));
    }
  }

  useEffect(() => {
    setTrimError(undefined);
  }, [pad?.id]);

  async function updatePad(updates: Partial<Pad>, edited: "start" | "end" = "end") {
    if (!pad) return;
    const durationMs = assignedSample?.durationMs;
    if (updates.startMs !== undefined || "endMs" in updates) {
      const nextStart = updates.startMs ?? pad.startMs;
      const nextEnd = "endMs" in updates ? updates.endMs : pad.endMs;
      // The complaint belongs on the field that was typed into. Entering a start
      // past the end used to draw the message under End, which the user had not
      // touched and which was not wrong.
      if (nextEnd !== undefined && nextEnd <= nextStart) {
        setTrimError(edited);
        return;
      }
      if (durationMs !== undefined && nextStart >= durationMs) {
        setTrimError(edited);
        return;
      }
      if (durationMs !== undefined && nextEnd !== undefined && nextEnd > durationMs) {
        updates = { ...updates, endMs: durationMs };
      }
      setTrimError(undefined);
    }
    try {
      await patchPad(pad.id, updates);
      await onRefresh();
    } catch (error) {
      setError(toAppError(error, "error.pad.update"));
    }
  }

  /**
   * Point the pad at a sample, and keep the trim honest about it.
   *
   * The seven sound settings belong to the pad, so they survive a change of
   * file — that is the point of a kit. A trim does not: a window that fitted a
   * two-second file can start past the end of a nine-hundred-millisecond one,
   * and the pad then shows the new name, plays nothing, and has no error to
   * explain it. The window is reset to the whole new sample and the notice says
   * so.
   */
  async function assignSample(sampleId: string | undefined) {
    if (!pad) return;
    const sample = samples.find((item) => item.id === sampleId);
    try {
      const { trimAdjusted } = await assignSampleToPad(pad, sample);
      await onRefresh();
      if (trimAdjusted && sample) {
        showNotice({ key: "sample.trimAdjusted", params: { start: 0, end: Math.round(sample.durationMs ?? 0) } });
      }
    } catch (error) {
      setError(toAppError(error, "error.pad.update"));
    }
  }

  /**
   * Clearing keeps the pad's tuning and says how much of it there is. It also
   * carries an undo: removing a sound from a pad looked harmless because the
   * sample stayed in the library, but the pad kept eight values that had to be
   * retyped to get the sound back.
   */
  async function clearSample() {
    if (!pad) return;
    const kept = getModifiedPadParameters(pad).length;
    const before = { sampleId: pad.sampleId, startMs: pad.startMs, endMs: pad.endMs };
    try {
      await assignSampleToPad(pad, undefined);
      await onRefresh();
      showNotice({
        key: kept > 0 ? "sample.clearKept" : "sample.cleared",
        params: { count: kept, pad: `${pad.bank}${pad.padIndex + 1}` },
        action: { kind: "undoPadPaste", padId: pad.id, patch: before }
      });
    } catch (error) {
      setError(toAppError(error, "error.pad.update"));
    }
  }

  /**
   * A sample that a pad plays asks first and names what it takes with it. One
   * that nothing plays has no references to break, so it goes straight away and
   * says how much room it freed — the file is still on the user's disk.
   */
  function requestDeleteSample(target: Sample) {
    if (pads.some((item) => item.sampleId === target.id)) {
      setPendingDeleteSampleId(target.id);
      return;
    }
    void removeSample(target);
  }

  async function removeSample(target: Sample) {
    try {
      audioEngine.unloadSample(target.id);
      await deleteSample(target.id);
      await onRefresh();
      await sequencer.reloadEvents();
      showNotice({
        key: "sample.libraryFreed",
        params: { name: formatSampleName(target.name), size: formatBytes(target.size) }
      });
      // The row that held the focus is gone; the inventory summary is the
      // nearest surviving heading instead of the document body.
      librarySummary.current?.focus();
    } catch (error) {
      setError(toAppError(error, "error.sample.delete"));
    }
  }

  /**
   * Put the seven sound parameters back to their factory values. Reversing this
   * costs one tap per field otherwise — and only for a user who remembers seven
   * numbers — so the notice carries the previous values and offers the undo.
   */
  async function resetPadParameters() {
    if (!pad) return;
    const previous = snapshotPadParameters(pad);
    const label = `${pad.bank}${pad.padIndex + 1}`;
    try {
      setTrimError(undefined);
      await patchPad(pad.id, buildPadResetPatch());
      await onRefresh();
      showNotice({
        key: "snackbar.padReset",
        params: { pad: label },
        action: { kind: "undoPadReset", padId: pad.id, patch: previous }
      });
    } catch (error) {
      setError(toAppError(error, "error.pad.update"));
    }
  }

  if (!pad) return null;

  // The trim fields accept what the loaded file can hold. Without a loaded
  // sample there is nothing to trim, so the ceiling stays where it was.
  const trimMaxMs = assignedSample?.durationMs !== undefined ? Math.max(0, Math.round(assignedSample.durationMs)) : 600000;
  const sampleUsages = getSampleUsage(samples, pads);
  const library = summarizeSampleLibrary(sampleUsages);
  const pendingDeleteSample = samples.find((sample) => sample.id === pendingDeleteSampleId);
  const modified = new Set(getModifiedPadParameters(pad));
  const modifiedCount = modified.size;
  const learning = learningPad?.bank === pad.bank && learningPad.padIndex === pad.padIndex;
  // Learning waits for a MIDI note. Without an enabled input it waits forever,
  // so the control that starts it says why it cannot start.
  const canLearn = midiEnabled && midiInputs.length > 0;
  const midiSummary = `${t("sample.pad", { pad: `${pad.bank}${pad.padIndex + 1}` })} · ${
    pad.midiNote !== undefined ? t("sample.midiNote", { note: pad.midiNote }) : t("sample.midiUnmapped")
  }${learning ? ` · ${t("sample.waitingNote")}` : ""}`;

  return (
    <>
      <m3e-card variant="outlined" className="panel">
        <PanelHeader title={t("sample.title")} subtitle={midiSummary}>
          {/* The drawer covers the pad surface, so comparing two pads' tunings
              meant close, tap the next pad, reopen, expand: three interactions
              per pad, and a click on a pad behind the scrim selected nothing.
              Stepping moves the panel along the same sixteen pads instead. */}
          <m3e-icon-button
            aria-label={t("sample.previousPad")}
            title={t("sample.previousPad")}
            onClick={() => setSelectedPadIndex((pad.padIndex + 15) % 16)}
          >
            <m3e-icon name="chevron_left"></m3e-icon>
          </m3e-icon-button>
          <m3e-icon-button
            aria-label={t("sample.nextPad")}
            title={t("sample.nextPad")}
            onClick={() => setSelectedPadIndex((pad.padIndex + 1) % 16)}
          >
            <m3e-icon name="chevron_right"></m3e-icon>
          </m3e-icon-button>
          <m3e-button variant="tonal" disabled={!canLearn} onClick={() => setLearningPad({ bank: pad.bank, padIndex: pad.padIndex })}>
            <m3e-icon slot="icon" name="graphic_eq"></m3e-icon>
            {learning ? t("sample.learning") : t("sample.learn")}
          </m3e-button>
          {learning ? (
            <m3e-button variant="text" onClick={() => setLearningPad(undefined)}>
              {t("sample.cancel")}
            </m3e-button>
          ) : null}
          <m3e-button
            variant="text"
            disabled={pad.midiNote === undefined}
            onClick={() => {
              // This clears one pad's note assignment, not a MIDI subsystem, and
              // it used to do so with no confirmation and no notice.
              void updatePad({ midiNote: undefined }).then(() => showNotice({ key: "snackbar.midiCleared" }));
            }}
          >
            {t("sample.clearMidi")}
          </m3e-button>
        </PanelHeader>
        <div slot="content" className="panel-stack">
          {/* With an empty library the pads are silent, and the import button is
              the only way out. Say so here, next to that button. */}
          {samples.length === 0 ? <p className="supporting-text">{t("pads.noSamples")}</p> : null}
          <p className="supporting-text">{t("sample.dropHint")}</p>
          {canLearn ? null : <p className="supporting-text">{t("sample.learnNeedsMidi")}</p>}
          {/* A pad's sound is eight values spread over this panel. Copying it
              by hand cost 40 gestures and required reading six numbers from a
              panel that covers the grid; the transfer is two presses here and
              Ctrl+C / Ctrl+V on the stage. */}
          <div className="button-row">
            <m3e-button variant="outlined" onClick={() => copyPadSound(pad)}>
              <m3e-icon slot="icon" name="content_copy"></m3e-icon>
              {t("sample.copySound")}
            </m3e-button>
            <m3e-button
              variant="outlined"
              disabled={!padClipboard}
              onClick={() => void pastePadSound(pad, samples, () => onRefresh(projectId))}
            >
              <m3e-icon slot="icon" name="content_paste"></m3e-icon>
              {t("sample.pasteSound")}
            </m3e-button>
          </div>
          {padClipboard ? <p className="supporting-text">{t("sample.clipboardSource", { pad: padClipboard.label })}</p> : null}
          <div className="button-row">
            <m3e-button id="sample-import" variant="outlined" onClick={() => fileInput.current?.click()}>
              <m3e-icon slot="icon" name="upload"></m3e-icon>
              {t("sample.importAudio")}
            </m3e-button>
            <m3e-button variant="text" disabled={!pad.sampleId} onClick={() => void clearSample()}>
              {t("sample.clearSample")}
            </m3e-button>
            {/* Several files at once: the picker accepted one and the drop
                route did not exist at all, so filling a kit was one dialog per
                pad. The first accepted file still goes to the selected pad. */}
            <input
              ref={fileInput}
              hidden
              type="file"
              multiple
              accept="audio/*"
              aria-label={t("sample.importAudio")}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                void handleFiles(files);
              }}
            />
          </div>
          {/* The microphone is the third way to get a sound into a pad, after the
              file picker and the drop. It sits with them, not in a separate
              screen, and the input device is chosen here rather than in a
              browser dialog nobody opens. */}
          <MicRecorder projectId={projectId} pad={pad} samples={samples} onRefresh={() => onRefresh()} />
          <SelectField
            label={t("sample.assigned")}
            selectRef={sampleSelect}
            value={pad.sampleId ?? ""}
            options={[{ value: "", label: t("sample.emptyOption") }, ...samples.map((sample) => ({ value: sample.id, label: formatSampleName(sample.name) }))]}
            onChange={(sampleId) => void assignSample(sampleId || undefined)}
          />
          {assignedSample ? (
            <div className="sample-meta">
              <strong>{assignedSampleName}</strong>
              <span className="supporting-text">
                {formatDurationMs(assignedSample.durationMs)} · {formatBytes(assignedSample.size)} · {assignedSample.mimeType || t("sample.unknownType")}
              </span>
              <m3e-button variant="text" className="danger-button" onClick={() => requestDeleteSample(assignedSample)}>
                <m3e-icon slot="icon" name="delete"></m3e-icon>
                {t("sample.delete")}
              </m3e-button>
            </div>
          ) : null}
          {/* The panel used to describe only the sample of the selected pad, so
              a file that no pad played was invisible: it stayed in storage, showed
              up twice under the same name in the selector, and could not be
              deleted because deletion lived inside the assigned-sample card. The
              inventory makes every stored file reachable. */}
          <details className="sample-library">
            <summary ref={librarySummary}>
              {t("sample.library", {
                count: library.count,
                size: formatBytes(library.bytes),
                unused: library.unusedCount
              })}
            </summary>
            <p className="supporting-text">{t("sample.libraryHint")}</p>
            {sampleUsages.length === 0 ? (
              <p className="supporting-text">{t("sample.libraryEmpty")}</p>
            ) : (
              <ul className="sample-library-list">
                {sampleUsages.map(({ sample, padLabels }) => (
                  <li key={sample.id} className="sample-library-row">
                    <span className="sample-library-name">{formatSampleName(sample.name)}</span>
                    <span className="supporting-text">
                      {formatDurationMs(sample.durationMs)} · {formatBytes(sample.size)} ·{" "}
                      {padLabels.length > 0
                        ? t("sample.libraryUsedBy", { pads: padLabels.join(" · ") })
                        : t("sample.libraryUnused")}
                    </span>
                    <m3e-icon-button
                      aria-label={t("sample.libraryDeleteAria", { name: formatSampleName(sample.name) })}
                      title={t("sample.libraryDeleteAria", { name: formatSampleName(sample.name) })}
                      onClick={() => requestDeleteSample(sample)}
                    >
                      <m3e-icon name="delete"></m3e-icon>
                    </m3e-icon-button>
                  </li>
                ))}
              </ul>
            )}
          </details>
          {/* The pad plays what is here, so the six parameters are a tuning
              surface, not an audition surface. Collapsed they leave the selector
              and the pad one tap apart instead of 900 px of sliders. */}
          <details className="pad-params">
            <summary>
              {modifiedCount > 0
                ? t("sample.paramsSummaryChanged", { count: modifiedCount })
                : t("sample.paramsSummary")}
            </summary>
          {/* The pad's sound can be put back to the factory values in one tap.
              Retyping seven numbers was the only way back, and nothing on screen
              said which of them had moved; the summary now counts them. */}
          <div className="param-reset-row">
            <m3e-button variant="text" disabled={modifiedCount === 0} onClick={() => void resetPadParameters()}>
              <m3e-icon slot="icon" name="refresh"></m3e-icon>
              {t("sample.resetPad")}
            </m3e-button>
            {modifiedCount === 0 ? <span className="supporting-text">{t("sample.resetPadDefault")}</span> : null}
          </div>
          <div className="field-grid">
            <NumberField
              label={t("sample.field.gain")}
              value={pad.gain}
              min={0}
              max={1.5}
              step={0.05}
              range={t("sample.range.gain")}
              modified={modified.has("gain")}
              onChange={(gain) => void updatePad({ gain })}
            />
            <NumberField
              label={t("sample.field.pan")}
              value={pad.pan}
              min={-1}
              max={1}
              step={0.05}
              range={t("sample.range.pan")}
              modified={modified.has("pan")}
              onChange={(pan) => void updatePad({ pan })}
            />
            <NumberField
              label={t("sample.field.pitch")}
              value={pad.pitch}
              min={-24}
              max={24}
              step={1}
              range={t("sample.range.pitch")}
              modified={modified.has("pitch")}
              onChange={(pitch) => void updatePad({ pitch })}
            />
            {/* The field's own maximum is the loaded sample, not 600000: typing
                a number the control accepts but the file cannot hold was the
                way to a trim that played nothing. */}
            <NumberField
              label={t("sample.field.start")}
              value={pad.startMs}
              min={0}
              max={trimMaxMs}
              step={10}
              range={t("sample.range.start", { duration: trimMaxMs })}
              error={trimError === "start"}
              errorText={t("sample.trimStartError")}
              modified={modified.has("startMs")}
              onChange={(startMs) => void updatePad({ startMs }, "start")}
            />
            <NumberField
              label={t("sample.field.end")}
              value={pad.endMs ?? 0}
              min={0}
              max={trimMaxMs}
              step={10}
              range={t("sample.range.end", { duration: trimMaxMs })}
              error={trimError === "end"}
              errorText={t("sample.trimEndError")}
              modified={modified.has("endMs")}
              onChange={(endMs) => void updatePad({ endMs: endMs > 0 ? endMs : undefined }, "end")}
            />
            <OptionalNumberField
              label={t("sample.field.note")}
              value={pad.midiNote}
              min={0}
              max={127}
              step={1}
              onChange={(midiNote) => void updatePad({ midiNote })}
            />
          </div>
          <TextField
            label={t("sample.field.choke")}
            modified={modified.has("chokeGroup")}
            value={chokeDraft}
            placeholder={t("sample.field.chokeNone")}
            onChange={setChokeDraft}
            onBlur={() => {
              if (chokeDraft.trim() !== (pad.chokeGroup ?? "")) void updatePad({ chokeGroup: chokeDraft.trim() || undefined });
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              // Escape drops the typed group instead of closing the drawer over
              // a blur-commit, which is how a typo became a saved choke group.
              if (event.key === "Escape" && chokeDraft !== (pad.chokeGroup ?? "")) {
                event.preventDefault();
                event.stopPropagation();
                setChokeDraft(pad.chokeGroup ?? "");
              }
            }}
          />
          <SwitchField label={t("sample.field.oneShot")} checked={pad.oneShot} onChange={(oneShot) => void updatePad({ oneShot })} />
          <p className="supporting-text">{t("sample.gestureHints")}</p>
          </details>
        </div>
      </m3e-card>
      {pendingDeleteSample ? (
        <ConfirmDialog
          open
          title={t("sample.deleteTitle")}
          message={t("sample.deleteMessage", {
            name: formatSampleName(pendingDeleteSample.name),
            pads:
              pads
                .filter((item) => item.sampleId === pendingDeleteSample.id)
                .map((item) => `${item.bank}${item.padIndex + 1}`)
                .join(" · ") || t("sample.deletePadsFallback"),
            // Deleting the sample deletes these rows too, so the count belongs
            // in the question rather than in a surprise afterwards.
            hits: pads
              .filter((item) => item.sampleId === pendingDeleteSample.id)
              .reduce(
                (total, item) =>
                  total + sequencer.getSnapshot().events.filter((event) => event.padId === item.id).length,
                0
              )
          })}
          confirmLabel={t("sample.deleteConfirm")}
          onCancel={() => setPendingDeleteSampleId(undefined)}
          onConfirm={() => {
            const target = pendingDeleteSample;
            setPendingDeleteSampleId(undefined);
            void removeSample(target);
          }}
        />
      ) : null}
    </>
  );
}

// Typing "0.8" fires three change events. Each commit rewrote the pad row,
// re-read the project and re-rendered every panel, so a single field edit cost
// ten IndexedDB transactions. Holding the commit for half a second collapses a
// burst of keystrokes - including the ~300 ms rhythm of phone typing - into one
// write, and leaving the field commits at once.
const COMMIT_DELAY_MS = 500;

function NumberField({
  label,
  value,
  min,
  max,
  step,
  onChange,
  error,
  errorText,
  modified,
  range
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  error?: boolean;
  errorText?: string;
  modified?: boolean;
  /** What the field accepts, said next to it rather than 450 px below. */
  range?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  // A clamped entry is not a silent one: the field says what it applied.
  const [clampNote, setClampNote] = useState<string | undefined>(undefined);
  const t = useT();
  const pending = useRef<number | undefined>(undefined);
  const queued = useRef<number | undefined>(undefined);
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  useEffect(() => {
    if (error) setDraft(String(value));
  }, [error, value]);

  // A queued edit must survive the field going away with the panel.
  useEffect(
    () => () => {
      window.clearTimeout(pending.current);
      if (queued.current !== undefined) latest.current(queued.current);
    },
    []
  );

  function commit(next: string) {
    const parsed = parseRequiredNumberInput(next);
    window.clearTimeout(pending.current);
    if (parsed === undefined) return;
    // Type 5 into a 0-1.5 gain field and the app used to store 1.5 without a
    // word; type 0.123 and it stored a value its own step could not produce.
    // The field now applies the nearest legal value and says which.
    const applied = snapToStep(Math.min(max, Math.max(min, parsed)), min, max, step);
    if (applied !== parsed) {
      setClampNote(t("sample.clamped", { applied: String(applied) }));
    } else {
      setClampNote(undefined);
    }
    if (applied === value) return;
    queued.current = applied;
    pending.current = window.setTimeout(() => {
      queued.current = undefined;
      latest.current(applied);
    }, COMMIT_DELAY_MS);
  }

  return (
    <TextField
      label={label}
      modified={modified}
      type="number"
      value={draft}
      min={min}
      max={max}
      step={step}
      supportingText={clampNote ?? range}
      error={error}
      errorText={errorText}
      onChange={(next) => {
        setDraft(next);
        commit(next);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && draft !== String(value)) revert(event);
      }}
      onBlur={() => {
        window.clearTimeout(pending.current);
        queued.current = undefined;
        const parsed = parseRequiredNumberInput(draft);
        if (parsed !== undefined && parsed !== value) onChange(parsed);
        setDraft(String(value));
      }}
    />
  );

  /** Escape cancels the edit instead of closing the drawer over it: the field
      commits on blur, so closing the panel used to save whatever was typed. */
  function revert(event: KeyboardEvent<HTMLInputElement>) {
    event.preventDefault();
    event.stopPropagation();
    window.clearTimeout(pending.current);
    queued.current = undefined;
    setClampNote(undefined);
    setDraft(String(value));
  }
}

/** The nearest value the field can actually hold. */
function snapToStep(value: number, min: number, max: number, step: number): number {
  if (!Number.isFinite(step) || step <= 0) return value;
  const snapped = min + Math.round((value - min) / step) * step;
  // 0.05 steps land on 0.30000000000000004; the field must show what it stores.
  const decimals = Math.max(0, String(step).split(".")[1]?.length ?? 0);
  return Number(Math.min(max, Math.max(min, snapped)).toFixed(decimals));
}

function OptionalNumberField({
  label,
  value,
  min,
  max,
  step,
  onChange,
  modified
}: {
  label: string;
  value?: number;
  min: number;
  max: number;
  step: number;
  onChange: (value?: number) => void;
  modified?: boolean;
}) {
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  const pending = useRef<number | undefined>(undefined);
  const queued = useRef<number | undefined>(undefined);
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => {
    setDraft(value === undefined ? "" : String(value));
  }, [value]);

  useEffect(
    () => () => {
      window.clearTimeout(pending.current);
      if (queued.current !== undefined) latest.current(queued.current);
    },
    []
  );

  function commit(next: string) {
    const parsed = parseOptionalNumberInput(next);
    window.clearTimeout(pending.current);
    if (parsed === value) return;
    queued.current = parsed;
    pending.current = window.setTimeout(() => {
      queued.current = undefined;
      latest.current(parsed);
    }, COMMIT_DELAY_MS);
  }

  return (
    <TextField
      label={label}
      modified={modified}
      type="number"
      value={draft}
      min={min}
      max={max}
      step={step}
      onChange={(next) => {
        setDraft(next);
        commit(next);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && draft !== (value === undefined ? "" : String(value))) {
          event.preventDefault();
          event.stopPropagation();
          window.clearTimeout(pending.current);
          queued.current = undefined;
          setDraft(value === undefined ? "" : String(value));
        }
      }}
      onBlur={() => {
        window.clearTimeout(pending.current);
        queued.current = undefined;
        const parsed = parseOptionalNumberInput(draft);
        if (parsed !== value) onChange(parsed);
        setDraft(value === undefined ? "" : String(value));
      }}
    />
  );
}
