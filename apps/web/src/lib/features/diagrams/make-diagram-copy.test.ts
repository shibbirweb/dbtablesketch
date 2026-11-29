// Make a copy with the real core in a worker and IndexedDB from fake-indexeddb.
import { readDiagramFile } from "@dbtablesketch/file-format";
import type { Diagram } from "@dbtablesketch/core-protocol";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, test } from "vitest";

import blogFileText from "../../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { openBrowserDatabase, sharedDatabaseConnection } from "#lib/storage/browser-database.ts";
import { BrowserStorage } from "#lib/storage/browser-storage.ts";

import { makeDiagramCopy } from "./make-diagram-copy.ts";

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
