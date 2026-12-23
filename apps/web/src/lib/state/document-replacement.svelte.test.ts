// What the editor knows after a restored version replaced the document (`document.replace`,
// VH-04.2): the session, the light index, the render cache, the panels' tables, the named enums
// and the type catalog follow the core's `changed` event, wired as diagram-editor.svelte does.
import { afterEach, expect, test } from "vitest";
import type { EventPayload, IndexEntry, RenderData } from "@dbtablesketch/core-protocol";

import mysqlShopText from "../../../../../packages/core-protocol/fixtures/online-shop/mysql.dbts.json?raw";
import postgresqlShopText from "../../../../../packages/core-protocol/fixtures/online-shop/postgresql.dbts.json?raw";
import { startCoreWorker } from "#lib/core";

import { CoreSession } from "./core-session.svelte.ts";
import { DiagramEnums } from "./diagram-enums.svelte.ts";
import { DiagramIndex } from "./diagram-index.svelte.ts";
import { RenderCache } from "./render-cache.svelte.ts";
import { TableDetails } from "./table-details.svelte.ts";
import { TypeCatalogState } from "./type-catalog.svelte.ts";

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

const everywhere = { x: -100_000, y: -100_000, w: 200_000, h: 200_000 };

/** The open online shop on PostgreSQL with everything the editor keeps about it. */
async function openEditorState() {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  const index = new DiagramIndex();
  const renderCache = new RenderCache();
  const details = new TableDetails(session);
  const namedEnums = new DiagramEnums(session);
  const catalog = new TypeCatalogState();
  session.onChange((change) => {
    index.applyChange(change);
    renderCache.applyChange(change);
    details.applyChange(change);
    namedEnums.applyChange(change);
  });
  await session.open(new TextEncoder().encode(postgresqlShopText).buffer as ArrayBuffer);
  await index.load(session);
  await namedEnums.load();
  await catalog.load(session, "postgresql");
  const view = { rect: everywhere, zoom: 1, detail: "full" as const };
  renderCache.replace(await session.setViewport(view), everywhere, "full");
  return { session, index, renderCache, details, namedEnums, catalog, view };
}

/** The MySQL shop as a version with its own name, settings and order of tables. */
function mysqlVersion() {
  const version = JSON.parse(mysqlShopText);
  version.name = "Shop on MySQL";
  version.settings.relationship_style = "crows_foot";
  version.settings.comments_collapsed = true;
  version.settings.autosave_seconds = 45;
  version.schema.tables.reverse();
  version.schema.notes = version.schema.notes.slice(1);
  version.schema.tables[0].name = "renamed_table";
  return version;
}

test("VH-04.2 after a replacement, and its undo, everything the editor keeps is what the core has", async () => {
  const { session, index, renderCache, details, namedEnums, catalog, view } =
    await openEditorState();
  const version = mysqlVersion();
  const renamedId: string = version.schema.tables[0].id;
  details.table(renamedId);
  await details.whenFetched(renamedId);
  expect(namedEnums.enums).toHaveLength(3);

  async function expectSameAsCore() {
    await details.whenFetched(renamedId);
    await namedEnums.whenLoaded();
    expect([...index.entries.values()]).toEqual(await session.objectIndex());
    expect(namedEnums.enums).toEqual(await session.namedEnums());
    expect(await session.objectDetail(renamedId)).toEqual({
      kind: "table",
      table: details.table(renamedId),
    });
    const drawn = new Map((await session.setViewport(view)).map((data) => [data.id, data]));
    expect(new Map(renderCache.objects)).toEqual(drawn);
    await catalog.load(session, session.dialect || "postgresql");
    expect(catalog.catalog?.dialect).toBe(session.dialect);
    const summary = await session.summary();
    expect(session).toMatchObject({
      documentId: summary.document_id,
      diagramName: summary.name,
      dialect: summary.dialect,
      relationshipStyle: summary.relationship_style,
      autosaveSeconds: summary.autosave_seconds,
      areCommentsCollapsed: summary.comments_collapsed,
      counts: {
        tables: summary.tables,
        columns: summary.columns,
        relationships: summary.relationships,
      },
    });
  }

  await session.apply("Restore version", [
    { op: "document.replace", json: JSON.stringify(version) },
  ]);
  await expectSameAsCore();
  expect(session.diagramName).toBe("Shop on MySQL");
  expect(session.dialect).toBe("mysql");
  expect(session.areCommentsCollapsed).toBe(true);
  expect(session.autosaveSeconds).toBe(45);
  expect(namedEnums.enums).toHaveLength(0);
  expect(index.tables[0]?.name).toBe("renamed_table");
  expect(session.history.undoLabel).toBe("Restore version");
  expect(session.isDirty).toBe(true);

  await session.undo();
  await expectSameAsCore();
  expect(session.dialect).toBe("postgresql");
  expect(namedEnums.enums).toHaveLength(3);
});

test("VH-04.2 a line whose far tables both moved off screen is asked for again", () => {
  const cache = new RenderCache();
  const farTable = (id: string, x: number) =>
    ({ kind: "table", id, x, y: 0, w: 200, h: 80, stub: true }) as unknown as RenderData;
  const line = { kind: "relationship", id: "line" } as unknown as RenderData;
  cache.replace(
    [farTable("left", -5000), farTable("right", 5000), line],
    { x: 0, y: 0, w: 800, h: 600 },
    "full",
  );
  const moved: EventPayload<"changed"> = {
    revision: 1,
    ids: ["left", "right", "line"],
    upserted: [],
    index: [{ id: "left", x: -5000, y: 9000, w: 200, h: 80 } as IndexEntry],
    removed: [],
    schema_changed: true,
  };
  cache.applyChange(moved);
  expect(cache.refreshRequests).toBe(1);
});
