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
  /** The middle of the movable segment: where its grip and toolbar sit (RL-09.2). */
  middle: { x: number; y: number };
};

/** A corner of radius `radius` turning from horizontal travel into vertical travel, or back. */
function roundedElbow(
  fromX: number,
  fromY: number,
  middleX: number,
  toX: number,
  toY: number,
): string {
  const firstDirection = Math.sign(middleX - fromX) || 1;
  const secondDirection = Math.sign(toX - middleX) || 1;
  const verticalDirection = toY > fromY ? 1 : -1;
  const radius = Math.min(
    10,
    Math.abs(toY - fromY) / 2,
    Math.abs(middleX - fromX),
    Math.abs(toX - middleX),
  );
  return [
    `M${fromX} ${fromY}`,
    `H${middleX - radius * firstDirection}`,
    `Q${middleX} ${fromY} ${middleX} ${fromY + radius * verticalDirection}`,
    `V${toY - radius * verticalDirection}`,
    `Q${middleX} ${toY} ${middleX + radius * secondDirection} ${toY}`,
    `H${toX}`,
  ].join(" ");
}

/**
 * A right-angle path with rounded corners from the foreign key's row to the referenced row: out
 * of the facing sides, across at the middle, and in. `bendOffset` moves the middle segment
 * sideways from where it would be (RL-09.2), so the line still follows its tables.
 */
export function relationshipPath(
  fromTable: SampleTable,
  fromColumnId: string,
  toTable: SampleTable,
  toColumnId: string,
  bendOffset = 0,
): RelationshipPath {
  const fromY = columnRowMiddle(fromTable, fromColumnId);
  const toY = columnRowMiddle(toTable, toColumnId);
  if (fromTable.id === toTable.id) {
    // A self-reference (`parent_id`) loops out of the right side and back in.
    const edgeX = fromTable.x + fromTable.width;
    const loopX = Math.max(edgeX + 16, edgeX + 32 + bendOffset);
    return {
      path: roundedElbow(edgeX, fromY, loopX, edgeX, toY),
      manyEnd: { x: edgeX, y: fromY, side: "right" },
      oneEnd: { x: edgeX, y: toY, side: "right" },
      middle: { x: loopX, y: (fromY + toY) / 2 },
    };
  }
  const isTargetToTheRight = toTable.x > fromTable.x + fromTable.width / 2;
  const fromX = isTargetToTheRight ? fromTable.x + fromTable.width : fromTable.x;
  const toX = isTargetToTheRight ? toTable.x : toTable.x + toTable.width;
  const middleX = (fromX + toX) / 2 + bendOffset;
  const path =
    Math.abs(toY - fromY) < 1 && bendOffset === 0
      ? `M${fromX} ${fromY} H${toX}`
      : roundedElbow(fromX, fromY, middleX, toX, toY);
  return {
    path,
    manyEnd: { x: fromX, y: fromY, side: isTargetToTheRight ? "right" : "left" },
    oneEnd: { x: toX, y: toY, side: isTargetToTheRight ? "left" : "right" },
    middle: { x: middleX, y: (fromY + toY) / 2 },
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
