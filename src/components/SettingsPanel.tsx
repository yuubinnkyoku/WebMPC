import { useRef, useState } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import type { LanguagePreference } from "../i18n/translate";
import { SelectField, SliderField } from "../m3e/controls";
import { audioEngine } from "../services/audio";
import { downloadProject, importProjectFile } from "../services/exportImport";
import { requestPersistentStorage } from "../services/storagePersistence";
import { useAppStore } from "../store/useAppStore";
import { PanelHeader } from "./PanelHeader";

type Props = {
  projectId?: string;
  onRefresh: (projectId?: string) => Promise<void>;
};

export function SettingsPanel({ projectId, onRefresh }: Props) {
  const t = useT();
  const masterGain = useAppStore((state) => state.settings.masterGain);
  const language = useAppStore((state) => state.settings.language);
  const setMasterGain = useAppStore((state) => state.setMasterGain);
  const setLanguage = useAppStore((state) => state.setLanguage);
  const setError = useAppStore((state) => state.setError);
  const showNotice = useAppStore((state) => state.showNotice);
  const fileInput = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);

  async function importFile(file?: File) {
    if (!file) return;
    try {
      const project = await importProjectFile(file);
      void requestPersistentStorage();
      await onRefresh(project.id);
      showNotice({ key: "snackbar.projectImported", params: { name: project.name } });
    } catch (error) {
      setError(toAppError(error, "error.project.import"));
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
          <m3e-button variant="outlined" onClick={() => fileInput.current?.click()}>
            <m3e-icon slot="icon" name="upload"></m3e-icon>
            {t("settings.import")}
          </m3e-button>
          <input
            ref={fileInput}
            id="project-import"
            hidden
            type="file"
            accept=".json,.webmpc.json,application/json"
            aria-label={t("settings.importAria")}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void importFile(file);
            }}
          />
        </div>
        <m3e-divider></m3e-divider>
        {/* Chrome granted persistent storage only on heuristics the app cannot
            show, so a user whose browser evicts the origin had no way to learn
            that the only copy of their work could disappear. Say where it lives
            and that the export is the copy that survives. */}
        <m3e-heading variant="title" size="small" level={3}>
          {t("settings.storage")}
        </m3e-heading>
        <p className="supporting-text">{t("settings.storageHint")}</p>
      </div>
    </m3e-card>
  );
}
