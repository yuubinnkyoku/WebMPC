import { LocalizedError } from "../i18n/translate";

export function blobToDataUrl(blob: Blob): Promise<string> {
  return blob.arrayBuffer().then((buffer) => `data:${blob.type || "application/octet-stream"};base64,${arrayBufferToBase64(buffer)}`);
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  if (!isAudioDataUrl(dataUrl)) {
    throw new LocalizedError("error.sample.dataUrl");
  }
  const response = await fetch(dataUrl);
  return response.blob();
}

const AUDIO_DATA_URL_PREFIX = /^data:audio\/[-+.\w]+;base64,/i;

/**
 * A 20 MB sample is a 27 M-character data URL. The previous single regular
 * expression over the whole payload blew the stack (`RangeError: Maximum call
 * stack size exceeded`) above roughly 5 M characters, which made the app's own
 * export impossible to import back. This walks the payload linearly instead.
 */
export function isAudioDataUrl(value: string): boolean {
  const prefix = AUDIO_DATA_URL_PREFIX.exec(value);
  if (!prefix) return false;
  const payload = value.slice(prefix[0].length);
  if (payload.length === 0 || payload.length % 4 !== 0) return false;
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  const end = payload.length - padding;
  for (let index = 0; index < end; index += 1) {
    const code = payload.charCodeAt(index);
    const isLetter = (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
    const isDigit = code >= 48 && code <= 57;
    if (!isLetter && !isDigit && code !== 43 && code !== 47) return false;
  }
  return true;
}

export function isAudioFile(file: Pick<File, "name" | "type">): boolean {
  if (file.type.toLowerCase().startsWith("audio/")) return true;
  return /\.(aac|aif|aiff|flac|m4a|mp3|oga|ogg|opus|wav|wave|weba|webm)$/i.test(file.name);
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}
