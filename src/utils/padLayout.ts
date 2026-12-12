/**
 * The pad surface reads like the instrument: the row holding pads 13-16 is
 * drawn on top and pad 1 is the lower-left pad, matching the MPD218 hardware
 * where MIDI note 36 (pad 1) is the bottom-left square. `padIndex` itself stays
 * 0-based with 0 first, so persisted data, MIDI notes, and keyboard shortcuts
 * keep their meaning; only the rendered rows are flipped.
 */
export const PAD_LAYOUT_ROW_COLUMNS = 4;

/**
 * Row position in the rendered surface: 0 is the top row. A pad count that is
 * not a multiple of `columns` keeps its leftover pads at pad 1, so the surface
 * always reads upward from the bottom-left corner.
 */
export function getPadRowPosition(padIndex: number, padCount: number, columns = PAD_LAYOUT_ROW_COLUMNS): number {
  const rowCount = Math.max(1, Math.ceil(padCount / columns));
  return rowCount - 1 - Math.floor(padIndex / columns);
}

/** Column in the rendered surface: 0 is the left column. */
export function getPadColumnPosition(padIndex: number, columns = PAD_LAYOUT_ROW_COLUMNS): number {
  return padIndex % columns;
}
