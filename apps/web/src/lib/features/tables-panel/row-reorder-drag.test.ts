// Reordering rows by drag in the Tables list: where a dragged row lands, how it stays inside its
// list, how the other rows move aside (CO-13.3), and the same for the index section, which also
// maps a place in the section to a place in the table's indexes (IX-03.1).
import type { Column, Index, Table } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { indexLabel, indexMoveTarget, listedIndexes } from "./index-section.ts";
import {
  clampedOffset,
  openSlot,
  rowShifts,
  targetIndexFor,
  type RowBounds,
} from "./row-reorder-drag.svelte.ts";

/** Three rows of 32 pixels with a 4 pixel gap: title, id, user_id. */
const rows: RowBounds[] = [
  { top: 0, bottom: 32 },
  { top: 36, bottom: 68 },
  { top: 72, bottom: 104 },
];

describe("dragging a row", () => {
  test("CO-13.3 the dragged row stays inside its own list", () => {
    // Dragged far up or down, it stops at the list's first and last place.
    expect(clampedOffset(rows, 1, -500)).toBe(-36);
    expect(clampedOffset(rows, 1, 500)).toBe(36);
    expect(clampedOffset(rows, 0, -10)).toBe(0);
    expect(clampedOffset(rows, 2, 10)).toBe(0);
    expect(clampedOffset(rows, 1, 12)).toBe(12);
  });

  test("CO-13.3 a row moves past another once its edge passes that row's middle", () => {
    expect(targetIndexFor(rows, 1, 0)).toBe(1);
    expect(targetIndexFor(rows, 1, -19)).toBe(1);
    expect(targetIndexFor(rows, 1, -21)).toBe(0);
    expect(targetIndexFor(rows, 1, 19)).toBe(1);
    expect(targetIndexFor(rows, 1, 21)).toBe(2);
    expect(targetIndexFor(rows, 0, 40)).toBe(1);
    // Clamped at the list's edges, the first and last places are reached.
    expect(targetIndexFor(rows, 0, clampedOffset(rows, 0, 500))).toBe(2);
    expect(targetIndexFor(rows, 2, clampedOffset(rows, 2, -500))).toBe(0);
  });

  test("CO-13.3 the rows between the old and the new place move one slot aside, leaving no gap", () => {
    // id (1) dragged to the top: title moves down by one slot (32 + 4).
    expect(rowShifts(rows, 1, 0)).toEqual([36, 0, 0]);
    // title (0) dragged to the bottom: id and user_id move up into its place.
    expect(rowShifts(rows, 0, 2)).toEqual([0, -36, -36]);
    // Not moved yet: nothing shifts.
    expect(rowShifts(rows, 1, 1)).toEqual([0, 0, 0]);
    // The open slot is where the row lands, its own height.
    expect(openSlot(rows, 1, 0)).toEqual({ top: 0, height: 32 });
    expect(openSlot(rows, 0, 2)).toEqual({ top: 72, height: 32 });
    // After the shifts, every row and the slot tile the list with no gap.
    const shifts = rowShifts(rows, 0, 2);
    const shiftedTops = rows.map((row, index) => row.top + shifts[index]!).slice(1);
    expect([...shiftedTops, openSlot(rows, 0, 2).top]).toEqual([0, 36, 72]);
  });
});

function column(id: string, extra: Partial<Column> = {}): Column {
  return {
    id,
    name: id,
    type: { name: "bigint", params: [], array_dims: 0 },
    nullable: false,
    primary_key: false,
    unique: false,
    auto_increment: false,
    identity: null,
    unsigned: false,
    default: null,
    checks: [],
    comment: "",
    ...extra,
  };
}

function index(id: string, kind: Index["kind"], columnIds: string[]): Index {
  return {
    id,
    name: null,
    kind,
    method: null,
    parts: columnIds.map((columnId) => ({ column_id: columnId, order: "asc" as const })),
    comment: "",
  };
}

const orders: Table = {
  id: "orders",
  schema_id: null,
  name: "orders",
  alias: null,
  comment: "",
  color: null,
  group_id: null,
  columns: [column("id", { primary_key: true }), column("user_id"), column("placed_at")],
  indexes: [
    index("by-user", "index", ["user_id"]),
    index("user-placed", "index", ["user_id", "placed_at"]),
    index("unique-pair", "unique", ["id", "user_id"]),
  ],
  checks: [],
  records: null,
};

describe("the index section", () => {
  test("IX-03.1 the section lists composite indexes, not a column's own Index key type", () => {
    expect(listedIndexes(orders).map((listed) => listed.id)).toEqual([
      "user-placed",
      "unique-pair",
    ]);
    expect(listedIndexes({ ...orders, indexes: [orders.indexes[0]!] })).toEqual([]);
    expect(indexLabel(orders, orders.indexes[1]!)).toBe("orders_user_id_placed_at_index");
  });

  test("IX-03.1 a place in the section maps to the place among the table's indexes", () => {
    // unique-pair dragged above user-placed lands where user-placed is: 1 in table.indexes.
    expect(indexMoveTarget(orders, 0)).toBe(1);
    expect(indexMoveTarget(orders, 1)).toBe(2);
    // The same drag math moves the rows of the section aside.
    const sectionRows: RowBounds[] = [
      { top: 0, bottom: 60 },
      { top: 66, bottom: 126 },
    ];
    expect(targetIndexFor(sectionRows, 1, clampedOffset(sectionRows, 1, -100))).toBe(0);
    expect(rowShifts(sectionRows, 1, 0)).toEqual([66, 0]);
  });
});
