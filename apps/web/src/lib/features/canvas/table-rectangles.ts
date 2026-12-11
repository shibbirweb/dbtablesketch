// The rectangles drawing (PF-01.6, D11): below the name-only cut-off with many tables in view,
// tables are plain colored rectangles on one <canvas>. Pure geometry, so it is tested without a browser.
import type { Id, IndexEntry } from "@dbtablesketch/core-protocol";

import { tableHeaderHeight } from "#lib/features/canvas-ui/table-geometry.ts";

export type RectangleTable = { id: Id; x: number; y: number; w: number; h: number; color: string };
export type ScreenView = { x: number; y: number; zoom: number; width: number; height: number };
export type ScreenRectangle = { x: number; y: number; width: number; height: number };
export type RectangleLine = { fromTableId: Id; toTableId: Id };
export type LineEnds = { fromX: number; fromY: number; toX: number; toY: number };

/** The smallest a rectangle is drawn, in CSS pixels, so a far-out table never disappears. */
const smallestScreenSize = 1;

/**
 * A table's rectangle in diagram coordinates. Rectangles are drawn only below 15%, always at the
 * name-only level, where every table is its header card (PF-01.2, D3, D6 of the large diagram
 * plan), so each rectangle is the header's box and crossing 15% keeps the same shapes.
 */
export function nameOnlyRectangle(
  entry: Pick<IndexEntry, "id" | "x" | "y" | "w">,
  color: string,
): RectangleTable {
  return { id: entry.id, x: entry.x, y: entry.y, w: entry.w, h: tableHeaderHeight, color };
}

/** The tables whose rectangle meets the view, in index order. */
export function tablesInView(
  tables: readonly RectangleTable[],
  view: ScreenView,
): RectangleTable[] {
  const visibleTables: RectangleTable[] = [];
  for (const table of tables) {
    const rectangle = screenRectangle(table, view);
    if (
      rectangle.x < view.width &&
      rectangle.y < view.height &&
      rectangle.x + rectangle.width > 0 &&
      rectangle.y + rectangle.height > 0
    ) {
      visibleTables.push(table);
    }
  }
  return visibleTables;
}

/** A table's rectangle on screen, in CSS pixels, at least 1 px wide and high. */
export function screenRectangle(table: RectangleTable, view: ScreenView): ScreenRectangle {
  return {
    x: table.x * view.zoom + view.x,
    y: table.y * view.zoom + view.y,
    width: Math.max(smallestScreenSize, table.w * view.zoom),
    height: Math.max(smallestScreenSize, table.h * view.zoom),
  };
}

/** The table under a screen point, the last drawn (topmost) first, or null. */
export function tableAtPoint(
  tables: readonly RectangleTable[],
  view: ScreenView,
  screenX: number,
  screenY: number,
): Id | null {
  for (let index = tables.length - 1; index >= 0; index -= 1) {
    const table = tables[index];
    if (!table) {
      continue;
    }
    const rectangle = screenRectangle(table, view);
    if (
      screenX >= rectangle.x &&
      screenX <= rectangle.x + rectangle.width &&
      screenY >= rectangle.y &&
      screenY <= rectangle.y + rectangle.height
    ) {
      return table.id;
    }
  }
  return null;
}

/** A line's ends: the two tables' centres on screen, or null when one table is unknown. */
export function lineEnds(
  line: RectangleLine,
  tablesById: ReadonlyMap<Id, RectangleTable>,
  view: ScreenView,
): LineEnds | null {
  const fromTable = tablesById.get(line.fromTableId);
  const toTable = tablesById.get(line.toTableId);
  if (!fromTable || !toTable) {
    return null;
  }
  return {
    fromX: (fromTable.x + fromTable.w / 2) * view.zoom + view.x,
    fromY: (fromTable.y + fromTable.h / 2) * view.zoom + view.y,
    toX: (toTable.x + toTable.w / 2) * view.zoom + view.x,
    toY: (toTable.y + toTable.h / 2) * view.zoom + view.y,
  };
}
