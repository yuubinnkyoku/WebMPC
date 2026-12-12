import { useEffect, useState } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import type { LanguagePreference } from "../i18n/translate";
import { SelectField, SliderField } from "../m3e/controls";
import { audioEngine } from "../services/audio";
import { downloadProject } from "../services/exportImport";
import { requestPersistentStorage } from "../services/storagePersistence";
import { readStorageReport, type StorageReport } from "../services/storageReport";
import { useAppStore } from "../store/useAppStore";
import { formatBytes } from "../utils/format";
import { PanelHeader } from "./PanelHeader";
import { ProjectImportButton } from "./ProjectImportButton";

type Props = {
  projectId?: string;
  onRefresh: (projectId?: string) => Promise<void>;
  /** Bumped after every data write, so the numbers on screen are not stale. */
  revision?: number;
};

export function SettingsPanel({ projectId, onRefresh, revision = 0 }: Props) {
  const t = useT();
  const masterGain = useAppStore((state) => state.settings.masterGain);
  const language = useAppStore((state) => state.settings.language);
  const setMasterGain = useAppStore((state) => state.setMasterGain);
  const setLanguage = useAppStore((state) => state.setLanguage);
  const setError = useAppStore((state) => state.setError);
  const showNotice = useAppStore((state) => state.showNotice);
  const [exporting, setExporting] = useState(false);
  const [storage, setStorage] = useState<StorageReport | undefined>(undefined);
  const [storageRead, setStorageRead] = useState(false);
  const [asking, setAsking] = useState(false);

  // The panel used to describe storage in prose and show no number at all, so a
  // project holding megabytes of unreferenced samples looked identical to an
  // empty one. Re-read after every write instead of once on mount.
  useEffect(() => {
    let live = true;
    void readStorageReport().then((report) => {
      if (!live) return;
      setStorage(report);
      setStorageRead(true);
    });
    return () => {
      live = false;
    };
  }, [revision]);

  async function askToKeep() {
    setAsking(true);
    try {
      const granted = await requestPersistentStorage();
      setStorage(await readStorageReport());
      setStorageRead(true);
      showNotice({ key: granted ? "settings.storageRequested" : "settings.storageRefused" });
    } finally {
      setAsking(false);
    }
  }

  async function exportCurrent() {
    if (!projectId || exporting) return;
    setExporting(true);
    // Serialising a 28 MB bundle blocks the main thread for seconds. Paint the
    // busy label before that work starts, so the freeze is at least explained.
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    try {
      const { filename, detachedPads } = await downloadProject(projectId);
      showNotice(
        detachedPads > 0
          ? { key: "snackbar.projectExportedDetached", params: { name: filename, count: detachedPads } }
          : { key: "snackbar.projectExported", params: { name: filename } }
      );
    } catch (error) {
      setError(toAppError(error, "error.project.export"));
    } finally {
      setExporting(false);
    }
  }

  return (
    <m3e-card variant="outlined" className="panel settings-panel">
      <PanelHeader title={t("settings.title")} />
      <div slot="content" className="panel-stack">
        <div className="setting-block">
          <SelectField
            label={t("settings.language")}
            value={language}
            options={[
              { value: "auto", label: t("settings.language.auto") },
              { value: "ja", label: t("settings.language.ja") },
              { value: "en", label: t("settings.language.en") }
            ]}
            onChange={(value) => setLanguage(value as LanguagePreference)}
          />
        </div>
        <m3e-divider></m3e-divider>
        <div className="setting-block">
          <span className="setting-label">{t("settings.masterGain")}</span>
          <SliderField
            label={t("settings.masterGain")}
            value={masterGain}
            min={0}
            max={1}
            step={0.01}
            onInput={(value) => {
              setMasterGain(value);
              audioEngine.setMasterGain(value);
            }}
          />
          <span className="supporting-text">{Math.round(masterGain * 100)}%</span>
        </div>
        <m3e-divider></m3e-divider>
        <m3e-heading variant="title" size="small" level={3}>
          {t("settings.importExport")}
        </m3e-heading>
        <div className="button-row">
          <m3e-button
            variant="outlined"
            disabled={!projectId || exporting}
            aria-busy={exporting || undefined}
            aria-label={t("settings.exportAria")}
            onClick={() => void exportCurrent()}
          >
            <m3e-icon slot="icon" name="download"></m3e-icon>
            {exporting ? t("settings.exporting") : t("settings.export")}
          </m3e-button>
          <ProjectImportButton labelKey="settings.import" ariaLabelKey="settings.importAria" onImported={onRefresh} />
        </div>
        <m3e-divider></m3e-divider>
        {/* Chrome granted persistent storage only on heuristics the app cannot
            show, so a user whose browser evicts the origin had no way to learn
            that the only copy of their work could disappear. Say where it lives
            and that the export is the copy that survives. */}
        <m3e-heading variant="title" size="small" level={3}>
          {t("settings.storage")}
        </m3e-heading>
        {/* The prose below was the whole answer, and it is the same for an empty
            project and for one holding six orphaned files. A number and the
            browser's own persistence answer make the difference visible. */}
        <p className="supporting-text" role="status">
          {!storageRead
            ? t("app.loadingSettings")
            : storage
              ? t("settings.storageUsage", {
                  used: formatBytes(storage.usage),
                  quota: formatBytes(storage.quota)
                })
              : t("settings.storageUsageUnknown")}
        </p>
        {storage ? (
          <p className="supporting-text">
            {storage.persisted ? t("settings.storagePersisted") : t("settings.storageNotPersisted")}
          </p>
        ) : null}
        {storage && !storage.persisted ? (
          <m3e-button variant="outlined" disabled={asking} aria-busy={asking || undefined} onClick={() => void askToKeep()}>
            <m3e-icon slot="icon" name="lock"></m3e-icon>
            {t("settings.storageRequest")}
          </m3e-button>
        ) : null}
        <p className="supporting-text">{t("settings.storageHint")}</p>
      </div>
    </m3e-card>
  );
}
