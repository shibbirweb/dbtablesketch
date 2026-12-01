// Align and distribute several selected tables (feature 18): their left edges, centers or right
// edges in line, their tops, middles or bottoms in line, or equal gaps between them across or
// down. Pure: tables and their heights in, positions out.
import type { SampleTable } from "./sample-schema.ts";

export type Alignment = "left" | "center" | "right" | "top" | "middle" | "bottom";
export type DistributeAxis = "horizontal" | "vertical";

type Box = { id: string; x: number; y: number; width: number; height: number };

function boxesOf(tables: SampleTable[], heightOf: (table: SampleTable) => number): Box[] {
  return tables.map((table) => ({
    id: table.id,
    x: table.x,
    y: table.y,
    width: table.width,
    height: heightOf(table),
  }));
}

export function alignedPositions(
  tables: SampleTable[],
  alignment: Alignment,
  heightOf: (table: SampleTable) => number,
): Record<string, { x: number; y: number }> {
  const boxes = boxesOf(tables, heightOf);
  const left = Math.min(...boxes.map((box) => box.x));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const top = Math.min(...boxes.map((box) => box.y));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  const positions: Record<string, { x: number; y: number }> = {};
  for (const box of boxes) {
    const x =
      alignment === "left"
        ? left
        : alignment === "right"
          ? right - box.width
          : alignment === "center"
            ? (left + right) / 2 - box.width / 2
            : box.x;
    const y =
      alignment === "top"
        ? top
        : alignment === "bottom"
          ? bottom - box.height
          : alignment === "middle"
            ? (top + bottom) / 2 - box.height / 2
            : box.y;
    positions[box.id] = { x, y };
  }
  return positions;
}

/** Equal gaps between the tables, the first and last staying where they are. */
export function distributedPositions(
  tables: SampleTable[],
  axis: DistributeAxis,
  heightOf: (table: SampleTable) => number,
): Record<string, { x: number; y: number }> {
  const boxes = boxesOf(tables, heightOf);
  const start = (box: Box) => (axis === "horizontal" ? box.x : box.y);
  const size = (box: Box) => (axis === "horizontal" ? box.width : box.height);
  const sorted = [...boxes].sort((first, second) => start(first) - start(second));
  const first = sorted[0];
  const last = sorted.at(-1);
  const positions: Record<string, { x: number; y: number }> = {};
  if (!first || !last || sorted.length < 3) {
    return positions;
  }
  const totalSize = sorted.reduce((total, box) => total + size(box), 0);
  const gap = (start(last) + size(last) - start(first) - totalSize) / (sorted.length - 1);
  let next = start(first);
  for (const box of sorted) {
    positions[box.id] = axis === "horizontal" ? { x: next, y: box.y } : { x: box.x, y: next };
    next += size(box) + gap;
  }
  return positions;
}
