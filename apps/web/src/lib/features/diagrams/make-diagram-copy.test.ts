// Make a copy with the real core in a worker and IndexedDB from fake-indexeddb.
import { readDiagramFile } from "@dbtablesketch/file-format";
import type { Diagram } from "@dbtablesketch/core-protocol";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, test } from "vitest";

import blogFileText from "../../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import dbmlTextFileText from "../../../../../../packages/file-format/fixtures/valid/dbml-text.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { openBrowserDatabase, sharedDatabaseConnection } from "#lib/storage/browser-database.ts";
import { BrowserStorage } from "#lib/storage/browser-storage.ts";

import { copyIntoDiagram, makeDiagramCopy } from "./make-diagram-copy.ts";

const sessions: CoreSession[] = [];

async function startedSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  return session;
}

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function diagramOf(bytes: ArrayBuffer): Diagram {
  const read = readDiagramFile(bytes);
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  return read.diagram;
}

function browserStorage(): BrowserStorage {
  const databaseFactory = new IDBFactory();
  return new BrowserStorage({
    database: sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory)),
  });
}

describe("makeDiagramCopy", () => {
  test("DM-04.1 saves a copy with the same content, new ids and the name Copy of ...", async () => {
    const source = await startedSession();
    await source.open(bytesOf(blogFileText));
    const storage = browserStorage();

    const copyId = await makeDiagramCopy({
      source,
      startSession: startedSession,
      storage,
      copyName: (diagramName) => `Copy of ${diagramName}`,
      now: () => "2026-11-30T12:00:00.000Z",
    });

    const original = diagramOf(bytesOf(blogFileText));
    const copy = diagramOf(await storage.load(copyId));
    const [summary] = await storage.list();

    expect(copyId).not.toBe(original.id);
    expect(copy.id).toBe(copyId);
    expect(copy.name).toBe("Copy of Blog");
    expect(summary).toMatchObject({ id: copyId, name: "Copy of Blog", dialect: "postgresql" });
    expect(copy.dialect).toBe(original.dialect);
    expect(copy.description).toBe(original.description);
    expect(copy.settings).toEqual(original.settings);

    // Same tables, columns and relationships, every one with a new id.
    const tableShape = (diagram: Diagram) =>
      diagram.schema.tables
        .map((table) => ({ name: table.name, columns: table.columns.map((column) => column.name) }))
        .sort((first, second) => first.name.localeCompare(second.name));
    expect(tableShape(copy)).toEqual(tableShape(original));
    expect(copy.schema.relationships).toHaveLength(original.schema.relationships.length);
    expect(copy.schema.groups).toHaveLength(original.schema.groups.length);
    expect(copy.schema.notes).toHaveLength(original.schema.notes.length);
    const originalIds = new Set([
      ...original.schema.tables.map((table) => table.id),
      ...original.schema.relationships.map((relationship) => relationship.id),
      ...original.schema.groups.map((group) => group.id),
      ...original.schema.notes.map((note) => note.id),
    ]);
    for (const id of [
      ...copy.schema.tables.map((table) => table.id),
      ...copy.schema.relationships.map((relationship) => relationship.id),
      ...copy.schema.groups.map((group) => group.id),
      ...copy.schema.notes.map((note) => note.id),
    ]) {
      expect(originalIds.has(id)).toBe(false);
    }

    // Tables keep their places on the canvas.
    const positionsByName = (diagram: Diagram) =>
      Object.fromEntries(
        diagram.schema.tables.map((table) => [table.name, diagram.layout.tables[table.id]]),
      );
    const originalPositions = positionsByName(original);
    const copyPositions = positionsByName(copy);
    for (const tableName of Object.keys(originalPositions)) {
      expect(copyPositions[tableName]?.x).toBe(originalPositions[tableName]?.x);
      expect(copyPositions[tableName]?.y).toBe(originalPositions[tableName]?.y);
    }
  });

  test("CM-03.7 the copy keeps the code mode text byte for byte", async () => {
    const source = await startedSession();
    await source.open(bytesOf(dbmlTextFileText));
    const storage = browserStorage();

    const copyId = await makeDiagramCopy({
      source,
      startSession: startedSession,
      storage,
      copyName: (diagramName) => `Copy of ${diagramName}`,
      now: () => "2026-11-30T12:00:00.000Z",
    });

    const originalText = diagramOf(bytesOf(dbmlTextFileText)).dbml_text;
    expect(originalText).not.toBeNull();
    expect(diagramOf(await storage.load(copyId)).dbml_text).toBe(originalText);
  });

  test("copies unsaved changes too, and leaves the original unsaved and unchanged", async () => {
    const source = await startedSession();
    await source.open(bytesOf(blogFileText));
    await source.apply("Rename diagram", [{ op: "diagram.update", set: { name: "Company blog" } }]);
    const storage = browserStorage();

    const copyId = await makeDiagramCopy({
      source,
      startSession: startedSession,
      storage,
      copyName: (diagramName) => `Copy of ${diagramName}`,
      now: () => "2026-11-30T12:00:00.000Z",
    });

    expect(diagramOf(await storage.load(copyId)).name).toBe("Copy of Company blog");
    expect(source.isDirty).toBe(true);
    expect(source.diagramName).toBe("Company blog");
  });
});

/**
 * Saves "Orders" (MySQL) with a `users` table, whose name the blog also uses, and an `orders`
 * table; returns its id.
 */
async function savedOrdersDiagram(storage: BrowserStorage): Promise<string> {
  const orders = await startedSession();
  const ordersId = await orders.create("Orders", "mysql");
  await orders.apply("Add tables", [
    {
      op: "table.add",
      table: {
        id: "orders-users",
        name: "users",
        columns: [{ id: "orders-users-id", name: "id" }],
      },
      position: { x: 0, y: 0 },
    },
    {
      op: "table.add",
      table: {
        id: "orders-orders",
        name: "orders",
        columns: [{ id: "orders-orders-id", name: "id" }],
      },
      position: { x: 300, y: 0 },
    },
  ]);
  await storage.save(ordersId, await orders.serialize(), {
    id: ordersId,
    name: "Orders",
    dialect: "mysql",
    tableCount: 2,
    savedAt: "2026-11-29T12:00:00.000Z",
  });
  return ordersId;
}

describe("copyIntoDiagram", () => {
  const now = () => "2026-12-06T12:00:00.000Z";

  test("DM-04.2 the open diagram's tables are added into another saved diagram", async () => {
    const source = await startedSession();
    await source.open(bytesOf(blogFileText));
    const storage = browserStorage();
    const ordersId = await savedOrdersDiagram(storage);

    const summary = await copyIntoDiagram({
      source,
      startSession: startedSession,
      storage,
      targetDiagramId: ordersId,
      onConflict: "keep_both",
      gridStep: null,
      now,
    });

    const blog = diagramOf(bytesOf(blogFileText));
    const orders = diagramOf(await storage.load(ordersId));
    const tableNames = orders.schema.tables.map((table) => table.name);
    for (const table of blog.schema.tables.filter((table) => table.name !== "users")) {
      expect(tableNames).toContain(table.name);
    }
    expect(orders.schema.tables).toHaveLength(2 + blog.schema.tables.length);
    expect(orders.schema.groups).toHaveLength(blog.schema.groups.length);
    expect(orders.schema.notes).toHaveLength(blog.schema.notes.length);
    expect(summary).toMatchObject({ id: ordersId, tableCount: orders.schema.tables.length });
    const savedSummary = (await storage.list()).find((saved) => saved.id === ordersId);
    expect(savedSummary).toMatchObject({
      tableCount: orders.schema.tables.length,
      savedAt: "2026-12-06T12:00:00.000Z",
    });
    // The open diagram stays as it was, with nothing added and nothing saved.
    expect(source.diagramName).toBe("Blog");
  });

  test("DM-04.2 Keep both renames a clashing table and Override replaces it", async () => {
    const keepBothSource = await startedSession();
    await keepBothSource.open(bytesOf(blogFileText));
    const keepBothStorage = browserStorage();
    const keepBothId = await savedOrdersDiagram(keepBothStorage);
    await copyIntoDiagram({
      source: keepBothSource,
      startSession: startedSession,
      storage: keepBothStorage,
      targetDiagramId: keepBothId,
      onConflict: "keep_both",
      gridStep: null,
      now,
    });
    const keptBoth = diagramOf(await keepBothStorage.load(keepBothId));
    const keptBothNames = keptBoth.schema.tables.map((table) => table.name);
    expect(keptBothNames).toContain("users");
    expect(keptBothNames).toContain("users_copy");
    expect(keptBoth.schema.tables.some((table) => table.id === "orders-users")).toBe(true);

    const overrideSource = await startedSession();
    await overrideSource.open(bytesOf(blogFileText));
    const overrideStorage = browserStorage();
    const overrideId = await savedOrdersDiagram(overrideStorage);
    await copyIntoDiagram({
      source: overrideSource,
      startSession: startedSession,
      storage: overrideStorage,
      targetDiagramId: overrideId,
      onConflict: "override",
      gridStep: null,
      now,
    });
    const overridden = diagramOf(await overrideStorage.load(overrideId));
    const usersTables = overridden.schema.tables.filter((table) => table.name === "users");
    expect(usersTables).toHaveLength(1);
    expect(usersTables[0]?.id).not.toBe("orders-users");
    expect(usersTables[0]?.columns.map((column) => column.name)).toContain("email");
    expect(overridden.schema.tables.map((table) => table.name)).not.toContain("users_copy");
  });

  test("DM-04.2 the target keeps its own tables, name and dialect", async () => {
    const source = await startedSession();
    await source.open(bytesOf(blogFileText));
    const storage = browserStorage();
    const ordersId = await savedOrdersDiagram(storage);
    const before = diagramOf(await storage.load(ordersId));

    await copyIntoDiagram({
      source,
      startSession: startedSession,
      storage,
      targetDiagramId: ordersId,
      onConflict: "keep_both",
      gridStep: null,
      now,
    });

    const after = diagramOf(await storage.load(ordersId));
    expect(after.id).toBe(ordersId);
    expect(after.name).toBe("Orders");
    expect(after.dialect).toBe("mysql");
    expect(after.description).toBe(before.description);
    expect(after.settings).toEqual(before.settings);
    const ordersTable = after.schema.tables.find((table) => table.id === "orders-orders");
    expect(ordersTable?.name).toBe("orders");
    const savedSummary = (await storage.list()).find((saved) => saved.id === ordersId);
    expect(savedSummary).toMatchObject({ name: "Orders", dialect: "mysql" });
  });

  test("a diagram saved with Download keeps Download as its save place", async () => {
    const source = await startedSession();
    await source.open(bytesOf(blogFileText));
    const storage = browserStorage();
    const ordersId = await savedOrdersDiagram(storage);
    const [saved] = await storage.list();
    if (!saved) {
      throw new Error("Orders was not saved");
    }
    await storage.save(ordersId, await storage.load(ordersId), {
      ...saved,
      downloadFileName: "orders.dbts.json",
    });

    await copyIntoDiagram({
      source,
      startSession: startedSession,
      storage,
      targetDiagramId: ordersId,
      onConflict: "keep_both",
      gridStep: null,
      now,
    });

    const [afterCopy] = await storage.list();
    expect(afterCopy?.downloadFileName).toBe("orders.dbts.json");
  });
});
