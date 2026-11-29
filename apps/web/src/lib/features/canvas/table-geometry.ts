// Sizes of a table node on the canvas and where its column rows sit, shared by the node and the
// relationship lines so the lines meet the rows exactly.
import type { SampleTable } from "#lib/features/design-preview/sample-schema.ts";

export type Rectangle = { x: number; y: number; width: number; height: number };

export const groupPadding = 20;
export const groupHeaderHeight = 30;

/** A group's region: its tables' bounds plus padding and a header strip for its name. */
export function groupRegion(tables: SampleTable[]): Rectangle | undefined {
  if (tables.length === 0) {
    return undefined;
  }
  const left = Math.min(...tables.map((table) => table.x));
  const top = Math.min(...tables.map((table) => table.y));
  const right = Math.max(...tables.map((table) => table.x + table.width));
  const bottom = Math.max(...tables.map((table) => table.y + tableHeight(table)));
  return {
    x: left - groupPadding,
    y: top - groupPadding - groupHeaderHeight,
    width: right - left + groupPadding * 2,
    height: bottom - top + groupPadding * 2 + groupHeaderHeight,
  };
}

export const tableHeaderHeight = 34;
export const columnRowHeight = 26;

export function tableHeight(table: SampleTable): number {
  return tableHeaderHeight + table.columns.length * columnRowHeight;
}

/** The vertical middle of a column's row, in canvas coordinates. */
export function columnRowMiddle(table: SampleTable, columnId: string): number {
  const rowIndex = Math.max(
    0,
    table.columns.findIndex((column) => column.id === columnId),
  );
  return table.y + tableHeaderHeight + rowIndex * columnRowHeight + columnRowHeight / 2;
}

export type RelationshipPath = {
  path: string;
  /** Where the line meets the many side (the foreign key) and the one side. */
  manyEnd: { x: number; y: number; side: "left" | "right" };
  oneEnd: { x: number; y: number; side: "left" | "right" };
};

/**
 * A right-angle path with rounded corners from the foreign key's row to the referenced row: out
 * of the facing sides, across at the middle, and in.
 */
export function relationshipPath(
  fromTable: SampleTable,
  fromColumnId: string,
  toTable: SampleTable,
  toColumnId: string,
): RelationshipPath {
  const fromY = columnRowMiddle(fromTable, fromColumnId);
  const toY = columnRowMiddle(toTable, toColumnId);
  if (fromTable.id === toTable.id) {
    // A self-reference (`parent_id`) loops out of the right side and back in.
    const edgeX = fromTable.x + fromTable.width;
    const loopX = edgeX + 32;
    return {
      path: `M${edgeX} ${fromY} H${loopX - 8} Q${loopX} ${fromY} ${loopX} ${fromY + 8 * Math.sign(toY - fromY)} V${toY - 8 * Math.sign(toY - fromY)} Q${loopX} ${toY} ${loopX - 8} ${toY} H${edgeX}`,
      manyEnd: { x: edgeX, y: fromY, side: "right" },
      oneEnd: { x: edgeX, y: toY, side: "right" },
    };
  }
  const isTargetToTheRight = toTable.x > fromTable.x + fromTable.width / 2;
  const fromX = isTargetToTheRight ? fromTable.x + fromTable.width : fromTable.x;
  const toX = isTargetToTheRight ? toTable.x : toTable.x + toTable.width;
  const middleX = (fromX + toX) / 2;
  const cornerRadius = Math.min(10, Math.abs(toY - fromY) / 2, Math.abs(middleX - fromX));
  const horizontalDirection = toX > fromX ? 1 : -1;
  const verticalDirection = toY > fromY ? 1 : -1;
  const path =
    Math.abs(toY - fromY) < 1
      ? `M${fromX} ${fromY} H${toX}`
      : [
          `M${fromX} ${fromY}`,
          `H${middleX - cornerRadius * horizontalDirection}`,
          `Q${middleX} ${fromY} ${middleX} ${fromY + cornerRadius * verticalDirection}`,
          `V${toY - cornerRadius * verticalDirection}`,
          `Q${middleX} ${toY} ${middleX + cornerRadius * horizontalDirection} ${toY}`,
          `H${toX}`,
        ].join(" ");
  return {
    path,
    manyEnd: { x: fromX, y: fromY, side: isTargetToTheRight ? "right" : "left" },
    oneEnd: { x: toX, y: toY, side: isTargetToTheRight ? "left" : "right" },
  };
}

/** Crow's foot ("many") at a table edge, opening into the table. */
export function crowsFootPath(end: { x: number; y: number; side: "left" | "right" }): string {
  const outward = end.side === "right" ? 1 : -1;
  const tipX = end.x + 12 * outward;
  return `M${tipX} ${end.y} L${end.x} ${end.y - 6} M${tipX} ${end.y} L${end.x} ${end.y + 6} M${tipX} ${end.y} L${end.x} ${end.y}`;
}

/** A single bar ("one") just outside a table edge. */
export function oneMarkPath(end: { x: number; y: number; side: "left" | "right" }): string {
  const outward = end.side === "right" ? 1 : -1;
  const barX = end.x + 9 * outward;
  return `M${barX} ${end.y - 6} L${barX} ${end.y + 6}`;
}
