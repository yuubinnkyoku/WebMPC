import { useEffect, useRef } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { audioEngine } from "../services/audio";
import { getSyncState } from "../services/sync";
import { useAppStore } from "../store/useAppStore";
import type { Pad, Project, Sample } from "../types/models";
import { formatSampleLoadFailureMessage } from "../utils/sampleLoadMessage";
import { AudioSetupButton } from "./AudioSetupButton";
import { PadGrid } from "./PadGrid";
import { SamplePanel } from "./SamplePanel";
import { SequencerPanel } from "./SequencerPanel";

type Props = {
  project?: Project;
  pads: Pad[];
  samples: Sample[];
  onRefresh: (projectId?: string) => Promise<void>;
  /** Creates a project with the rail's current name; the rail owns the write. */
  onCreateProject?: () => void;
  /** Opens the drawer that holds the project list, MIDI, sync, and settings. */
  onOpenSettings?: () => void;
  /** One writer for the tempo, shared with the app bar field. */
  onBpmChange?: (bpm: number) => void;
};

export function ProjectEditor({ project, pads, samples, onRefresh, onCreateProject, onOpenSettings, onBpmChange }: Props) {
  const t = useT();
  const setSync = useAppStore((state) => state.setSync);
  const setError = useAppStore((state) => state.setError);
  const audioReady = useAppStore((state) => state.audio.ready);
  const samplesRef = useRef(samples);
  const raisedAudioError = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  samplesRef.current = samples;
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    setSync(getSyncState());
  }, [setSync]);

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

  if (!project) {
    return (
      <main className="editor" id="main" tabIndex={-1}>
        <m3e-card variant="outlined" className="panel">
          <div slot="content" className="panel-stack">
            <h1 className="page-title">{t("project.none")}</h1>
            {/* The orientation line used to sit in the app bar, where it wrapped
                onto a second line and cost every session a row of height. It
                belongs where a first-time visitor reads it once. */}
            <p className="supporting-text">{t("app.subtitle")}</p>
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
        {onOpenSettings ? (
          <m3e-button variant="outlined" onClick={onOpenSettings}>
            <m3e-icon slot="icon" name="tune"></m3e-icon>
            {t("app.settingsTitle")}
          </m3e-button>
        ) : null}
      </main>
    );
  }

  return (
    <main className="editor" id="main" tabIndex={-1}>
      {/* The stage: what is played, what it plays, and the pattern. Everything
          that configures rather than performs lives in the drawer, so the pad
          surface and the step grid both fit on one screen. */}
      {/* Document order is pads, then pattern, then the sample that the pads
          play. At 900 px and up the pads and the sample card share the first
          row and the pattern takes the second; below that the three stack in
          this order, so a phone reaches the step grid right after the pads. */}
      <section className="stage" aria-label={t("project.stageLabel")}>
        <div className="stage-pads">
          <PadGrid pads={pads} samples={samples} />
        </div>
        <SequencerPanel
          project={project}
          pads={pads}
          samples={samples}
          showTransport={false}
          onBpmChange={onBpmChange}
        />
        <SamplePanel projectId={project.id} pads={pads} samples={samples} onRefresh={onRefresh} />
      </section>
    </main>
  );
}
