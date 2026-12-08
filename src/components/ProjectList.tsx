import { useRef, useState } from "react";
import { useT } from "../i18n/useT";
import { ConfirmDialog, TextField } from "../m3e/controls";
import { audioEngine } from "../services/audio";
import { createProject, deleteProject } from "../services/storage";
import { useAppStore } from "../store/useAppStore";
import type { Project } from "../types/models";
import { formatTimestamp } from "../utils/format";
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
  const [name, setName] = useState(t("projects.defaultName"));
  const [pendingDelete, setPendingDelete] = useState<Project>();
  const nameInput = useRef<HTMLInputElement>(null);

  async function create() {
    try {
      const project = await createProject(normalizeProjectName(name));
      setName(project.name);
      await onRefresh(project.id);
    } catch (error) {
      setError(error instanceof Error ? error.message : t("error.project.create"));
    }
  }

  async function select(project: Project) {
    try {
      await onRefresh(project.id);
    } catch (error) {
      setError(error instanceof Error ? error.message : t("error.project.open"));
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
      setError(error instanceof Error ? error.message : t("error.project.delete"));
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
              onChange={setName}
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
                      {project.name}
                      <span slot="supporting-text">{formatTimestamp(project.updatedAt)}</span>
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
