// Linked files (PG-09.5): the store, and the upgrade from database version 1.
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test } from "vitest";

import { openBrowserDatabase, sharedDatabaseConnection } from "./browser-database.ts";
import { BrowserStorage } from "./browser-storage.ts";
import { FileLinks, isSameStamp, type FileLink } from "./file-links.ts";
import { RecoveryDrafts } from "./recovery-drafts.ts";

const fileHandle = { kind: "file", name: "orders.dbts.json" } as unknown as FileSystemFileHandle;
const folderHandle = {
  kind: "directory",
  name: "Projects",
} as unknown as FileSystemDirectoryHandle;

function linkFor(diagramId: string, overrides: Partial<FileLink> = {}): FileLink {
  return {
    diagramId,
    fileHandle,
    folderHandle,
    fileName: "orders.dbts.json",
    stamp: null,
    ...overrides,
  };
}

function openLinks(databaseFactory: IDBFactory): FileLinks {
  return new FileLinks(sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory)));
}

describe("FileLinks", () => {
  test("PG-09.5 a link is read back after the page is opened again, until it is removed", async () => {
    const databaseFactory = new IDBFactory();
    await openLinks(databaseFactory).write(
      linkFor("orders", { stamp: { lastModified: 1000, size: 20 } }),
    );

    const link = await openLinks(databaseFactory).read("orders");
    expect(link?.fileName).toBe("orders.dbts.json");
    expect(link?.fileHandle).toEqual(fileHandle);
    expect(link?.folderHandle).toEqual(folderHandle);
    expect(link?.stamp).toEqual({ lastModified: 1000, size: 20 });
    expect(await openLinks(databaseFactory).read("other")).toBeNull();

    await openLinks(databaseFactory).remove("orders");
    expect(await openLinks(databaseFactory).read("orders")).toBeNull();
  });

  test("PG-09.5 a file opened from the computer is linked without a folder", async () => {
    const databaseFactory = new IDBFactory();
    await openLinks(databaseFactory).write(linkFor("orders", { folderHandle: null }));

    const link = await openLinks(databaseFactory).read("orders");
    expect(link?.folderHandle).toBeNull();
    expect(link?.fileHandle).toEqual(fileHandle);
  });

  test("PG-09.7 updateStamp keeps the file's last stamp and ignores a diagram with no link", async () => {
    const links = openLinks(new IDBFactory());
    await links.write(linkFor("orders"));

    await links.updateStamp("orders", { lastModified: 2000, size: 30 });
    await links.updateStamp("missing", { lastModified: 2000, size: 30 });

    expect((await links.read("orders"))?.stamp).toEqual({ lastModified: 2000, size: 30 });
    expect(await links.read("missing")).toBeNull();
  });

  test("list returns every link", async () => {
    const links = openLinks(new IDBFactory());
    await links.write(linkFor("orders"));
    await links.write(linkFor("blog", { fileName: "blog.dbts.json" }));

    const diagramIds = (await links.list()).map((link) => link.diagramId).sort();
    expect(diagramIds).toEqual(["blog", "orders"]);
  });

  test("isSameStamp compares the last modified time and the size", () => {
    expect(isSameStamp({ lastModified: 1, size: 2 }, { lastModified: 1, size: 2 })).toBe(true);
    expect(isSameStamp({ lastModified: 1, size: 2 }, { lastModified: 3, size: 2 })).toBe(false);
    expect(isSameStamp({ lastModified: 1, size: 2 }, { lastModified: 1, size: 4 })).toBe(false);
  });
});

describe("browser database upgrade", () => {
  test("PG-09.5 opening a version 1 database upgrades it and keeps every saved diagram and draft", async () => {
    const databaseFactory = new IDBFactory();
    const summary = {
      id: "blog",
      name: "Blog",
      dialect: "postgresql",
      tableCount: 3,
      savedAt: "2026-11-30T10:00:00.000Z",
    };
    const documentBytes = new TextEncoder().encode("document").buffer as ArrayBuffer;
    const draftBytes = new TextEncoder().encode("draft").buffer as ArrayBuffer;

    const versionOne = databaseFactory.open("dbtablesketch", 1);
    versionOne.onupgradeneeded = () => {
      const database = versionOne.result;
      database.createObjectStore("diagramSummaries", { keyPath: "id" });
      database.createObjectStore("diagramDocuments");
      database.createObjectStore("recoveryDrafts", { keyPath: "diagramId" });
    };
    const oldDatabase = await new Promise<IDBDatabase>((resolve, reject) => {
      versionOne.onsuccess = () => resolve(versionOne.result);
      versionOne.onerror = () => reject(versionOne.error);
    });
    const transaction = oldDatabase.transaction(
      ["diagramSummaries", "diagramDocuments", "recoveryDrafts"],
      "readwrite",
    );
    const finished = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    transaction.objectStore("diagramSummaries").put(summary);
    transaction.objectStore("diagramDocuments").put(documentBytes, "blog");
    transaction
      .objectStore("recoveryDrafts")
      .put({ diagramId: "blog", bytes: draftBytes, writtenAt: "2026-11-30T10:05:00.000Z" });
    await finished;
    oldDatabase.close();

    const database = await openBrowserDatabase(databaseFactory);
    expect(database.version).toBe(2);
    expect(database.objectStoreNames.contains("fileLinks")).toBe(true);

    const connection = sharedDatabaseConnection(() => Promise.resolve(database));
    const diagrams = new BrowserStorage({ database: connection });
    expect(await diagrams.list()).toEqual([summary]);
    expect(new TextDecoder().decode(await diagrams.load("blog"))).toBe("document");
    const draft = await new RecoveryDrafts(connection).read("blog");
    expect(draft && new TextDecoder().decode(draft.bytes)).toBe("draft");
  });
});
