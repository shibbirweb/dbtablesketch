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

export function detailForZoom(zoom: number): Detail {
  if (zoom >= fullDetailZoom) {
    return "full";
  }
  return zoom >= keysDetailZoom ? "keys" : "compact";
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
