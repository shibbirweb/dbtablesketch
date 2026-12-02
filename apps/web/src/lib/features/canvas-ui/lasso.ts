// The lasso (SE-01.2, the design preview's): Shift-drag on empty canvas draws a box, and every
// table it touches is highlighted while it is drawn and selected on release. Pure, shared by both
// canvases; the real canvas hit-tests the light index, so tables off screen count too.
export type LassoBox = { x: number; y: number; width: number; height: number };

/** The box between where the drag started and where the pointer is, in diagram units. */
export function lassoBox(start: { x: number; y: number }, end: { x: number; y: number }): LassoBox {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}

/** The ids of the tables the box touches. */
export function tablesInLasso(
  tables: Iterable<{ id: string; x: number; y: number; width: number; height: number }>,
  box: LassoBox,
): Set<string> {
  const touched = new Set<string>();
  for (const table of tables) {
    if (
      table.x < box.x + box.width &&
      table.x + table.width > box.x &&
      table.y < box.y + box.height &&
      table.y + table.height > box.y
    ) {
      touched.add(table.id);
    }
  }
  return touched;
}
