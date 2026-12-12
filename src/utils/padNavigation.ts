export const PAD_GRID_COLUMNS = 4;
export const PAD_GRID_ROWS = 4;

export type PadNavigationOptions = {
  ctrlKey?: boolean;
};

/**
 * Resolve arrow/Home/End movement inside the 4x4 pad surface. Movement stays
 * inside the current row for left/right, matching the WAI-ARIA grid pattern;
 * Home and End jump to the row edges, ctrl+Home/End to the whole grid.
 *
 * Up and Down follow the rendered surface, where the last row is drawn on top
 * (pad 13-16 above pad 1-4), so ArrowDown moves toward lower pad numbers.
 */
export function getNextPadIndex(
  current: number,
  key: string,
  options: PadNavigationOptions = {}
): number | undefined {
  const last = PAD_GRID_COLUMNS * PAD_GRID_ROWS - 1;
  const clamped = Math.min(Math.max(current, 0), last);
  const rowStart = Math.floor(clamped / PAD_GRID_COLUMNS) * PAD_GRID_COLUMNS;
  const rowEnd = rowStart + PAD_GRID_COLUMNS - 1;

  switch (key) {
    case "ArrowRight":
      return Math.min(clamped + 1, rowEnd);
    case "ArrowLeft":
      return Math.max(clamped - 1, rowStart);
    // Clamping a vertical move kept the index inside the grid but not the
    // column: Down from pad 3 landed on pad 1 and Up from pad 13 on pad 16, so
    // the selection jumped sideways at the top and bottom rows and the next
    // Enter played a different pad. Leaving the grid is a no-op instead.
    case "ArrowDown":
      return clamped - PAD_GRID_COLUMNS < 0 ? undefined : clamped - PAD_GRID_COLUMNS;
    case "ArrowUp":
      return clamped + PAD_GRID_COLUMNS > last ? undefined : clamped + PAD_GRID_COLUMNS;
    case "Home":
      return options.ctrlKey ? 0 : rowStart;
    case "End":
      return options.ctrlKey ? last : rowEnd;
    default:
      return undefined;
  }
}
