// New diagrams saved where the first-visit answer says (PG-11.4, D5 of the saving plan), with the
// real core in a worker and IndexedDB from fake-indexeddb.
import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, test } from "vitest";

import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { openBrowserDatabase, sharedDatabaseConnection } from "#lib/storage/browser-database.ts";
import { BrowserStorage } from "#lib/storage/browser-storage.ts";
import type { FileLink, FileLinks } from "#lib/storage/file-links.ts";
import {
  StorageError,
  type DiagramSummary,
  type StorageAdapter,
} from "#lib/storage/storage-adapter.ts";

import { createNewDiagram, createServerDiagram } from "./create-new-diagram.ts";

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
