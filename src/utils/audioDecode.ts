/**
 * Decodes a stored audio blob without starting the audio engine. Used at import
 * time when audio is not ready yet: a file that can never play must not be
 * announced as imported, assigned to a pad or kept in the library.
 */
export async function canDecodeAudioBlob(blob: Blob): Promise<boolean> {
  if (typeof OfflineAudioContext === "undefined") return true;
  try {
    const context = new OfflineAudioContext(1, 1, 44100);
    await context.decodeAudioData(await blob.arrayBuffer());
    return true;
  } catch {
    return false;
  }
}
