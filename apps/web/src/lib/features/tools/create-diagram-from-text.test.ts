// Create diagram on a tools page, with the real core in a worker and IndexedDB from fake-indexeddb.
import { readDiagramFile } from "@dbtablesketch/file-format";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test } from "vitest";

import { startCoreWorker } from "#lib/core";
import type { NewDiagramPlace } from "#lib/features/diagrams/saving-preferences.svelte.ts";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { openBrowserDatabase, sharedDatabaseConnection } from "#lib/storage/browser-database.ts";
import { BrowserStorage } from "#lib/storage/browser-storage.ts";
import { FileLinks } from "#lib/storage/file-links.ts";
import { StoragePersistence } from "#lib/storage/storage-persistence.svelte.ts";

import { createDiagramFromText, placeForToolDiagram } from "./create-diagram-from-text.ts";
import type { ToolText } from "./tool-pages.ts";

const sql = [
  "CREATE TABLE users (id bigserial PRIMARY KEY, profile jsonb);",
  "CREATE TABLE posts (id bigserial PRIMARY KEY, user_id bigint REFERENCES users (id));",
].join("\n");

function browserStorage() {
  const factory = new IDBFactory();
  const database = sharedDatabaseConnection(() => openBrowserDatabase(factory));
  return {
    diagrams: new BrowserStorage({ database }),
    fileLinks: new FileLinks(database),
    persistence: new StoragePersistence(),
  };
}

async function create(
  toolText: ToolText,
  place: NewDiagramPlace | "server_draft",
  format: "sql" | "dbml" = "sql",
) {
  const storage = browserStorage();
  const created = await createDiagramFromText(toolText, {
    diagramName: "Untitled diagram",
    format,
    startSession: async () => {
      const session = new CoreSession(startCoreWorker());
      await session.start("test");
      return session;
    },
    storage,
    place,
    now: () => "2026-12-24T10:00:00.000Z",
  });
  return { ...created, saved: await storage.diagrams.list() };
}

describe("creating a diagram from a tools page's text", () => {
  test("IM-12.3 static mode saves it in browser storage, in the detected dialect", async () => {
    const { diagramId, file, saved } = await create({ text: sql, dialect: null }, "browser");
    expect(file).toBeNull();
    expect(saved).toEqual([
      {
        id: diagramId,
        name: "Untitled diagram",
        dialect: "postgresql",
        tableCount: 2,
        savedAt: "2026-12-24T10:00:00.000Z",
      },
    ]);
  });

  test("IM-12.3 server mode gets a laid out draft that is saved nowhere, with no log to repeat", async () => {
    const { file, saved } = await create({ text: sql, dialect: null }, "server_draft");
    expect(saved).toEqual([]);
    expect(file?.openedLink).toEqual({ reading: null });
    const read = readDiagramFile(file?.bytes ?? new ArrayBuffer(0));
    if (!read.ok) {
      throw new Error(read.problem.message);
    }
    const positions = Object.values(read.diagram.layout.tables).map(({ x, y }) => `${x},${y}`);
    expect(new Set(positions).size).toBe(2);
    expect(read.diagram.schema.relationships).toHaveLength(1);
  });

  test("IM-12.3 DBML goes into the chosen dialect, and Decide later leaves it unsaved", async () => {
    const dbml = "Table users {\n  id int [pk]\n}";
    const { file, saved } = await create({ text: dbml, dialect: "sqlite" }, "later", "dbml");
    expect(saved).toEqual([]);
    expect(file?.openedLink).toBeUndefined();
    const read = readDiagramFile(file?.bytes ?? new ArrayBuffer(0));
    expect(read.ok && read.diagram.dialect).toBe("sqlite");
  });

  test("IM-12.3 a text with nothing to draw makes no diagram", async () => {
    await expect(create({ text: "DROP TABLE users;", dialect: null }, "browser")).rejects.toThrow(
      "Nothing to import",
    );
  });

  test("IM-12.3 PG-11.4 the place is the person's own, and browser storage before they chose", () => {
    const placeFor = (
      newDiagramPlace: NewDiagramPlace | null,
      shouldAskOnFirstVisit: boolean,
      canChooseFolders = true,
    ) => placeForToolDiagram({ newDiagramPlace, shouldAskOnFirstVisit }, canChooseFolders);
    expect(placeFor(null, true)).toBe("browser");
    expect(placeFor(null, false)).toBe("later");
    expect(placeFor("later", false)).toBe("later");
    expect(placeFor("device", false)).toBe("device");
    expect(placeFor("device", false, false)).toBe("browser");
  });
});
