import { useEffect, useRef } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { SegmentedControl } from "../m3e/controls";
import { audioEngine } from "../services/audio";
import { useAppStore } from "../store/useAppStore";
import type { Pad, Project, Sample } from "../types/models";
import { formatSampleLoadFailureMessage } from "../utils/sampleLoadMessage";
import { useMediaQuery } from "../utils/useMediaQuery";
import { PadGrid } from "./PadGrid";
import { ProjectImportButton } from "./ProjectImportButton";
import { useFocusContinuity } from "./useFocusContinuity";
import { SequencerPanel } from "./SequencerPanel";
import { useFileDrop } from "./useFileDrop";
import { useMidiInput } from "./useMidiInput";
import { useAudioControl } from "./useAudioControl";

type Props = {
  project?: Project;
  pads: Pad[];
  samples: Sample[];
  onRefresh: (projectId?: string) => Promise<void>;
  /** Creates a project with the rail's current name; the rail owns the write. */
  onCreateProject?: () => void;
  /** How many projects this browser already holds, so an empty stage can say so. */
  projectCount?: number;
  /** Opens the drawer that holds the project list, MIDI, sync, and settings. */
  onOpenSettings?: () => void;
  /** One writer for the tempo, shared with the app bar field. */
  onBpmChange?: (bpm: number, projectId: string) => void;
};

export function ProjectEditor({ project, pads, samples, onRefresh, onCreateProject, onOpenSettings, onBpmChange, projectCount = 0 }: Props) {
  const t = useT();
  const setError = useAppStore((state) => state.setError);
  const audioReady = useAppStore((state) => state.audio.ready);
  const audioMessage = useAppStore((state) => state.audio.message);
  // The same breakpoint the app bar uses for its icon-only audio button.
  const compact = useMediaQuery("(max-width: 720px)");
  const { start } = useAudioControl();
  const stagePane = useAppStore((state) => state.stagePane);
  const setStagePane = useAppStore((state) => state.setStagePane);
  // A resize can hide the panel that holds focus; see the hook for the pivots.
  useFocusContinuity(setStagePane);
  // The controller plays the pads whether or not the settings drawer has ever
  // been opened; configuring it stays in the drawer.
  useMidiInput({ projectId: project?.id ?? "", pads, onRefresh });
  // Files arrive by drop as well as by picker; the window has to answer even
  // before a project exists, or the browser opens the file and leaves the app.
  const { dragging } = useFileDrop({ project, pads, samples, onRefresh });
  const samplesRef = useRef(samples);
  const raisedAudioError = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  samplesRef.current = samples;
  onRefreshRef.current = onRefresh;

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
            {/* Projects can exist without one being open: a cleared profile, or
                the project this tab had is gone. Saying "create one" to someone
                who already has six was a lie the list behind the gear corrected. */}
            <p className="supporting-text">
              {projectCount > 0 ? t("project.noneHintExisting", { count: projectCount }) : t("project.noneHint")}
            </p>
            <p className="supporting-text">{t("project.dropHint")}</p>
            <div className="button-row">
              <m3e-button variant="filled" disabled={!onCreateProject} onClick={onCreateProject}>
                <m3e-icon slot="icon" name="add"></m3e-icon>
                {t("project.createFirst")}
              </m3e-button>
              <ProjectImportButton labelKey="project.importFirst" ariaLabelKey="project.importFirst" onImported={onRefresh} />
              {onOpenSettings ? (
                <m3e-button variant={projectCount > 0 ? "tonal" : "text"} onClick={onOpenSettings}>
                  <m3e-icon slot="icon" name="tune"></m3e-icon>
                  {projectCount > 0 ? t("project.openList") : t("app.settingsTitle")}
                </m3e-button>
              ) : null}
            </div>
            {/* The engine state, not a second copy of its buttons. This screen
                held its own Start audio next to the app bar's identical button:
                two filled primaries with the same label, one of which vanished
                the moment a project existed. The gesture lives in the bar on
                every screen, and the state stays here, where a first-time
                visitor looks for it. Below 720 px the bar can only afford the
                icon, so the label comes back here — one labelled control either
                way, never two. */}
            <div className="audio-status-line">
              <m3e-icon name={audioReady ? "volume_up" : "volume_off"}></m3e-icon>
              <span role="status" aria-live="polite">
                {t(audioMessage.key, audioMessage.params)}
              </span>
              {compact && !audioReady ? (
                <m3e-button variant="text" onClick={() => void start()}>
                  <m3e-icon slot="icon" name="volume_up"></m3e-icon>
                  {t("audio.start")}
                </m3e-button>
              ) : null}
            </div>
          </div>
        </m3e-card>
      {dragging ? (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-card">
            <m3e-icon name="upload"></m3e-icon>
            <strong>{t("drop.title")}</strong>
            <span>{t("drop.hint")}</span>
          </div>
        </div>
      ) : null}
      </main>
    );
  }

  return (
    <main className="editor" id="main" tabIndex={-1}>
      {/* A 390 px window holds a 356 px pad surface and nothing else: the step
          grid started 691 px down the page and no step row was on the first
          screen. Below 900 px the instrument and the pattern take turns, one tap
          apart, instead of stacking into a 1 868 px document. The switch is
          hidden once both fit side by side, so it never adds a control to the
          desktop stage that already shows everything. */}
      <div className="stage-pane-switch">
        {/* The control had no visible label, so it read as one string against
            the card title below it: "パッド パターン パッド". */}
        <span className="stage-pane-switch-caption">{t("project.paneSwitch")}</span>
        <SegmentedControl
          label={t("project.paneSwitch")}
          value={stagePane}
          options={[
            { value: "pads", label: t("project.panePads") },
            { value: "pattern", label: t("project.panePattern") }
          ]}
          onChange={(value) => setStagePane(value === "pattern" ? "pattern" : "pads")}
        />
      </div>
      {/* The stage: what is played, what it plays, and the pattern. Everything
          that configures rather than performs lives in the drawer, so the pad
          surface and the step grid both fit on one screen. Document order is
          pads, then pattern, then the sample the pads play, so a phone reaches
          the grid right after the pads in either pane. */}
      <section className="stage" aria-label={t("project.stageLabel")} data-pane={stagePane}>
        <div className="stage-pads">
          <PadGrid pads={pads} samples={samples} onRefresh={() => onRefresh(project.id)} />
        </div>
        <SequencerPanel
          project={project}
          pads={pads}
          samples={samples}
          showTransport={false}
          onBpmChange={onBpmChange}
        />
      </section>
      {dragging ? (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-card">
            <m3e-icon name="upload"></m3e-icon>
            <strong>{t("drop.title")}</strong>
            <span>{t("drop.hint")}</span>
          </div>
        </div>
      ) : null}
    </main>
  );
}
