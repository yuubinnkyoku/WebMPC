import { useRef, useState } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { requestPersistentStorage } from "../services/storagePersistence";
import { useAppStore } from "../store/useAppStore";

type Props = {
  /** Re-read the projects and open the imported one. */
  onImported: (projectId: string) => void | Promise<void>;
  labelKey: "project.importFirst" | "settings.import";
  ariaLabelKey: "project.importFirst" | "settings.importAria";
  variant?: "filled" | "outlined" | "tonal" | "text";
};

/**
 * Importing a project bundle, with the file input it needs.
 *
 * The empty stage used to reach for `document.getElementById("project-import")`,
 * an input that lives inside the drawer panel — and the drawer panel is mounted
 * on its first open. On a fresh browser the button therefore did nothing at all:
 * no picker, no error, no notice. It started working only after the gear had
 * been opened once, which made the first action of a new user look broken. The
 * control now owns its input, so it works wherever it is rendered.
 */
export function ProjectImportButton({ onImported, labelKey, ariaLabelKey, variant = "outlined" }: Props) {
  const t = useT();
  const setError = useAppStore((state) => state.setError);
  const showNotice = useAppStore((state) => state.showNotice);
  const input = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  async function importFile(file?: File) {
    if (!file) return;
    setImporting(true);
    setError(undefined);
    try {
      // On demand: the bundle parser is a sizeable module and this button is on
      // the first screen, where the entry chunk is what the user waits for.
      const { importProjectFile } = await import("../services/exportImport");
      const project = await importProjectFile(file);
      void requestPersistentStorage();
      await onImported(project.id);
      showNotice({ key: "snackbar.projectImported", params: { name: project.name } });
    } catch (error) {
      setError(toAppError(error, "error.project.import"));
    } finally {
      setImporting(false);
    }
  }

  return (
    <>
      <m3e-button
        variant={variant}
        disabled={importing}
        aria-busy={importing || undefined}
        aria-label={t(ariaLabelKey)}
        onClick={() => input.current?.click()}
      >
        <m3e-icon slot="icon" name="upload"></m3e-icon>
        {t(labelKey)}
      </m3e-button>
      <input
        ref={input}
        id="project-import"
        hidden
        type="file"
        accept=".json,.webmpc.json,application/json"
        aria-label={t(ariaLabelKey)}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void importFile(file);
        }}
      />
    </>
  );
}
