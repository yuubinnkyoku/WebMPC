import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppSnackbar } from "./components/AppSnackbar";
import { ProjectEditor } from "./components/ProjectEditor";
import { ProjectList } from "./components/ProjectList";
import { toAppError } from "./i18n/translate";
import { useT } from "./i18n/useT";
import { ensureDefaultMapping, getPads, getProject, getSamples, listProjects } from "./services/storage";
import { useAppStore } from "./store/useAppStore";
import type { Pad, Project, Sample } from "./types/models";
import { ProjectRefreshCoordinator } from "./utils/projectSelection";

export default function App() {
  const t = useT();
  const currentProjectId = useAppStore((state) => state.currentProjectId);
  const setCurrentProjectId = useAppStore((state) => state.setCurrentProjectId);
  const error = useAppStore((state) => state.error);
  const errorId = useAppStore((state) => state.errorId);
  const setError = useAppStore((state) => state.setError);
  const notice = useAppStore((state) => state.notice);
  const [projects, setProjects] = useState<Project[]>([]);
  const [pads, setPads] = useState<Pad[]>([]);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [loading, setLoading] = useState(true);
  const refreshCoordinator = useRef(new ProjectRefreshCoordinator());

  const currentProject = useMemo(() => projects.find((project) => project.id === currentProjectId), [currentProjectId, projects]);

  // One live region mounted for the life of the app: remounting it per message
  // (a changing key) hides it from assistive tech, so the region stays and only
  // its text changes. The text is emptied first, then set, so the same message
  // twice in a row is still announced twice.
  const noticeText = notice ? t(notice.key, notice.params) : "";
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    if (!noticeText) {
      setAnnouncement("");
      return;
    }
    setAnnouncement("");
    const timer = window.setTimeout(() => setAnnouncement(noticeText), 50);
    return () => window.clearTimeout(timer);
  }, [notice?.id, noticeText]);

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

  // The error callout is pinned under the app bar, so a failure is visible
  // without moving the user away from the control that triggered it.

  // With several projects open in several tabs the stock title made every tab
  // look alike, so the open project's name leads.
  useEffect(() => {
    document.title = currentProject ? t("app.titleProject", { name: currentProject.name }) : t("app.title");
  }, [currentProject, t]);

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
      <m3e-app-bar className="app-bar" role="banner">
        <span slot="title">WebMPC</span>
        <span slot="subtitle">{t("app.subtitle")}</span>
        {loading ? <m3e-loading-indicator slot="trailing" aria-label={t("app.loadingProjects")} /> : null}
      </m3e-app-bar>
      {error ? (
        <div className="error-region" role="alert" key={errorId}>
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
        <aside className="project-rail" aria-label={t("app.projectsLabel")}>
          <ProjectList projects={projects} loading={loading} onRefresh={refresh} />
        </aside>
        <ProjectEditor project={currentProject} pads={pads} samples={samples} onRefresh={refresh} />
      </div>
      {notice ? <AppSnackbar /> : null}
    </div>
  );
}
