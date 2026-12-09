import { useEffect, useRef, useState } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { ConfirmDialog, TextField } from "../m3e/controls";
import { audioEngine } from "../services/audio";
import { createProject, deleteProject } from "../services/storage";
import { requestPersistentStorage } from "../services/storagePersistence";
import { useAppStore } from "../store/useAppStore";
import type { Project } from "../types/models";
import { formatShortDate } from "../utils/format";
import { normalizeProjectName } from "../utils/projectName";
import { PanelHeader } from "./PanelHeader";

type Props = {
  projects: Project[];
  loading: boolean;
  onRefresh: (projectId?: string) => Promise<void>;
};

export function ProjectList({ projects, loading, onRefresh }: Props) {
  const t = useT();
  const currentProjectId = useAppStore((state) => state.currentProjectId);
  const setError = useAppStore((state) => state.setError);
  const showNotice = useAppStore((state) => state.showNotice);
  const defaultName = t("projects.defaultName");
  const [name, setName] = useState(defaultName);
  const [pendingDelete, setPendingDelete] = useState<Project>();
  const creatingRef = useRef(false);
  const lastCreatedName = useRef<string | undefined>(undefined);
  const nameInput = useRef<HTMLInputElement>(null);
  const lastDefaultName = useRef(defaultName);

  // The default is copy, not data: follow a language change while the field
  // still holds the untouched default, so a Japanese user never creates a
  // project named "New project" (or the reverse).
  useEffect(() => {
    const previous = lastDefaultName.current;
    lastDefaultName.current = defaultName;
    if (previous === defaultName) return;
    setName((current) => (current === previous ? defaultName : current));
  }, [defaultName]);

  async function create() {
    const normalized = normalizeProjectName(name);
    // One intent, one project: ignore repeats while the write is in flight, and
    // ignore a second press on the name that was just created. Otherwise a held
    // Enter or a double click silently duplicates an identical project.
    if (creatingRef.current) return;
    if (normalized === lastCreatedName.current) {
      showNotice({ key: "snackbar.projectExists" });
      return;
    }
    creatingRef.current = true;
    try {
      const project = await createProject(normalized);
      // Local data is the only copy; ask the browser not to evict it.
      void requestPersistentStorage();
      lastCreatedName.current = project.name;
      setName(project.name);
      await onRefresh(project.id);
      showNotice({ key: "snackbar.projectCreated", params: { name: project.name } });
      // Keep the keyboard user in the flow: the new project is now selected and
      // its row exists, so hand focus to the name field for the next edit.
      nameInput.current?.focus();
    } catch (error) {
      setError(toAppError(error, "error.project.create"));
    } finally {
      creatingRef.current = false;
    }
  }

  async function select(project: Project) {
    try {
      await onRefresh(project.id);
    } catch (error) {
      setError(toAppError(error, "error.project.open"));
    }
  }

  async function remove(project: Project) {
    try {
      audioEngine.stopAll();
      audioEngine.unloadProject(project.id);
      await deleteProject(project.id);
      await onRefresh();
      showNotice({ key: "snackbar.projectDeleted", params: { name: project.name } });
      nameInput.current?.focus();
    } catch (error) {
      setError(toAppError(error, "error.project.delete"));
    }
  }

  return (
    <>
      <m3e-card variant="outlined" className="panel">
        <PanelHeader
          title={t("projects.title")}
          heading={false}
          trailing={loading ? undefined : t("projects.count", { count: projects.length })}
        />
        <div slot="content" className="panel-stack">
          <div className="new-project">
            <TextField
              label={t("projects.newName")}
              inputRef={nameInput}
              value={name}
              onChange={(value) => {
                setName(value);
                lastCreatedName.current = undefined;
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") void create();
              }}
            />
            <m3e-button variant="filled" onClick={() => void create()}>
              <m3e-icon slot="icon" name="add"></m3e-icon>
              {t("projects.create")}
            </m3e-button>
          </div>
          {projects.length === 0 ? (
            loading ? null : <p className="supporting-text">{t("projects.empty")}</p>
          ) : (
            <m3e-list>
              {projects.map((project) => {
                const current = project.id === currentProjectId;
                return (
                  <m3e-list-item key={project.id} className={current ? "project-row project-row-current" : "project-row"}>
                    <m3e-list-item-button aria-current={current ? "page" : undefined} onClick={() => void select(project)}>
                      {current ? <m3e-icon slot="leading" name="check"></m3e-icon> : null}
                      <span className="project-row-name">{project.name}</span>
                      <span slot="supporting-text" className="project-row-date">
                        {formatShortDate(project.updatedAt)}
                      </span>
                    </m3e-list-item-button>
                    <m3e-icon-button slot="trailing" aria-label={t("projects.deleteAria", { name: project.name })} onClick={() => setPendingDelete(project)}>
                      <m3e-icon name="delete"></m3e-icon>
                    </m3e-icon-button>
                  </m3e-list-item>
                );
              })}
            </m3e-list>
          )}
        </div>
      </m3e-card>
      {pendingDelete ? (
        <ConfirmDialog
          open
          title={t("projects.deleteTitle")}
          message={t("projects.deleteMessage", { name: pendingDelete.name })}
          confirmLabel={t("projects.deleteConfirm")}
          onCancel={() => setPendingDelete(undefined)}
          onConfirm={() => {
            const project = pendingDelete;
            setPendingDelete(undefined);
            void remove(project);
          }}
        />
      ) : null}
    </>
  );
}
