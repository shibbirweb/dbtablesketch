import type { IndexEntry } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import {
  buildListRows,
  estimatedRowHeights,
  groupRowOf,
  middleRows,
  rowAt,
  rowOffsets,
  visibleRows,
} from "./table-list-rows.ts";

function entry(id: string, kind: "table" | "group", groupId: string | null = null): IndexEntry {
  return {
    id,
    kind,
    name: id,
    schema_name: null,
    x: 0,
    y: 0,
    w: 240,
    h: 100,
    group_id: groupId,
    color: null,
    collapsed: false,
    locked: false,
    column_count: 3,
    keys_h: 0,
  };
}

const groups = [entry("sales", "group"), entry("empty", "group"), entry("catalog", "group")];
const tables = [
  entry("orders", "table", "sales"),
  entry("products", "table", "catalog"),
  entry("users", "table"),
  entry("order_items", "table", "sales"),
];

describe("the Tables list's rows", () => {
  test("GR-10.1 folders follow the order of groups, each with its tables in order, then the tables in no group; a group with no tables has no folder", () => {
    const rows = buildListRows(groups, tables, null, new Set());
    expect(rows.map((row) => row.key)).toEqual([
      "group:sales",
      "orders",
      "order_items",
      "group:catalog",
      "products",
      "users",
    ]);
    expect(rows.filter((row) => row.kind === "group").map((row) => row.folderIndex)).toEqual([
      0, 1,
    ]);
  });

  test("TB-10.2 a closed folder lists no tables; a search lists matching tables with every folder open", () => {
    const closed = buildListRows(groups, tables, null, new Set(["sales"]));
    expect(closed.map((row) => row.key)).toEqual([
      "group:sales",
      "group:catalog",
      "products",
      "users",
    ]);
    const searched = buildListRows(groups, tables, new Set(["order_items"]), new Set(["sales"]));
    expect(searched.map((row) => row.key)).toEqual(["group:sales", "order_items"]);
  });

  test("PF-01.3 with 5,000 tables the list draws fewer than 100 rows at any scroll position", () => {
    const manyGroups = Array.from({ length: 50 }, (_unused, position) =>
      entry(`group_${position}`, "group"),
    );
    const manyTables = Array.from({ length: 5000 }, (_unused, position) =>
      entry(`table_${position}`, "table", position % 3 === 0 ? null : `group_${position % 50}`),
    );
    const rows = buildListRows(manyGroups, manyTables, null, new Set());
    expect(rows).toHaveLength(5050);
    const offsets = rowOffsets(rows, (row) => estimatedRowHeights[row.kind]);
    const total = offsets.at(-1)!;
    for (const scrollTop of [0, total / 3, total / 2, total - 900]) {
      const { start, end } = visibleRows(offsets, scrollTop, 900, 8);
      expect(end - start).toBeLessThan(100);
      // The rows drawn cover the view.
      expect(offsets[start]!).toBeLessThanOrEqual(scrollTop);
      expect(offsets[end]!).toBeGreaterThanOrEqual(Math.min(total, scrollTop + 900));
    }
  });

  test("CM-03.6 a list that went far away draws the middle of its window first, then all of it", () => {
    const range = { start: 100, end: 130 };
    expect(middleRows(range, 8)).toEqual({ start: 111, end: 119 });
    expect(middleRows(range, 16)).toEqual({ start: 107, end: 123 });
    expect(middleRows(range, 30)).toEqual(range);
    expect(middleRows(range, Infinity)).toEqual(range);
  });

  test("PF-01.3 a row is found by its distance from the top, and a table row knows its folder's header", () => {
    const rows = buildListRows(groups, tables, null, new Set());
    const offsets = rowOffsets(rows, () => 10);
    expect(rowAt(offsets, 0)).toBe(0);
    expect(rowAt(offsets, 25)).toBe(2);
    expect(rowAt(offsets, 10_000)).toBe(rows.length - 1);
    expect(groupRowOf(rows, 2)).toBe(0);
    expect(groupRowOf(rows, 4)).toBe(3);
    // A table in no group has no folder.
    expect(groupRowOf(rows, 5)).toBeNull();
  });
});
