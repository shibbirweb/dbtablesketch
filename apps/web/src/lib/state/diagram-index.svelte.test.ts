// DiagramIndex: the light index patched from `changed`, and the table names it answers for.
import type { EventPayload, IndexEntry } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { DiagramIndex } from "./diagram-index.svelte.ts";

function entry(id: string, name: string, x = 0): IndexEntry {
  return {
    id,
    kind: "table",
    name,
    schema_name: null,
    x,
    y: 0,
    w: 240,
    h: 60,
    group_id: null,
    color: null,
    collapsed: false,
    locked: false,
    column_count: 0,
    keys_h: 0,
  };
}

function change(extra: Partial<EventPayload<"changed">>): EventPayload<"changed"> {
  return {
    revision: 1,
    ids: [],
    upserted: [],
    index: [],
    removed: [],
    schema_changed: false,
    ...extra,
  };
}

describe("DiagramIndex", () => {
  test("GR-10.1 a change listing groups in a new order reorders the groups, and a group's region hugs its tables", () => {
    const index = new DiagramIndex();
    const group = (id: string): IndexEntry => ({ ...entry(id, id), kind: "group" });
    index.applyChange(
      change({
        index: [
          { ...entry("t1", "users", 100), group_id: "g2" },
          group("g1"),
          group("g2"),
          group("g3"),
        ],
      }),
    );
    index.applyChange(change({ index: [group("g3"), group("g1"), group("g2")] }));
    expect(index.groups.map((candidate) => candidate.id)).toEqual(["g3", "g1", "g2"]);
    expect(index.tablesOf("g2").map((table) => table.id)).toEqual(["t1"]);
    // 20 of padding around the table, and the 30 of the header strip above it.
    expect(index.groupRegionOf("g2")).toEqual({ x: 80, y: -50, w: 280, h: 130 });
  });

  test("DB-09.4 a rename is refused for a name taken in the table's own schema only", () => {
    const index = new DiagramIndex();
    index.applyChange(
      change({
        index: [entry("t1", "users"), { ...entry("t2", "people"), schema_name: "core" }],
      }),
    );
    expect(index.hasTableNamed("Users", "t2")).toBe(false);
    index.applyChange(change({ index: [{ ...entry("t2", "people"), schema_name: null }] }));
    expect(index.hasTableNamed("Users", "t2")).toBe(true);
    // A new table's name is free in every schema.
    index.applyChange(change({ index: [{ ...entry("t2", "table_1"), schema_name: "core" }] }));
    expect(index.nextTableName()).toBe("table_2");
  });

  test("patches entries and drops removed ones", () => {
    const index = new DiagramIndex();
    index.applyChange(change({ index: [entry("a", "users"), entry("b", "posts", 400)] }));
    index.applyChange(change({ index: [entry("a", "accounts")], removed: ["b"] }));
    expect(index.tables.map((table) => table.name)).toEqual(["accounts"]);
    expect(index.bounds()).toEqual({ x: 0, y: 0, w: 240, h: 60 });
  });

  test("TB-02.1 TB-12.1 the next table name is the first free table_N", () => {
    const index = new DiagramIndex();
    expect(index.nextTableName()).toBe("table_1");
    index.applyChange(change({ index: [entry("a", "table_1"), entry("b", "TABLE_2")] }));
    expect(index.nextTableName()).toBe("table_3");
  });

  test("TB-03.2 finds a name another table has, ignoring case and the table itself", () => {
    const index = new DiagramIndex();
    index.applyChange(change({ index: [entry("a", "users"), entry("b", "posts")] }));
    expect(index.hasTableNamed("Posts", "a")).toBe(true);
    expect(index.hasTableNamed("users", "a")).toBe(false);
    expect(index.hasTableNamed(" comments ", "a")).toBe(false);
  });
});
