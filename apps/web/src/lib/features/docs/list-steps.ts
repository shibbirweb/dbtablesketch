// The steps a long list of the docs is drawn in (docs-stepped-list.svelte).

/** The rows of a page that are drawn with it: about what a window shows, since they are one task. */
export const rowsAtOnce = 25;

/** The most rows a later step draws. */
export const rowsPerStep = 50;

export type ListStep<Row> = { rows: readonly Row[]; isDrawnAtOnce: boolean };

/**
 * The steps of a list. One that has the rows it had in `previous` is the same object, so a save that
 * changes one table draws the step it is in and leaves the others alone (DC-01.4).
 */
export function listSteps<Row>(
  rows: readonly Row[],
  rowsBefore: number,
  previous: readonly ListStep<Row>[],
): ListStep<Row>[] {
  if (rows.length === 0) {
    return [];
  }
  const laterStepCount = Math.ceil(Math.max(0, rows.length - rowsAtOnce) / rowsPerStep);
  return Array.from({ length: 1 + laterStepCount }, (_, position) => {
    const start = position === 0 ? 0 : rowsAtOnce + (position - 1) * rowsPerStep;
    const step: ListStep<Row> = {
      rows: rows.slice(start, position === 0 ? rowsAtOnce : start + rowsPerStep),
      isDrawnAtOnce: rowsBefore + start < rowsAtOnce,
    };
    const known = previous[position];
    const isSame =
      known !== undefined &&
      known.isDrawnAtOnce === step.isDrawnAtOnce &&
      known.rows.length === step.rows.length &&
      known.rows.every((row, rowPosition) => row === step.rows[rowPosition]);
    return isSame ? known : step;
  });
}
