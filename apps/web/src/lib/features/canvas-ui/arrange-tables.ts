// Arrange several selected tables (SE-10, the design preview's `arrange-tables.ts`): their left
// edges, centers or right edges in line, their tops, middles or bottoms in line, or equal gaps
// between three or more across or down. Pure: boxes in, positions out, rounded to whole units.
export type Alignment = "left" | "center" | "right" | "top" | "middle" | "bottom";
export type DistributeAxis = "horizontal" | "vertical";
export const alignments: readonly Alignment[] = [
  "left",
  "center",
  "right",
  "top",
  "middle",
  "bottom",
];
export const distributeAxes: readonly DistributeAxis[] = ["horizontal", "vertical"];

export type TableBox = { id: string; x: number; y: number; w: number; h: number };
export type TablePosition = { id: string; x: number; y: number };

export function alignedPositions(
  tables: readonly TableBox[],
  alignment: Alignment,
): TablePosition[] {
  if (tables.length === 0) {
    return [];
  }
  const left = Math.min(...tables.map((table) => table.x));
  const right = Math.max(...tables.map((table) => table.x + table.w));
  const top = Math.min(...tables.map((table) => table.y));
  const bottom = Math.max(...tables.map((table) => table.y + table.h));
  return tables.map((table) => {
    const x =
      alignment === "left"
        ? left
        : alignment === "right"
          ? right - table.w
          : alignment === "center"
            ? (left + right) / 2 - table.w / 2
            : table.x;
    const y =
      alignment === "top"
        ? top
        : alignment === "bottom"
          ? bottom - table.h
          : alignment === "middle"
            ? (top + bottom) / 2 - table.h / 2
            : table.y;
    return { id: table.id, x: Math.round(x), y: Math.round(y) };
  });
}

/** Equal gaps between three or more tables, the first and last staying where they are. */
export function distributedPositions(
  tables: readonly TableBox[],
  axis: DistributeAxis,
): TablePosition[] {
  if (tables.length < 3) {
    return [];
  }
  const start = (table: TableBox) => (axis === "horizontal" ? table.x : table.y);
  const size = (table: TableBox) => (axis === "horizontal" ? table.w : table.h);
  const sorted = [...tables].sort((first, second) => start(first) - start(second));
  const first = sorted[0]!;
  const last = sorted.at(-1)!;
  const totalSize = sorted.reduce((total, table) => total + size(table), 0);
  const gap = (start(last) + size(last) - start(first) - totalSize) / (sorted.length - 1);
  let next = start(first);
  return sorted.map((table) => {
    const position =
      axis === "horizontal"
        ? { id: table.id, x: Math.round(next), y: table.y }
        : { id: table.id, x: table.x, y: Math.round(next) };
    next += size(table) + gap;
    return position;
  });
}
