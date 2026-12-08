import { useT } from "../i18n/useT";
import type { MidiMessage } from "../types/models";
import { formatTimeOfDay } from "../utils/format";
import { labelMidiMessage } from "../utils/midi";

type Props = {
  messages: MidiMessage[];
};

export function MidiMonitor({ messages }: Props) {
  const t = useT();
  return (
    <div className="midi-monitor">
      {messages.length === 0 ? (
        <p className="supporting-text">{t("midi.monitorEmpty")}</p>
      ) : (
        <m3e-list>
          {messages.map((message) => (
            <m3e-list-item key={message.id}>
              {labelMidiMessage(message.command, message.data1, message.data2)}
              <span slot="supporting-text">
                {formatTimeOfDay(message.receivedAt)} · {message.inputName}
              </span>
            </m3e-list-item>
          ))}
        </m3e-list>
      )}
    </div>
  );
}
