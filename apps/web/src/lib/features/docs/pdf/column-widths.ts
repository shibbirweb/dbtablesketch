// How wide a table's columns are on a page.

/**
 * Columns that ask for less than an equal share get what they ask for, and the others share the
 * rest. When all fit, the last column takes what is left.
 */
export function shareWidth(wantedWidths: readonly number[], totalWidth: number): number[] {
  const widths = [...wantedWidths];
  let remainingWidth = totalWidth;
  const byWidth = [...wantedWidths.entries()].toSorted(([, first], [, second]) => first - second);
  for (const [position, [column, wantedWidth]] of byWidth.entries()) {
    const share = remainingWidth / (byWidth.length - position);
    widths[column] = Math.min(wantedWidth, share);
    remainingWidth -= widths[column]!;
  }
  widths[widths.length - 1]! += remainingWidth;
  return widths;
}
