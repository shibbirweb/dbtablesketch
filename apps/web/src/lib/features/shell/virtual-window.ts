// The virtual window shared by the long lists beside the canvas (PF-01.3; 11-ui-architecture.md,
// Performance rules): the Tables list and the Issues panel. Only the rows in view, and a few
// around them, are in the page; the rest are space worked out from each row's height, as
// measured once drawn or estimated until then.

/**
 * Where each row starts, from the top of the list: `offsets[n]` is row n's top and the last
 * entry is the list's whole height.
 */
export function rowOffsets<Row>(rows: readonly Row[], heightOf: (row: Row) => number): number[] {
  const offsets = new Array<number>(rows.length + 1);
  offsets[0] = 0;
  for (let position = 0; position < rows.length; position++) {
    offsets[position + 1] = offsets[position]! + heightOf(rows[position]!);
  }
  return offsets;
}

/** The row at a distance from the top of the list (the last row below the end). */
export function rowAt(offsets: readonly number[], distance: number): number {
  let low = 0;
  let high = offsets.length - 2;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (offsets[middle]! <= distance) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return Math.max(0, low);
}

/**
 * The rows to draw for a scroll position: those in view and `overscan` more on each side, as
 * `[start, end)`.
 */
export function visibleRows(
  offsets: readonly number[],
  scrollTop: number,
  viewHeight: number,
  overscan: number,
): { start: number; end: number } {
  const rowCount = offsets.length - 1;
  if (rowCount <= 0) {
    return { start: 0, end: 0 };
  }
  const first = rowAt(offsets, scrollTop);
  const last = rowAt(offsets, scrollTop + Math.max(viewHeight, 1));
  return {
    start: Math.max(0, first - overscan),
    end: Math.min(rowCount, last + overscan + 1),
  };
}

/** At most `limit` rows from the middle of a range, so the ones in view come before the ones around them. */
export function middleRows(
  range: { start: number; end: number },
  limit: number,
): { start: number; end: number } {
  const count = range.end - range.start;
  if (count <= limit) {
    return range;
  }
  const start = range.start + Math.floor((count - limit) / 2);
  return { start, end: start + limit };
}
