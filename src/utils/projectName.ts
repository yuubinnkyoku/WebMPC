export function normalizeProjectName(name: string): string {
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 120) : "New kit";
}

/**
 * Reserves room for the import suffix and a " 2" counter so truncation cannot
 * swallow the part that tells two copies apart.
 */
export function importedProjectName(name: string, suffix: string, maxLength = 120): string {
  const reserved = suffix.length + 4;
  const room = Math.max(1, maxLength - reserved);
  const base = name.trim().slice(0, room);
  return normalizeProjectName(`${base}${suffix}`);
}

/**
 * Keeps imported copies distinguishable: the same bundle imported twice used to
 * create two rows with the same name, so neither the rail nor the screen could
 * tell them apart.
 */
export function nextAvailableName(base: string, existing: Iterable<string>, maxLength = 120): string {
  const names = new Set(existing);
  if (!names.has(base)) return base;
  for (let index = 2; index < 1000; index += 1) {
    const suffix = ` ${index}`;
    const candidate = `${base.slice(0, Math.max(0, maxLength - suffix.length))}${suffix}`;
    if (!names.has(candidate)) return candidate;
  }
  const fallback = ` ${Date.now()}`;
  return `${base.slice(0, Math.max(0, maxLength - fallback.length))}${fallback}`;
}
