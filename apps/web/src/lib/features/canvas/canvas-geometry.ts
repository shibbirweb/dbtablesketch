// The canvas's own geometry (11-ui-architecture.md, Performance rules): every node gets its width,
// height and handles from here, so Svelte Flow can cull a node before mounting it. The core's
// light index uses the same header and row heights (09-core-interface.md, Viewing details).
import type { Detail, TableRender } from "@dbtablesketch/core-protocol";

export const tableHeaderHeight = 34;
export const columnRowHeight = 26;
/** One line of comment text under a header or a row when comments are shown (CO-12.3). */
export const commentLineHeight = 18;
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

/** Width of one character of the canvas's 12 px monospace text. */
const characterWidth = 7.25;
/** Row padding, key icon and the gaps between icon, name and type. */
const rowChrome = 12 + 14 + 8 + 8 + 12;
/** Header padding and room for the comment icon. */
const headerChrome = 12 + 12 + 20;
export const smallestTableWidth = 120;

/**
 * The narrowest a table may be: the space its longest column name and type need, and its name
 * (TB-11.2). Needs the full level of detail, which lists every column.
 */
export function minimumTableWidth(table: Pick<TableRender, "name" | "columns">): number {
  let widest = headerChrome + table.name.length * characterWidth;
  for (const column of table.columns) {
    const nullableMark = column.nullable ? 1 : 0;
    const textLength = column.name.length + column.type.length + nullableMark;
    widest = Math.max(widest, rowChrome + textLength * characterWidth);
  }
  return Math.max(smallestTableWidth, Math.ceil(widest));
}

export function snapToStep(value: number): number {
  return Math.round(value / snapStep) * snapStep;
}
