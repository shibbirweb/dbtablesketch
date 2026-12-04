// RenderCache: render data for the subscribed rectangle, patched from `changed` events.
import type { EventPayload, IndexEntry, TableRender } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { RenderCache } from "./render-cache.svelte.ts";

function table(id: string, x: number, extra: Partial<TableRender> = {}): TableRender {
  return {
    kind: "table",
    id,
    name: id,
    color: null,
    x,
    y: 0,
    w: 240,
    h: 60,
    collapsed: false,
    locked: false,
    column_count: 1,
    relationship_count: 0,
    has_comment: false,
    comment: "",
    group_id: null,
    columns: [],
    indexes: [],
    ...extra,
  };
}

function entry(id: string, x: number): IndexEntry {
  return {
    id,
    kind: "table",
    name: id,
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

const rect = { x: -100, y: -100, w: 1000, h: 600 };

describe("RenderCache", () => {
  test("upserts and removes what a change names", () => {
    const cache = new RenderCache();
    cache.replace([table("users", 0), table("posts", 300)], rect, "full");
    cache.applyChange(
      change({ upserted: [table("users", 0, { name: "accounts" })], removed: ["posts"] }),
    );
    expect([...cache.objects.keys()]).toEqual(["users"]);
    expect((cache.objects.get("users") as TableRender).name).toBe("accounts");
  });

  test("a stub never replaces a table's full render data", () => {
    const cache = new RenderCache();
    cache.replace([table("users", 0)], rect, "full");
    cache.applyChange(change({ upserted: [table("users", 0, { stub: true })] }));
    expect((cache.objects.get("users") as TableRender).stub).toBeUndefined();
  });

  test("asks for the rectangle again when a table leaves it or a stub comes into it", () => {
    const cache = new RenderCache();
    cache.replace([table("users", 0), table("far", 5000, { stub: true })], rect, "full");
    cache.applyChange(change({ index: [entry("users", 100)] }));
    expect(cache.refreshRequests).toBe(0);
    cache.applyChange(change({ index: [entry("users", 4000)] }));
    expect(cache.refreshRequests).toBe(1);
    cache.applyChange(change({ index: [entry("far", 200)] }));
    expect(cache.refreshRequests).toBe(2);
  });
});
