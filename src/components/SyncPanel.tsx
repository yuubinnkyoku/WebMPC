import { useCallback, useEffect, useState } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { TextField } from "../m3e/controls";
import { getSyncMetadata } from "../services/storage";
import { requestPersistentStorage } from "../services/storagePersistence";
import { getSyncState, listRemoteProjects, restoreRemoteProject, signIn, signOut, syncProject, type RemoteProjectSummary } from "../services/sync";
import { useAppStore } from "../store/useAppStore";
import { formatTimestamp } from "../utils/format";
import { PanelHeader } from "./PanelHeader";

type Props = {
  projectId?: string;
  onRefresh: (projectId?: string) => Promise<void>;
};

export function SyncPanel({ projectId, onRefresh }: Props) {
  const t = useT();
  const sync = useAppStore((state) => state.sync);
  const setSync = useAppStore((state) => state.setSync);
  const setError = useAppStore((state) => state.setError);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remoteProjects, setRemoteProjects] = useState<RemoteProjectSummary[]>([]);
  const [remoteLoaded, setRemoteLoaded] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | undefined>();
  // Browser support for the events is universal, but a failed sync while the
  // device is offline used to read as a PocketBase problem. Reflect the link.
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));

  const refreshLastSyncedAt = useCallback(async (nextProjectId = projectId) => {
    if (!nextProjectId) {
      setLastSyncedAt(undefined);
      return;
    }
    const metadata = await getSyncMetadata(nextProjectId);
    setLastSyncedAt(metadata?.lastSyncedAt);
  }, [projectId]);

  useEffect(() => {
    // This panel is the only surface that shows the sync state, so it reads it
    // on mount. The stage used to do it for the drawer, which put the whole
    // PocketBase SDK on the critical path of a page nobody had opened.
    setSync(getSyncState());
  }, [setSync]);

  useEffect(() => {
    void refreshLastSyncedAt(projectId);
  }, [projectId, refreshLastSyncedAt, sync.message]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  async function login() {
    try {
      setSync(await signIn(email, password));
    } catch (error) {
      setError(toAppError(error, "error.sync.signIn"));
    }
  }

  async function syncNow() {
    if (!projectId) return;
    try {
      setSync({ ...getSyncState(), syncing: true, message: { key: "sync.status.syncing" } });
      setSync(await syncProject(projectId));
      await refreshLastSyncedAt(projectId);
      await onRefresh();
    } catch (error) {
      setSync({ ...getSyncState(), message: { key: "sync.status.syncFailed" } });
      setError(toAppError(error, "error.sync.sync"));
    }
  }

  async function loadRemoteProjects() {
    try {
      setSync({ ...getSyncState(), syncing: true, message: { key: "sync.status.loadingRemote" } });
      const projects = await listRemoteProjects();
      setRemoteProjects(projects);
      setRemoteLoaded(true);
      setSync({ ...getSyncState(), message: { key: "sync.status.loaded", params: { count: projects.length } } });
    } catch (error) {
      setSync({ ...getSyncState(), message: { key: "sync.status.remoteListFailed" } });
      setError(toAppError(error, "error.sync.listRemote"));
    }
  }

  async function restore(remoteId: string) {
    try {
      setSync({ ...getSyncState(), syncing: true, message: { key: "sync.status.restoring" } });
      const project = await restoreRemoteProject(remoteId);
      void requestPersistentStorage();
      await onRefresh(project.id);
      await refreshLastSyncedAt(project.id);
      setSync({ ...getSyncState(), message: { key: "sync.status.restored", params: { name: project.name } } });
    } catch (error) {
      setSync({ ...getSyncState(), message: { key: "sync.status.restoreFailed" } });
      setError(toAppError(error, "error.sync.restore"));
    }
  }

  return (
    <m3e-card variant="outlined" className="panel sync-panel">
      <PanelHeader title={t("sync.title")}>
        <m3e-button variant="filled" disabled={!projectId || !sync.configured || !sync.signedIn || sync.syncing} onClick={() => void syncNow()}>
          <m3e-icon slot="icon" name="cloud_sync"></m3e-icon>
          {t("sync.now")}
        </m3e-button>
        <m3e-button variant="outlined" disabled={!sync.configured || !sync.signedIn || sync.syncing} onClick={() => void loadRemoteProjects()}>
          <m3e-icon slot="icon" name="refresh"></m3e-icon>
          {t("sync.loadRemote")}
        </m3e-button>
      </PanelHeader>
      <div slot="content" className="panel-stack">
        <p aria-live="polite">{t(sync.message.key, sync.message.params)}</p>
        {online ? null : <p className="supporting-text sync-offline">{t("sync.offline")}</p>}
        <p className="supporting-text">
          {lastSyncedAt !== undefined
            ? t("sync.lastSynced", { time: formatTimestamp(lastSyncedAt) })
            : t(online ? "sync.notSynced" : "sync.notSyncedOffline")}
        </p>
        {sync.configured && !sync.signedIn ? (
          <div className="panel-stack">
            <TextField label={t("sync.email")} type="email" autoComplete="username" value={email} onChange={setEmail} />
            <TextField label={t("sync.password")} type="password" autoComplete="current-password" value={password} onChange={setPassword} />
            <div className="button-row">
              <m3e-button variant="filled" onClick={() => void login()}>
                {t("sync.signIn")}
              </m3e-button>
            </div>
          </div>
        ) : null}
        {sync.signedIn ? (
          <div className="button-row">
            <m3e-button
              variant="text"
              onClick={() => {
                setSync(signOut());
                setRemoteProjects([]);
                setRemoteLoaded(false);
              }}
            >
              {t("sync.signOut")}
            </m3e-button>
          </div>
        ) : null}
        {remoteProjects.length > 0 ? (
          <m3e-list>
            {remoteProjects.map((project) => (
              <m3e-list-item key={project.id}>
                {project.name}
                <span slot="supporting-text">
                  {t("sync.sampleCount", { count: project.sampleCount })} · {formatTimestamp(project.updatedAt, t("format.updatedUnknown"))}
                </span>
                <m3e-button slot="trailing" variant="text" aria-label={t("sync.restoreAria", { name: project.name })} disabled={sync.syncing} onClick={() => void restore(project.id)}>
                  {t("sync.restore")}
                </m3e-button>
              </m3e-list-item>
            ))}
          </m3e-list>
        ) : null}
        {remoteLoaded && remoteProjects.length === 0 ? (
          <p className="supporting-text">{t("sync.emptyRemote")}</p>
        ) : null}
      </div>
    </m3e-card>
  );
}
