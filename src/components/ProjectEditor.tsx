import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { TextField } from "../m3e/controls";
import { audioEngine } from "../services/audio";
import { updateProjectDetails } from "../services/storage";
import { getSyncState } from "../services/sync";
import { useAppStore } from "../store/useAppStore";
import type { Pad, Project, Sample } from "../types/models";
import { parseRequiredNumberInput } from "../utils/numberInput";
import { normalizeProjectName } from "../utils/projectName";
import { formatSampleLoadFailureMessage } from "../utils/sampleLoadMessage";
import { AudioSetupButton } from "./AudioSetupButton";
import { MidiPanel } from "./MidiPanel";
import { PadGrid } from "./PadGrid";
import { SamplePanel } from "./SamplePanel";
import { SequencerPanel } from "./SequencerPanel";
import { SettingsPanel } from "./SettingsPanel";
import { SyncPanel } from "./SyncPanel";

type Props = {
  project?: Project;
  pads: Pad[];
  samples: Sample[];
  onRefresh: (projectId?: string) => Promise<void>;
  /** Creates a project with the rail's current name; the rail owns the write. */
  onCreateProject?: () => void;
};

export function ProjectEditor({ project, pads, samples, onRefresh, onCreateProject }: Props) {
  const t = useT();
  const setSync = useAppStore((state) => state.setSync);
  const setError = useAppStore((state) => state.setError);
  const audioReady = useAppStore((state) => state.audio.ready);
  const [draftName, setDraftName] = useState("");
  const [draftBpm, setDraftBpm] = useState("120");
  const [bpmError, setBpmError] = useState(false);
  const samplesRef = useRef(samples);
  const raisedAudioError = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  samplesRef.current = samples;
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    setSync(getSyncState());
  }, [setSync]);

  useEffect(() => {
    setDraftName(project?.name ?? "");
    setDraftBpm(String(project?.bpm ?? 120));
    setBpmError(false);
  }, [project?.id, project?.name, project?.bpm]);

  useEffect(() => {
    const projectId = project?.id;
    if (!projectId) {
      audioEngine.deactivateProject();
      return;
    }
    let cancelled = false;
    void audioEngine.activateProject(projectId, audioReady ? samplesRef.current : []).then(async (result) => {
      if (cancelled || !audioReady) return;
      const failure = formatSampleLoadFailureMessage("load", result.failed);
      // Only retract a load failure this effect raised; a quota error or a MIDI
      // message from elsewhere is not ours to clear.
      if (failure) {
        raisedAudioError.current = true;
        setError({ text: failure });
      } else if (raisedAudioError.current) {
        raisedAudioError.current = false;
        setError(undefined);
      }
      await onRefreshRef.current();
    }).catch((error: unknown) => {
      if (!cancelled) setError(toAppError(error, "error.project.loadAudio"));
    });
    return () => {
      cancelled = true;
    };
    // `t` is deliberately absent: a language change re-ran this effect and
    // cleared an unrelated error.
  }, [audioReady, project?.id, setError]);

  // A sample deleted in another tab arrives here as a shorter `samples` list;
  // the engine has to drop the decoded buffer too, or the pad keeps sounding.
  useEffect(() => {
    if (!project) return;
    audioEngine.retainSamples(
      project.id,
      samples.map((sample) => sample.id)
    );
  }, [project, samples]);

  useEffect(() => () => audioEngine.deactivateProject(), []);

  async function saveProjectMetadata(updates: Partial<Pick<Project, "name" | "bpm">>) {
    if (!project) return;
    const name = updates.name === undefined ? project.name : normalizeProjectName(updates.name);
    const bpm = updates.bpm === undefined ? project.bpm : Math.max(20, Math.min(300, updates.bpm));
    if (updates.name !== undefined) setDraftName(name);
    if (name === project.name && bpm === project.bpm) return;
    // Send only what the user edited: a whole-row write from this tab's snapshot
    // reverted the other field when another tab had changed it.
    const patch: Partial<Pick<Project, "name" | "bpm">> = {};
    if (updates.name !== undefined) patch.name = name;
    if (updates.bpm !== undefined) patch.bpm = bpm;
    try {
      await updateProjectDetails(project.id, patch);
      await onRefresh();
    } catch (error) {
      setError(toAppError(error, "error.project.update"));
    }
  }

  function saveOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.currentTarget.blur();
    }
  }

  function saveBpmDraft() {
    if (!project) return;
    const bpm = parseRequiredNumberInput(draftBpm);
    if (bpm === undefined || bpm < 20 || bpm > 300) {
      // An empty or non-numeric draft cannot be saved. Restore the stored value
      // so the field never looks erased, and say why nothing changed.
      setBpmError(true);
      setDraftBpm(String(project.bpm));
      return;
    }
    setBpmError(false);
    void saveProjectMetadata({ bpm });
  }

  if (!project) {
    return (
      <main className="editor" id="main" tabIndex={-1}>
        <m3e-card variant="outlined" className="panel">
          <div slot="content" className="panel-stack">
            <h1 className="page-title">{t("project.none")}</h1>
            <p className="supporting-text">{t("project.noneHint")}</p>
            <div className="button-row">
              <m3e-button variant="filled" disabled={!onCreateProject} onClick={onCreateProject}>
                <m3e-icon slot="icon" name="add"></m3e-icon>
                {t("project.createFirst")}
              </m3e-button>
              <m3e-button variant="outlined" onClick={() => document.getElementById("project-import")?.click()}>
                <m3e-icon slot="icon" name="upload"></m3e-icon>
                {t("project.importFirst")}
              </m3e-button>
            </div>
          </div>
        </m3e-card>
        {/* Starting audio does not need a project, and the documented first step
            is the audio gesture. Without this card the first screen offered no
            way to find out whether the browser can make sound. */}
        <AudioSetupButton primary={false} />
        <SettingsPanel onRefresh={onRefresh} />
      </main>
    );
  }

  return (
    <main className="editor" id="main" tabIndex={-1}>
      <m3e-card variant="outlined" className="panel project-header">
        <div slot="content" className="project-header-content">
          <div className="project-summary">
            <h1 className="page-title">{project.name}</h1>
            <p className="supporting-text">
              {t("project.summary", { bpm: project.bpm, version: project.version })}
            </p>
            {/* Local-first is the product's promise; nothing on screen said the
                work survives closing the tab. */}
            <p className="supporting-text">{t("project.savedLocally")}</p>
          </div>
          <div className="project-fields">
            <TextField label={t("project.name")} maxLength={120} value={draftName} onChange={setDraftName} onBlur={() => void saveProjectMetadata({ name: draftName })} onKeyDown={saveOnEnter} />
            <TextField
              label={t("project.bpm")}
              type="number"
              min={20}
              max={300}
              value={draftBpm}
              error={bpmError}
              supportingText={t("project.bpmRange")}
              errorText={t("project.bpmError")}
              onChange={(value) => {
                setDraftBpm(value);
              }}
              onBlur={saveBpmDraft}
              onKeyDown={saveOnEnter}
            />
          </div>
        </div>
      </m3e-card>
      <AudioSetupButton primary={!audioReady} />
      <div className="workspace">
        <div className="stage">
          <PadGrid
            pads={pads}
            samples={samples}
            onRequestSampleImport={() => {
              // Open the same file chooser the sample card uses; scrolling to a
              // button that then has to be pressed again made the label a lie.
              const importButton = document.getElementById("sample-import") as HTMLElement | null;
              importButton?.click();
            }}
          />
        </div>
        <SequencerPanel project={project} pads={pads} samples={samples} />
        <div className="side">
          <SamplePanel projectId={project.id} pads={pads} samples={samples} onRefresh={onRefresh} />
          <MidiPanel projectId={project.id} pads={pads} onRefresh={onRefresh} />
          <SyncPanel projectId={project.id} onRefresh={onRefresh} />
          <SettingsPanel projectId={project.id} onRefresh={onRefresh} />
        </div>
      </div>
    </main>
  );
}
