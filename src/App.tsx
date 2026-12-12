import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppBarTransport } from "./components/AppBarTransport";
import { AppSnackbar } from "./components/AppSnackbar";
import { AudioSetupButton } from "./components/AudioSetupButton";
import { ProjectEditor } from "./components/ProjectEditor";
import { SamplePanel } from "./components/SamplePanel";
import { ProjectList } from "./components/ProjectList";
import { MidiPanel } from "./components/MidiPanel";
import { SettingsDrawer } from "./components/SettingsDrawer";
import { SettingsPanel } from "./components/SettingsPanel";
import { SyncPanel } from "./components/SyncPanel";
import { toAppError } from "./i18n/translate";
import { useT } from "./i18n/useT";
import { subscribeDataChanged } from "./services/crossTab";
import { ensureDefaultMapping, getPads, getProject, getSamples, listProjects, onDatabaseBlocked, onDatabaseReady, updateProjectDetails } from "./services/storage";
import { useAppStore } from "./store/useAppStore";
import type { Pad, Project, Sample } from "./types/models";
import { removeBootShell } from "./utils/bootShell";
import { ProjectRefreshCoordinator } from "./utils/projectSelection";
import { installVisualViewportHandling } from "./utils/visualViewport";

export default function App() {
  const t = useT();
  const currentProjectId = useAppStore((state) => state.currentProjectId);
  const setCurrentProjectId = useAppStore((state) => state.setCurrentProjectId);
  const error = useAppStore((state) => state.error);
  const errorId = useAppStore((state) => state.errorId);
  const setError = useAppStore((state) => state.setError);
  const notice = useAppStore((state) => state.notice);
  const showNotice = useAppStore((state) => state.showNotice);
  const [projects, setProjects] = useState<Project[]>([]);
  const [pads, setPads] = useState<Pad[]>([]);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [loading, setLoading] = useState(true);
  // The empty state asks the rail to create a project with the name already in
  // its field, so both creation paths share one write and one dedupe guard.
  const [createRequest, setCreateRequest] = useState(0);
  // The drawer holds the projects, audio, MIDI, sync, and preferences that used
  // to stack below the pad surface and push it 3 500 px down the page.
  const [settingsOpen, setSettingsOpen] = useState(false);
  const refreshCoordinator = useRef(new ProjectRefreshCoordinator());

  const currentProject = useMemo(() => projects.find((project) => project.id === currentProjectId), [currentProjectId, projects]);

  // One live region mounted for the life of the app: remounting it per message
  // (a changing key) hides it from assistive tech, so the region stays and only
  // its text changes. The text is emptied first, then set, so the same message
  // twice in a row is still announced twice.
  const noticeText = notice ? t(notice.key, notice.params) : "";
  const [announcement, setAnnouncement] = useState("");
  const [errorAnnouncement, setErrorAnnouncement] = useState("");
  useEffect(() => {
    if (!noticeText) {
      setAnnouncement("");
      return;
    }
    setAnnouncement("");
    const timer = window.setTimeout(() => setAnnouncement(noticeText), 50);
    return () => window.clearTimeout(timer);
  }, [notice?.id, noticeText]);

  // The visible banner no longer remounts (a keyed banner left stale copies in
  // the DOM); the same node clears and re-sets its text so a repeated error is
  // still announced assertively.
  useEffect(() => {
    if (!error) {
      setErrorAnnouncement("");
      return;
    }
    const text = "key" in error ? t(error.key, error.params) : error.text;
    setErrorAnnouncement("");
    const timer = window.setTimeout(() => setErrorAnnouncement(text), 50);
    return () => window.clearTimeout(timer);
  }, [error, errorId, t]);

  // Keep the field being typed in above the on-screen keyboard, and publish the
  // keyboard height so the snackbar can move above it instead of covering it.
  useEffect(() => installVisualViewportHandling(), []);

  const refresh = useCallback(async (preferredProjectId?: string) => {
    const request = refreshCoordinator.current.begin(preferredProjectId);
    const nextProjects = await listProjects();
    const storeProjectId = useAppStore.getState().currentProjectId;
    const selectedId = refreshCoordinator.current.choose(nextProjects.map((project) => project.id), storeProjectId);
    if (selectedId) {
      const [project, nextPads, nextSamples] = await Promise.all([getProject(selectedId), getPads(selectedId), getSamples(selectedId)]);
      if (!refreshCoordinator.current.isCurrent(request)) return;
      if (!project) {
        refreshCoordinator.current.commit();
        setProjects(nextProjects.filter((candidate) => candidate.id !== selectedId));
        setCurrentProjectId(undefined);
        setPads([]);
        setSamples([]);
        setLoading(false);
        return;
      }
      refreshCoordinator.current.commit(selectedId);
      setProjects(nextProjects);
      if (selectedId !== storeProjectId) setCurrentProjectId(selectedId);
      setPads(nextPads);
      setSamples(nextSamples);
    } else {
      if (!refreshCoordinator.current.isCurrent(request)) return;
      refreshCoordinator.current.commit();
      setProjects(nextProjects);
      if (storeProjectId !== undefined) setCurrentProjectId(undefined);
      setPads([]);
      setSamples([]);
    }
    setLoading(false);
  }, [setCurrentProjectId]);

  // One tempo writer: the app bar field and the pattern card field both call
  // this, so they cannot disagree about what is stored.
  const saveBpm = useCallback(
    async (bpm: number) => {
      const project = useAppStore.getState().currentProjectId;
      if (!project) return;
      const next = Math.max(20, Math.min(300, bpm));
      try {
        await updateProjectDetails(project, { bpm: next });
        await refresh();
      } catch (error) {
        setError(toAppError(error, "error.project.update"));
      }
    },
    [refresh, setError]
  );

  // The error callout is pinned under the app bar, so a failure is visible
  // without moving the user away from the control that triggered it.

  // With several projects open in several tabs the stock title made every tab
  // look alike, so the open project's name leads.
  useEffect(() => {
    document.title = currentProject ? t("app.titleProject", { name: currentProject.name }) : t("app.title");
  }, [currentProject, t]);

  // The first commit is on screen: the static shell in index.html has done its
  // job and must not cover the app a moment longer.
  useEffect(() => {
    removeBootShell();
  }, []);

  // A schema upgrade blocked by an older tab never settles, so the app showed
  // an empty library and a spinner over intact data. Say what is happening and
  // clear it when the open finally completes.
  useEffect(() => {
    const stopBlocked = onDatabaseBlocked(() => {
      setError({ key: "error.storage.blocked" });
    });
    const stopReady = onDatabaseReady(() => {
      const current = useAppStore.getState().error;
      if (current && "key" in current && current.key === "error.storage.blocked") setError(undefined);
      // The open that was queued behind the upgrade has to be re-read; the
      // first attempt can reject while the connection is being replaced.
      void refresh();
    });
    return () => {
      stopBlocked();
      stopReady();
    };
  }, [refresh, setError]);

  // Another tab opened on the same database changed it. Re-read so this tab
  // stops showing (and triggering) a project or sample that no longer exists.
  // Bursts of writes collapse into one refresh.
  useEffect(() => {
    let timer: number | undefined;
    const unsubscribe = subscribeDataChanged(() => {
      if (timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        const before = useAppStore.getState().currentProjectId;
        void refresh().then(() => {
          // The tab used to slide into the empty state with no explanation.
          const after = useAppStore.getState().currentProjectId;
          if (before && before !== after) showNotice({ key: "snackbar.dataChangedElsewhere" });
        });
      }, 120);
    });
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      unsubscribe();
    };
  }, [refresh, showNotice]);

  useEffect(() => {
    void ensureDefaultMapping().then(() => refresh()).catch((error: unknown) => {
      setError(toAppError(error, "error.app.init"));
      setLoading(false);
    });
  }, [refresh, setError, t]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        {t("app.skipToContent")}
      </a>
      <span className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
      {errorAnnouncement ? (
        <span className="visually-hidden" role="alert" aria-live="assertive" aria-atomic="true">
          {errorAnnouncement}
        </span>
      ) : null}
      <m3e-app-bar className="app-bar" role="banner">
        <span slot="title">{currentProject ? currentProject.name : "WebMPC"}</span>
        {loading ? <m3e-loading-indicator aria-label={t("app.loadingProjects")} /> : null}
        <AppBarTransport
          project={currentProject}
          onBpmChange={saveBpm}
          settingsOpen={settingsOpen}
          onOpenSettings={() => setSettingsOpen((open) => !open)}
        />
      </m3e-app-bar>
      {error ? (
        <div className="error-region">
          <m3e-callout variant="error" className="error-callout">
            <m3e-icon slot="icon" name="error"></m3e-icon>
            <span slot="label">{t("app.errorTitle")}</span>
            <span className="error-message">
              {"key" in error ? t(error.key, error.params) : error.text}
            </span>
          </m3e-callout>
          <m3e-icon-button aria-label={t("app.dismissError")} onClick={() => setError(undefined)}>
            <m3e-icon name="close"></m3e-icon>
          </m3e-icon-button>
        </div>
      ) : null}
      <div className="app-body">
        <ProjectEditor
          project={currentProject}
          pads={pads}
          samples={samples}
          onRefresh={refresh}
          onCreateProject={() => setCreateRequest((count) => count + 1)}
          onOpenSettings={() => setSettingsOpen(true)}
          onBpmChange={saveBpm}
        />
      </div>
      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} title={t("app.settingsTitle")}>
        <aside aria-label={t("app.projectsLabel")}>
          <ProjectList
            projects={projects}
            loading={loading}
            onRefresh={refresh}
            createRequest={createRequest}
            onProjectOpened={() => setSettingsOpen(false)}
          />
        </aside>
        {currentProject ? (
          <>
            {/* The audio card is the only home of Restart and of the engine
                state text; the app bar carries the start gesture and Stop all. */}
            <AudioSetupButton primary={false} />
            {/* The sample editor is configuration: what a pad plays, how loud,
                how far left, where the sample starts. It was the last panel on
                the stage that configures rather than performs, and the 444 px it
                added under the pads was the only reason the page still scrolled
                once the pattern fit beside them. */}
            <SamplePanel projectId={currentProject.id} pads={pads} samples={samples} onRefresh={refresh} />
            <MidiPanel projectId={currentProject.id} pads={pads} onRefresh={refresh} />
            <SyncPanel projectId={currentProject.id} onRefresh={refresh} />
            <SettingsPanel projectId={currentProject.id} onRefresh={refresh} />
          </>
        ) : (
          <SettingsPanel onRefresh={refresh} />
        )}
      </SettingsDrawer>
      {notice ? <AppSnackbar key={notice.id} onRefresh={refresh} /> : null}
    </div>
  );
}
