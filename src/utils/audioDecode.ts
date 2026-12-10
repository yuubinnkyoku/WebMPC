/**
 * Decodes a stored audio blob without starting the audio engine. Used at import
 * time when audio is not ready yet: a file that can never play must not be
 * announced as imported, and a decodable file can report its real length
 * instead of "length unknown" until the first Start audio.
 */
export type AudioProbe = { decodable: boolean; durationMs?: number };

export async function probeAudioBlob(blob: Blob): Promise<AudioProbe> {
  if (typeof OfflineAudioContext === "undefined") return { decodable: true };
  try {
    const context = new OfflineAudioContext(1, 1, 44100);
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    return {
      decodable: true,
      durationMs: Number.isFinite(buffer.duration) ? buffer.duration * 1000 : undefined
    };
  } catch {
    return { decodable: false };
  }
}
