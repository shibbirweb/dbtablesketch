// A table's width rules (TB-11, the design preview's `table-geometry.ts`): the narrowest it can be
// made (its whole name, at least 120), the width that fits every row (double-clicking a corner,
// TB-11.4), and the width a resize gesture gives. Pure, shared by both canvases.

export type WidthTable = {
  name: string;
  /** The schema shown before the name (DB-09.3). */
  schemaName?: string | null;
  comment: string;
  columns: readonly {
    name: string;
    type: string;
    isNullable: boolean;
    comment: string;
    /** Whether the row shows the AI badge (CO-04.3). */
    isAutoIncrement?: boolean;
    /** Whether the row shows the `=` badge (CO-04.3). */
    hasDefault?: boolean;
    /** Whether the row shows the CK badge (CO-20.3). */
    hasCheck?: boolean;
  }[];
};

/** The width of one character of the canvas's 12px monospace text. */
const characterWidth = 7.25;
/** The narrowest a table can be made, whatever its name. */
export const tableMinimumWidth = 120;

/**
 * The narrowest width that still shows the table's whole name in its header (TB-11.4). The schema
 * before it does not count: it is cut before the name is.
 */
export function tableMinimumWidthFor(table: Pick<WidthTable, "name" | "comment">): number {
  const headerPadding = 24;
  const commentIconWidth = table.comment ? 20 : 0;
  return Math.max(
    tableMinimumWidth,
    Math.ceil(headerPadding + table.name.length * characterWidth + commentIconWidth),
  );
}

/** The AI badge (9px text, 4px padding on each side) and the row's 8px gap before it. */
const autoIncrementBadgeAndGap = 26;
/** The `=` badge and the row's 8px gap before it. */
const defaultBadgeAndGap = 22;
/** The CK badge and the row's 8px gap before it. */
const checkBadgeAndGap = 30;

/** The schema and its dot before the name. */
function schemaPrefixWidth({ schemaName }: WidthTable): number {
  return schemaName ? (schemaName.length + 1) * characterWidth : 0;
}

/**
 * The width that fits the name with its schema and every column's name, badges and type on one line (TB-11.4),
 * so a fitted table never cuts a column's name.
 */
export function tableContentWidth(table: WidthTable): number {
  const rowPadding = 24;
  const keyIconAndGap = 22;
  const gapBeforeType = 16;
  const widestRow = Math.max(
    0,
    ...table.columns.map(
      (column) =>
        rowPadding +
        keyIconAndGap +
        column.name.length * characterWidth +
        (column.comment ? 20 : 0) +
        (column.isAutoIncrement ? autoIncrementBadgeAndGap : 0) +
        (column.hasDefault ? defaultBadgeAndGap : 0) +
        (column.hasCheck ? checkBadgeAndGap : 0) +
        gapBeforeType +
        (column.type.length + (column.isNullable ? 1 : 0)) * characterWidth,
    ),
  );
  const headerPadding = 24;
  const commentIconWidth = table.comment ? 20 : 0;
  const headerWidth =
    headerPadding +
    schemaPrefixWidth(table) +
    table.name.length * characterWidth +
    commentIconWidth;
  return Math.ceil(Math.max(tableMinimumWidth, headerWidth, widestRow) / 4) * 4;
}

export type ResizeEdge = "left" | "right";

/**
 * The box a width resize gives (TB-11.3): from the right edge the width follows the pointer;
 * from the left the left edge moves and the right edge stays. Never below `minimumWidth`, and
 * snapped by `snap` (the grid when snapping is on).
 */
export function resizedBox(
  start: { x: number; width: number },
  edge: ResizeEdge,
  deltaX: number,
  minimumWidth: number,
  snap: (value: number) => number,
): { x: number; width: number } {
  const right = start.x + start.width;
  if (edge === "right") {
    return { x: start.x, width: Math.max(minimumWidth, snap(right + deltaX) - start.x) };
  }
  const x = Math.min(snap(start.x + deltaX), right - minimumWidth);
  return { x, width: right - x };
}
