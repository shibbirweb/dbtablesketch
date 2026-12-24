// RenderCache: render data for the subscribed rectangle, patched from `changed` events.
import type { EventPayload, IndexEntry, TableRender } from "@dbtablesketch/core-protocol";
import { afterEach, describe, expect, test } from "vitest";

import { newObjectId, startCoreWorker } from "#lib/core";

import { CoreSession } from "./core-session.svelte.ts";
import { RenderCache } from "./render-cache.svelte.ts";

function table(id: string, x: number, extra: Partial<TableRender> = {}): TableRender {
  return {
    kind: "table",
    id,
    name: id,
    schema_name: null,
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

const rect = { x: -100, y: -100, w: 1000, h: 600 };

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

/** A session on the TypeScript core with 100 tables, 10 by 10, 400 apart; ids by row and column. */
async function sessionWithHundredTables(): Promise<{ session: CoreSession; tableIds: string[][] }> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.create("Large", "postgresql");
  const tableIds = Array.from({ length: 10 }, () =>
    Array.from({ length: 10 }, () => newObjectId()),
  );
  await session.apply(
    "Add tables",
    tableIds.flatMap((rowIds, row) =>
      rowIds.map((tableId, column) => ({
        op: "table.add" as const,
        table: { id: tableId, name: `table_${row}_${column}` },
        position: { x: column * 400, y: row * 400 },
      })),
    ),
  );
  return { session, tableIds };
}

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

  test("PF-01.1 the cache holds only the viewport.set answer for its rectangle, and a change outside it adds nothing", async () => {
    const { session, tableIds } = await sessionWithHundredTables();
    const cache = new RenderCache();
    session.onChange((change) => cache.applyChange(change));
    // Over the first two rows and columns only: 4 of the 100 tables.
    const viewRect = { x: -50, y: -50, w: 800, h: 800 };
    const render = await session.setViewport({ rect: viewRect, zoom: 1, detail: "full" });
    cache.replace(render, viewRect, "full");

    const inView = [tableIds[0]![0]!, tableIds[0]![1]!, tableIds[1]![0]!, tableIds[1]![1]!];
    expect([...cache.objects.keys()].sort()).toEqual([...inView].sort());
    expect(session.counts.tables).toBe(100);

    const objectsBefore = cache.objects;
    await session.apply("Rename table", [
      { op: "table.update", id: tableIds[9]![9]!, set: { name: "far_away" } },
    ]);
    expect(cache.objects).toBe(objectsBefore);
    expect(cache.refreshRequests).toBe(0);

    await session.apply("Rename table", [
      { op: "table.update", id: inView[0]!, set: { name: "in_view" } },
    ]);
    expect([...cache.objects.keys()].sort()).toEqual([...inView].sort());
    expect((cache.objects.get(inView[0]!) as TableRender).name).toBe("in_view");
  });
});
