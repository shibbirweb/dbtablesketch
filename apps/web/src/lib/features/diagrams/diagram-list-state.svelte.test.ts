// The diagram list's state against an in-memory IndexedDB (fake-indexeddb).
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test } from "vitest";

import { openBrowserDatabase, sharedDatabaseConnection } from "#lib/storage/browser-database.ts";
import { BrowserStorage } from "#lib/storage/browser-storage.ts";
import { FileLinks } from "#lib/storage/file-links.ts";

import { DiagramListState } from "./diagram-list-state.svelte.ts";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

/** A stored handle as IndexedDB gives it back: here only its kind and name matter. */
function storedHandle<Handle>(kind: "file" | "directory", name: string): Handle {
  return { kind, name } as unknown as Handle;
}

describe("DiagramListState", () => {
  test("PG-09.8 the list knows each linked diagram's folder and file", async () => {
    const database = sharedDatabaseConnection(() => openBrowserDatabase(new IDBFactory()));
    const storage = new BrowserStorage({ database });
    const fileLinks = new FileLinks(database);
    for (const diagramId of ["orders", "blog", "notes"]) {
      await storage.save(diagramId, bytesOf("{}"), {
        id: diagramId,
        name: diagramId,
        dialect: "postgresql",
        tableCount: 1,
        savedAt: "2026-12-06T12:00:00.000Z",
      });
    }
    await fileLinks.write({
      diagramId: "orders",
      fileHandle: storedHandle("file", "orders.dbts.json"),
      folderHandle: storedHandle("directory", "Projects"),
      fileName: "orders.dbts.json",
      stamp: null,
    });
    await fileLinks.write({
      diagramId: "blog",
      fileHandle: storedHandle("file", "blog.dbts.json"),
      folderHandle: null,
      fileName: "blog.dbts.json",
      stamp: null,
    });

    const list = new DiagramListState(storage, fileLinks);
    await list.load();

    expect(list.linkedFilePaths.get("orders")).toEqual({
      folderName: "Projects",
      fileName: "orders.dbts.json",
    });
    expect(list.linkedFilePaths.get("blog")).toEqual({
      folderName: null,
      fileName: "blog.dbts.json",
    });
    expect(list.linkedFilePaths.has("notes")).toBe(false);

    await list.remove("orders");
    expect(list.linkedFilePaths.has("orders")).toBe(false);
    expect(await fileLinks.read("orders")).toBeNull();

    const withoutLinks = new DiagramListState(storage);
    await withoutLinks.load();
    expect(withoutLinks.diagrams).toHaveLength(2);
    expect(withoutLinks.linkedFilePaths.size).toBe(0);
  });
});
