// New diagrams saved where the first-visit answer says (PG-11.4, D5 of the saving plan), with the
// real core in a worker and IndexedDB from fake-indexeddb.
import { readFileSync } from "node:fs";

import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, test } from "vitest";

import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { OpenedFile } from "#lib/storage/file-storage.ts";
import { openBrowserDatabase, sharedDatabaseConnection } from "#lib/storage/browser-database.ts";
import { BrowserStorage } from "#lib/storage/browser-storage.ts";
import type { FileLink, FileLinks } from "#lib/storage/file-links.ts";
import {
  StorageError,
  type DiagramSummary,
  type StorageAdapter,
} from "#lib/storage/storage-adapter.ts";

import {
  createNewDiagram,
  createServerDiagram,
  createServerDiagramFromFile,
  type ServerDiagramCreator,
} from "./create-new-diagram.ts";

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

async function startSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  return session;
}

function textOf(bytes: ArrayBuffer): string {
  return new TextDecoder().decode(bytes);
}

/** A folder that keeps the files written into it. */
function fakeFolder(name: string) {
  const files = new Map<string, { text: string; lastModified: number }>();
  const handle = {
    kind: "directory",
    name,
    getFileHandle: async (fileName: string, options: { create?: boolean } = {}) => {
      if (!files.has(fileName)) {
        if (!options.create) {
          throw new DOMException("", "NotFoundError");
        }
        files.set(fileName, { text: "", lastModified: 1_000 });
      }
      return {
        kind: "file",
        name: fileName,
        getFile: async () => {
          const file = files.get(fileName) ?? { text: "", lastModified: 0 };
          return new File([file.text], fileName, { lastModified: file.lastModified });
        },
        createWritable: async () => {
          let written = "";
          return {
            write: async (bytes: ArrayBuffer) => {
              written += textOf(bytes);
            },
            close: async () => {
              files.set(fileName, { text: written, lastModified: 2_000 });
            },
            abort: async () => undefined,
          };
        },
      } as unknown as FileSystemFileHandle;
    },
  } as unknown as FileSystemDirectoryHandle;
  return { handle, files };
}

/** File links kept in memory: fake handles hold functions IndexedDB cannot clone. */
function memoryFileLinks() {
  const links = new Map<string, FileLink>();
  const fileLinks = {
    write: async (link: FileLink) => {
      links.set(link.diagramId, link);
    },
  } as unknown as FileLinks;
  return { links, fileLinks };
}

function browserStorage(): BrowserStorage {
  const databaseFactory = new IDBFactory();
  return new BrowserStorage({
    database: sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory)),
  });
}

const now = () => "2026-12-06T12:00:00.000Z";

describe("createNewDiagram", () => {
  test("PG-11.4 a new diagram in This device's place is written to a file in the chosen folder and linked", async () => {
    const storage = browserStorage();
    const folder = fakeFolder("Projects");
    const { links, fileLinks } = memoryFileLinks();

    const created = await createNewDiagram({
      diagramName: " Orders ",
      dialect: "postgresql",
      place: "device",
      startSession,
      storage,
      fileLinks,
      folder: { handle: folder.handle, fileName: "Orders.dbts.json" },
      now,
    });

    expect(created.unsavedFile).toBeNull();
    // Kept in browser storage too (PG-09.6).
    const saved = await storage.list();
    expect(saved.map((diagram) => diagram.name)).toEqual(["Orders"]);
    const fileText = folder.files.get("Orders.dbts.json")?.text ?? "";
    expect(JSON.parse(fileText).id).toBe(created.diagramId);
    const link = links.get(created.diagramId);
    expect(link?.fileName).toBe("Orders.dbts.json");
    expect(link?.folderHandle).toBe(folder.handle);
    expect(link?.stamp).toEqual({ lastModified: 2_000, size: fileText.length });
  });

  test("PG-11.4 a new diagram with Decide later is not saved anywhere", async () => {
    const storage = browserStorage();
    const { links, fileLinks } = memoryFileLinks();

    const created = await createNewDiagram({
      diagramName: "Orders",
      dialect: "mysql",
      place: "later",
      startSession,
      storage,
      fileLinks,
      now,
    });

    expect(await storage.list()).toEqual([]);
    expect(links.size).toBe(0);
    expect(created.unsavedFile?.name).toBe("Orders.dbts.json");
    expect(created.unsavedFile?.handle).toBeNull();
    expect(JSON.parse(textOf(created.unsavedFile?.bytes ?? new ArrayBuffer(0))).id).toBe(
      created.diagramId,
    );
  });

  test("DB-02.1 a new MariaDB diagram stores its dialect", async () => {
    const storage = browserStorage();
    const { fileLinks } = memoryFileLinks();

    const created = await createNewDiagram({
      diagramName: "Orders",
      dialect: "mariadb",
      place: "browser",
      startSession,
      storage,
      fileLinks,
      now,
    });

    const saved = await storage.list();
    expect(saved.map((diagram) => diagram.dialect)).toEqual(["mariadb"]);
    expect(textOf(await storage.load(created.diagramId))).toContain('"dialect": "mariadb"');
  });

  test("DB-10.1 a new SQLite diagram stores its dialect", async () => {
    const storage = browserStorage();
    const { fileLinks } = memoryFileLinks();

    const created = await createNewDiagram({
      diagramName: "Orders",
      dialect: "sqlite",
      place: "browser",
      startSession,
      storage,
      fileLinks,
      now,
    });

    const saved = await storage.list();
    expect(saved.map((diagram) => diagram.dialect)).toEqual(["sqlite"]);
    expect(textOf(await storage.load(created.diagramId))).toContain('"dialect": "sqlite"');
  });

  test("DB-15.1 a new SQL Server diagram stores its dialect", async () => {
    const storage = browserStorage();
    const { fileLinks } = memoryFileLinks();

    const created = await createNewDiagram({
      diagramName: "Orders",
      dialect: "sqlserver",
      place: "browser",
      startSession,
      storage,
      fileLinks,
      now,
    });

    const saved = await storage.list();
    expect(saved.map((diagram) => diagram.dialect)).toEqual(["sqlserver"]);
    expect(textOf(await storage.load(created.diagramId))).toContain('"dialect": "sqlserver"');
  });
});

/** A server storage stand-in that records each save, or fails each with `failure`. */
function recordingStorage(failure: Error | null = null) {
  const saves: { diagramId: string; bytes: ArrayBuffer; summary: DiagramSummary }[] = [];
  const storage = {
    save: async (diagramId: string, bytes: ArrayBuffer, summary: DiagramSummary) => {
      if (failure) {
        throw failure;
      }
      saves.push({ diagramId, bytes, summary });
    },
  } as unknown as StorageAdapter;
  return { saves, storage };
}

describe("createServerDiagram", () => {
  test("DM-07.2 createServerDiagram creates the trimmed name and the dialect on the server and returns its id", async () => {
    const { saves, storage } = recordingStorage();

    const diagramId = await createServerDiagram({
      diagramName: "  Orders  ",
      dialect: "postgresql",
      startSession,
      storage,
      now,
    });

    expect(saves).toHaveLength(1);
    const saved = saves[0];
    if (!saved) {
      throw new Error("The diagram was not saved.");
    }
    expect(saved.diagramId).toBe(diagramId);
    expect(saved.summary).toEqual({
      id: diagramId,
      name: "Orders",
      dialect: "postgresql",
      tableCount: 0,
      savedAt: now(),
    });
    const document = JSON.parse(textOf(saved.bytes));
    expect(document).toMatchObject({ id: diagramId, name: "Orders", dialect: "postgresql" });
    expect(document.schema.tables).toEqual([]);
  });

  test("DM-07.6 createServerDiagram passes on the storage's error", async () => {
    const failure = new StorageError("offline", "Could not reach the server.");
    const { saves, storage } = recordingStorage(failure);

    await expect(
      createServerDiagram({ diagramName: "Orders", dialect: "mysql", startSession, storage, now }),
    ).rejects.toBe(failure);
    expect(saves).toEqual([]);
  });
});

const blogFileText = readFileSync(
  new URL("../../../../../../packages/file-format/fixtures/valid/blog.dbts.json", import.meta.url),
  "utf8",
);
const blogDocument = JSON.parse(blogFileText) as {
  id: string;
  name: string;
  dialect: string;
  schema: { tables: unknown[] };
};

function blogFile(): OpenedFile {
  return {
    name: "blog.dbts.json",
    bytes: new TextEncoder().encode(blogFileText).buffer as ArrayBuffer,
    handle: null,
    stamp: null,
  };
}

/**
 * A server stand-in that holds the ids it created, answers 409 `diagram_exists` for them, or
 * fails each create with `failure`.
 */
function serverWithIds(existingIds: string[], failure: Error | null = null) {
  const ids = new Set(existingIds);
  const creates: { diagramId: string; bytes: ArrayBuffer }[] = [];
  const storage: ServerDiagramCreator = {
    create: async (diagramId, bytes) => {
      if (failure) {
        throw failure;
      }
      if (ids.has(diagramId)) {
        throw new StorageError("exists", "A diagram with this id already exists.");
      }
      ids.add(diagramId);
      creates.push({ diagramId, bytes });
    },
  };
  return { creates, storage };
}

describe("createServerDiagramFromFile", () => {
  test("DM-07.4 creates the file's document as it is under its id", async () => {
    const { creates, storage } = serverWithIds([]);
    const file = blogFile();

    const diagramId = await createServerDiagramFromFile({ file, storage });

    expect(diagramId).toBe(blogDocument.id);
    expect(creates).toHaveLength(1);
    expect(creates[0]?.diagramId).toBe(blogDocument.id);
    // The bytes go to the server unchanged.
    expect(creates[0]?.bytes).toBe(file.bytes);
  });

  test("DM-07.4 an id that exists is created again with a new id", async () => {
    const { creates, storage } = serverWithIds([]);

    const firstId = await createServerDiagramFromFile({ file: blogFile(), storage });
    const secondId = await createServerDiagramFromFile({ file: blogFile(), storage });

    expect(firstId).toBe(blogDocument.id);
    expect(secondId).not.toBe(firstId);
    expect(secondId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(creates.map((created) => created.diagramId)).toEqual([firstId, secondId]);
    const copy = JSON.parse(textOf(creates[1]?.bytes ?? new ArrayBuffer(0)));
    expect(copy.id).toBe(secondId);
    expect(copy.name).toBe(blogDocument.name);
    expect(copy.dialect).toBe(blogDocument.dialect);
    expect(copy.schema.tables).toHaveLength(blogDocument.schema.tables.length);
  });

  test("DM-07.4 a refused file passes on the server's reason and creates nothing", async () => {
    const refusal = new StorageError("failed", "The document is not valid: tables[0] has no name.");
    const { creates, storage } = serverWithIds([], refusal);

    await expect(createServerDiagramFromFile({ file: blogFile(), storage })).rejects.toBe(refusal);
    expect(creates).toEqual([]);
  });

  test("DM-07.4 a file that is not a diagram says why and sends nothing", async () => {
    const { creates, storage } = serverWithIds([]);
    const file: OpenedFile = {
      name: "notes.dbts.json",
      bytes: new TextEncoder().encode("{ not json").buffer as ArrayBuffer,
      handle: null,
      stamp: null,
    };

    await expect(createServerDiagramFromFile({ file, storage })).rejects.toThrow(
      "The file is not valid JSON.",
    );
    expect(creates).toEqual([]);
  });
});
