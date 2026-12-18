// The canvas's own geometry (11-ui-architecture.md, Performance rules): every node gets its width,
// height and handles from here, so Svelte Flow can cull a node before mounting it. The core's
// light index uses the same header and row heights (09-core-interface.md, Viewing details).
import type { Detail, TableRender } from "@dbtablesketch/core-protocol";

import {
  columnRowHeight,
  commentLineHeight,
  tableHeaderHeight,
} from "#lib/features/canvas-ui/table-geometry.ts";

export { columnRowHeight, commentLineHeight, tableHeaderHeight };
export const handleSize = 8;
/** Moves and sizes snap to this step when snapping is on (CV-14). */
export const snapStep = 12;

/** Level of detail cut-offs, confirmed by SPIKE-01 (D11): full above 50%, keys from 25%. */
export const fullDetailZoom = 0.5;
export const keysDetailZoom = 0.25;

/**
 * Below this zoom a resting connection dot (see-through until its table is hovered, selected or
 * a line is drawn) is not painted (CV-25.4): with many full tables in view each see-through dot
 * added paint and layer work to every frame a pan mounts tables. From this zoom up few tables are
 * in view, and the dots stay painted see-through as on the design preview, whose 50% and 100%
 * comparisons rasterize the rows' text alike only then (CV-19.4, the canvas-lines-and-detail
 * plan's measurements.md T4 to T6).
 */
export const restingDotsUnpaintedBelowZoom = fullDetailZoom;

/**
 * The level of detail drawn at this zoom. Only Optimized view uses the levels (CV-25.3); with it
 * off every table keeps every row at every zoom (CV-25.2).
 */
export function detailForZoom(zoom: number, isOptimizedViewOn: boolean): Detail {
  if (!isOptimizedViewOn || zoom >= fullDetailZoom) {
    return "full";
  }
  return zoom >= keysDetailZoom ? "keys" : "compact";
}

/**
 * Below this zoom, with at least `rectanglesDrawingFromTablesInView` tables in view, tables are
 * drawn as rectangles on one canvas (PF-01.6, measured in the low zoom plan). The same numbers
 * are in `performance-budgets.json` under `canvas`.
 */
export const rectanglesDrawingBelowZoom = 0.15;
export const rectanglesDrawingFromTablesInView = 500;

/** Whether the tables are drawn as rectangles; only with Optimized view on (CV-25.2, CV-25.3). */
export function isRectanglesDrawing(
  zoom: number,
  tablesInView: number,
  isOptimizedViewOn: boolean,
): boolean {
  return (
    isOptimizedViewOn &&
    zoom < rectanglesDrawingBelowZoom &&
    tablesInView >= rectanglesDrawingFromTablesInView
  );
}

/**
 * Below 25% (the name-only level) a line keeps its ends (crow's foot marks or labels) and its
 * label, as the design preview's Table names only draws them (PF-01.2, D8), while the canvas
 * builds fewer lines than this around the view; from this many they are drawn without them, as
 * the tables become rectangles from 500 in view (PF-01.6), since every end is two to four more
 * shapes per line to mount while a large view pans (PF-01.5). The same number is in
 * `performance-budgets.json` under `canvas`.
 */
export const lineEndsLeftOutFromLinesDrawn = 500;

/** Whether lines are drawn with their ends and labels at this level and line count. */
export function areLineEndsDrawn(detail: Detail, linesDrawn: number): boolean {
  return detail !== "compact" || linesDrawn < lineEndsLeftOutFromLinesDrawn;
}

/** A table's box in diagram units, as the light index holds it. */
type TableBox = { x: number; y: number; w: number; h: number };
/** The view as Svelte Flow holds it (offset in screen pixels, zoom) and its size on screen. */
type ViewOnScreen = { x: number; y: number; zoom: number; width: number; height: number };

/**
 * How many tables meet the view, as Svelte Flow counts the nodes it mounts (partly shown ones
 * too): one pass over the light index, no DOM (PF-01.6).
 */
export function countTablesInView(tables: readonly TableBox[], view: ViewOnScreen): number {
  if (view.width <= 0 || view.height <= 0 || view.zoom <= 0) {
    return 0;
  }
  const left = -view.x / view.zoom;
  const top = -view.y / view.zoom;
  const right = left + view.width / view.zoom;
  const bottom = top + view.height / view.zoom;
  let count = 0;
  for (const table of tables) {
    if (
      table.x <= right &&
      table.x + table.w >= left &&
      table.y <= bottom &&
      table.y + table.h >= top
    ) {
      count += 1;
    }
  }
  return count;
}

/**
 * The drawn height: the core's `h`, which is the header only when collapsed, otherwise the header
 * and one row per column (at least one), plus a line per comment while comments are shown
 * (CO-12.3), whatever the level of detail, so a table keeps its size when the level changes.
 */
export function tableHeight(table: Pick<TableRender, "h">): number {
  return table.h;
}

/**
 * The middle of each drawn row, from the table's top, in row order. Shown comments (at the full
 * level) add a line under the header and under each row that has one, so the handles, and the
 * lines that end on them, follow the rows down (CO-12.3).
 */
export function columnRowMiddles(
  table: Pick<TableRender, "columns" | "comment">,
  areCommentsDrawn: boolean,
): number[] {
  let top = tableHeaderHeight + (areCommentsDrawn && table.comment ? commentLineHeight : 0);
  return table.columns.map((column) => {
    const middle = top + columnRowHeight / 2;
    top += columnRowHeight + (areCommentsDrawn && column.comment ? commentLineHeight : 0);
    return middle;
  });
}

export function snapToStep(value: number): number {
  return Math.round(value / snapStep) * snapStep;
}

/**
 * Where the blueprint grid starts on screen (CV-02.3), rounded to whole device pixels: the
 * anchor (a point on the board) at the view's zoom and offset, one pixel up and left so a line
 * falls on the anchor. The design preview's grid scrolls with its board, so its lines always sit
 * on whole pixels; a grid at a part pixel would draw every line blurred over two and cost the
 * browser several times more to draw again on every pan frame (PF-01.5).
 */
export function gridOffsetOnScreen(
  anchor: number,
  zoom: number,
  viewOffset: number,
  devicePixelRatio = 1,
): number {
  const pixelRatio = devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.round((anchor * zoom + viewOffset) * pixelRatio) / pixelRatio - 1;
}

/** The blueprint grid's repeat on screen: a stronger line every 120 px, a fine one every 24. */
export const gridCellSize = 120;

/**
 * How far the grid layer moves right or down within one cell (PF-01.5): the grid's offset on
 * screen modulo a cell, from 0 up to a cell, on whole device pixels. The grid is its own layer one
 * cell larger than the view, so moving it this far draws the same lines as a background at the
 * offset, and the browser only moves the layer on a pan frame instead of painting the canvas.
 */
export function gridShiftWithinCell(offsetOnScreen: number, devicePixelRatio = 1): number {
  const pixelRatio = devicePixelRatio > 0 ? devicePixelRatio : 1;
  const shift = ((offsetOnScreen % gridCellSize) + gridCellSize) % gridCellSize;
  return (Math.round(shift * pixelRatio) / pixelRatio) % gridCellSize;
}
