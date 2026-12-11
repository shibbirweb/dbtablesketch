// The canvas's Tab order (TH-04.2, 11-ui-architecture.md, Accessibility): reading order, top to
// bottom, then left to right, over every table, drawn or not, so Tab reaches a table out of view
// and the view pans to it. Both pages use it. Pure, no DOM.
import { tableHeaderHeight } from "./table-geometry.ts";

/** A canvas object as the Tab order reads it: its id and its top left corner. */
export interface TabOrderObject {
  id: string;
  x: number;
  y: number;
}

/** Objects whose tops are within half a table header of a row's first top share that row. */
export const canvasTabRowTolerance = tableHeaderHeight / 2;

/**
 * The objects' ids in reading order: sorted by top, a new row starts when an object's top is more
 * than `rowTolerance` below the row's first top, each row left to right, ties by id.
 */
export function canvasTabOrder(objects: readonly TabOrderObject[], rowTolerance: number): string[] {
  const byTop = [...objects].sort(
    (first, second) => first.y - second.y || first.x - second.x || compareIds(first, second),
  );
  const rows: { top: number; objects: TabOrderObject[] }[] = [];
  for (const object of byTop) {
    const row = rows.at(-1);
    if (row && object.y - row.top <= rowTolerance) {
      row.objects.push(object);
    } else {
      rows.push({ top: object.y, objects: [object] });
    }
  }
  return rows.flatMap((row) =>
    row.objects
      .sort((first, second) => first.x - second.x || compareIds(first, second))
      .map((object) => object.id),
  );
}

/**
 * The id after (`direction` 1) or before (-1) `currentId` in `order`, or undefined past either
 * end, where Tab leaves the canvas.
 */
export function nextInTabOrder(
  order: readonly string[],
  currentId: string,
  direction: 1 | -1,
): string | undefined {
  const position = order.indexOf(currentId);
  if (position === -1) {
    return undefined;
  }
  return order[position + direction];
}

function compareIds(first: TabOrderObject, second: TabOrderObject): number {
  if (first.id < second.id) {
    return -1;
  }
  return first.id > second.id ? 1 : 0;
}
