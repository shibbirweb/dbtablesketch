// DiagramIndex: the light index patched from `changed`, and the table names it answers for.
import type { EventPayload, IndexEntry } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { DiagramIndex } from "./diagram-index.svelte.ts";

function entry(id: string, name: string, x = 0): IndexEntry {
  return {
    id,
    kind: "table",
    name,
    x,
    y: 0,
    w: 240,
    h: 60,
    group_id: null,
    color: null,
    collapsed: false,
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
