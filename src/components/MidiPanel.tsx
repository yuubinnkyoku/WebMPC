import { useState } from "react";
import { toAppError } from "../i18n/translate";
import { useT } from "../i18n/useT";
import { requestMidiAccess } from "../services/midiControl";
import { midiService } from "../services/midi";
import { applyMidiMapping } from "../services/storage";
import { useAppStore } from "../store/useAppStore";
import { MidiMonitor } from "./MidiMonitor";
import { PanelHeader } from "./PanelHeader";

type Props = {
  projectId: string;
  onRefresh: (projectId?: string) => Promise<void>;
};

/**
 * How the controller is configured: mapping preset, permission, input list, and
 * the raw monitor. The note handler that plays the pads lives with the project
 * (`useMidiInput`) so that it exists before this panel is ever opened.
 */
export function MidiPanel({ projectId, onRefresh }: Props) {
  const t = useT();
  const midiSupported = midiService.isSupported();
  const midiEnabled = useAppStore((state) => state.midiEnabled);
  const midiDenied = useAppStore((state) => state.midiDenied);
  const midiInputs = useAppStore((state) => state.midiInputs);
  const midiMessages = useAppStore((state) => state.midiMessages);
  const setError = useAppStore((state) => state.setError);
  const showNotice = useAppStore((state) => state.showNotice);
  const [enabling, setEnabling] = useState(false);

  async function enable() {
    setEnabling(true);
    try {
      await requestMidiAccess();
    } finally {
      setEnabling(false);
    }
  }

  async function applyDefaultMapping() {
    try {
      await applyMidiMapping(projectId);
      await onRefresh();
      showNotice({ key: "snackbar.mappingApplied" });
    } catch (error) {
      setError(toAppError(error, "error.midi.applyMapping"));
    }
  }

  return (
    <m3e-card variant="outlined" className="panel midi-panel">
      <PanelHeader title="MIDI">
        <m3e-button variant="outlined" onClick={() => void applyDefaultMapping()}>
          <m3e-icon slot="icon" name="tune"></m3e-icon>
          {t("midi.applyPreset")}
        </m3e-button>
        <m3e-button variant="tonal" disabled={!midiSupported || enabling} aria-describedby="midi-reason" onClick={() => void enable()}>
          <m3e-icon slot="icon" name="refresh"></m3e-icon>
          {enabling ? t("midi.requesting") : midiEnabled ? t("midi.refresh") : t("midi.enable")}
        </m3e-button>
      </PanelHeader>
      <div slot="content" className="panel-stack">
        <p className="supporting-text" id="midi-reason">
          {/* "入力デバイスなし" was printed before permission had ever been asked
              for, so a panel that had not requested anything claimed the hardware
              was absent. */}
          {!midiSupported
            ? t("midi.unavailable")
            : midiDenied
              ? t("midi.denied")
              : midiEnabled
                ? t("midi.available")
                : t("midi.notEnabled")}
        </p>
        <p className="supporting-text">{midiInputs.length === 0 ? t("midi.noInputs") : midiInputs.join(" · ")}</p>
        <MidiMonitor messages={midiMessages} />
      </div>
    </m3e-card>
  );
}
