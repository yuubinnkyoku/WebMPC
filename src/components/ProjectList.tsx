import { useCallback, useEffect, useRef, useState } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { ConfirmDialog, TextField } from "../m3e/controls";
import { audioEngine } from "../services/audio";
import { createProject, deleteProject, updateProjectDetails } from "../services/storage";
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
  /** Increments when another surface asks for the same create action. */
  createRequest?: number;
  /** Selecting a project closes the drawer that holds this list. */
  onProjectOpened?: () => void;
};

export function ProjectList({ projects, loading, onRefresh, createRequest = 0, onProjectOpened }: Props) {
  const t = useT();
  const currentProjectId = useAppStore((state) => state.currentProjectId);
  const setError = useAppStore((state) => state.setError);
  const showNotice = useAppStore((state) => state.showNotice);
  const defaultName = t("projects.defaultName");
  const [name, setName] = useState(defaultName);
  const [pendingDelete, setPendingDelete] = useState<Project>();
  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);
  const lastCreated = useRef<{ name: string; at: number } | undefined>(undefined);
  const nameInput = useRef<HTMLInputElement>(null);
  // Renaming is part of managing the project, so it sits with the list. It was
  // inside a disclosure at the bottom of the stage, two surfaces away from the
  // rows it names.
  const currentProject = projects.find((project) => project.id === currentProjectId);
  const [renameDraft, setRenameDraft] = useState("");
  const lastDefaultName = useRef(defaultName);
  const handledCreateRequest = useRef(0);

  // The default is copy, not data: follow a language change while the field
  // still holds the untouched default, so a Japanese user never creates a
  // project named "New project" (or the reverse).
  useEffect(() => {
    const previous = lastDefaultName.current;
    lastDefaultName.current = defaultName;
    if (previous === defaultName) return;
    setName((current) => (current === previous ? defaultName : current));
  }, [defaultName]);

  const create = useCallback(async () => {
    const normalized = normalizeProjectName(name);
    // One intent, one project: a write in flight and a press within a second of
    // the last one are the same press. A deliberate second project with the same
    // name is allowed, because storage has no uniqueness rule to enforce.
    if (creatingRef.current) return;
    if (normalized === lastCreated.current?.name && Date.now() - lastCreated.current.at < 1000) return;
    creatingRef.current = true;
    setCreating(true);
    setError(undefined);
    try {
      const project = await createProject(normalized);
      // Local data is the only copy; ask the browser not to evict it.
      void requestPersistentStorage();
      lastCreated.current = { name: project.name, at: Date.now() };
      setName(project.name);
      await onRefresh(project.id);
      showNotice({ key: "snackbar.projectCreated", params: { name: project.name } });
      // The create button is disabled during the write and blurs. Put focus on
      // the new row so the next Tab continues from the project, not the top.
      window.setTimeout(() => {
        const row = document.querySelector<HTMLElement>(".project-row-current m3e-list-item-button");
        // Creating from the empty screen runs this write with the drawer shut,
        // so both the new row and the name field are inside a hidden panel and
        // focus fell to BODY. The pad surface is the next thing the user can
        // act on there, and it is the only visible target when the drawer is
        // closed.
        const pad = document.querySelector<HTMLElement>('.pad-grid [data-pad-index][tabindex="0"]');
        (row ?? nameInput.current ?? pad ?? document.getElementById("main"))?.focus();
      }, 0);
    } catch (error) {
      setError(toAppError(error, "error.project.create"));
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }, [name, onRefresh, setError, showNotice]);

  useEffect(() => {
    setRenameDraft(currentProject?.name ?? "");
  }, [currentProject?.id, currentProject?.name]);

  useEffect(() => {
    if (createRequest === 0 || createRequest === handledCreateRequest.current) return;
    handledCreateRequest.current = createRequest;
    void create();
  }, [createRequest, create]);

  async function select(project: Project) {
    try {
      await onRefresh(project.id);
      // The drawer covers the stage it just switched to; leaving it open meant
      // every switch cost a second press to get back to the pads.
      onProjectOpened?.();
    } catch (error) {
      setError(toAppError(error, "error.project.open"));
    }
  }

  async function saveRename() {
    if (!currentProject) return;
    const name = normalizeProjectName(renameDraft);
    setRenameDraft(name);
    if (name === currentProject.name) return;
    try {
      await updateProjectDetails(currentProject.id, { name });
      await onRefresh();
    } catch (error) {
      setError(toAppError(error, "error.project.update"));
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
          trailing={t("projects.count", { count: projects.length })}
        />
        <div slot="content" className="panel-stack">
          {currentProject ? (
            <TextField
              label={t("project.name")}
              maxLength={120}
              value={renameDraft}
              onChange={setRenameDraft}
              onBlur={() => void saveRename()}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          ) : null}
          <div className="new-project">
            <TextField
              label={t("projects.newName")}
              maxLength={120}
              inputRef={nameInput}
              value={name}
              onChange={(value) => {
                setName(value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") void create();
              }}
            />
            {/* The write takes ~450 ms on a slow device; without a pending
                state the press looks ignored and invites a second one. */}
            <m3e-button variant="tonal" onClick={() => void create()} disabled={creating} aria-busy={creating || undefined}>
              <m3e-icon slot="icon" name="add"></m3e-icon>
              {/* Both labels occupy one grid cell so the button keeps the wider
                  width while it works, instead of jumping 25 px and back. */}
              <span className="button-label-stack">
                <span>{creating ? t("projects.creating") : t("projects.create")}</span>
                <span className="button-label-ghost" aria-hidden="true">
                  {t("projects.creating")}
                </span>
              </span>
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
                      <span className="project-row-name" title={project.name}>{project.name}</span>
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
