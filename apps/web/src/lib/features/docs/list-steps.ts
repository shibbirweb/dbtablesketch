// The steps a long list of the docs is drawn in (docs-stepped-list.svelte).

/** The rows of a page that are drawn with it, and the most a step draws. */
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
  return Array.from({ length: Math.ceil(rows.length / rowsPerStep) }, (_, position) => {
    const start = position * rowsPerStep;
    const step: ListStep<Row> = {
      rows: rows.slice(start, start + rowsPerStep),
      isDrawnAtOnce: rowsBefore + start < rowsPerStep,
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
