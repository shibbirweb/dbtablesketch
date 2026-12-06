// BrowserStorage and recovery drafts against an in-memory IndexedDB (fake-indexeddb), the same
// API the browser gives. End-to-end tests cover the real browser.
import { readFileSync } from "node:fs";

import { readDiagramFile, writeDiagramFile } from "@dbtablesketch/file-format";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test } from "vitest";

import { openBrowserDatabase, sharedDatabaseConnection } from "./browser-database.ts";
import { BrowserStorage } from "./browser-storage.ts";
import { renameDiagramDocument } from "./diagram-document.ts";
import { FileLinks } from "./file-links.ts";
import { RecoveryDrafts } from "./recovery-drafts.ts";
import { StorageError, type DiagramSummary } from "./storage-adapter.ts";

const blogFileText = readFileSync(
  new URL("../../../../../packages/file-format/fixtures/valid/blog.dbts.json", import.meta.url),
  "utf8",
);

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function textOf(bytes: ArrayBuffer): string {
  return new TextDecoder().decode(bytes);
}

function summary(id: string, name: string, savedAt: string): DiagramSummary {
  return { id, name, dialect: "postgresql", tableCount: 3, savedAt };
}

/** Storage over one in-memory browser; `reload()` opens it again like a new page would. */
function browserWithStorage() {
  const databaseFactory = new IDBFactory();
  const open = () => {
    const database = sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory));
    return {
      diagrams: new BrowserStorage({ database }),
      drafts: new RecoveryDrafts(database),
      fileLinks: new FileLinks(database),
    };
  };
  return { ...open(), reload: open };
}

async function rejection(promise: Promise<unknown>): Promise<StorageError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(StorageError);
    return error as StorageError;
  }
  throw new Error("Expected the promise to fail");
}

describe("BrowserStorage", () => {
  test("a saved diagram loads with the same bytes after the page is opened again", async () => {
    const browser = browserWithStorage();
    await browser.diagrams.save(
      "diagram-1",
      bytesOf(blogFileText),
      summary("diagram-1", "Blog", "2026-11-30T10:00:00.000Z"),
    );

    const reloaded = browser.reload();
    expect(textOf(await reloaded.diagrams.load("diagram-1"))).toBe(blogFileText);
    expect(await reloaded.diagrams.list()).toEqual([
      summary("diagram-1", "Blog", "2026-11-30T10:00:00.000Z"),
    ]);
  });

  test("saving again replaces the bytes and summary", async () => {
    const { diagrams } = browserWithStorage();
    await diagrams.save(
      "diagram-1",
      bytesOf("first"),
      summary("diagram-1", "Blog", "2026-11-30T10:00:00.000Z"),
    );
    await diagrams.save(
      "diagram-1",
      bytesOf("second"),
      summary("diagram-1", "Blog 2", "2026-11-30T11:00:00.000Z"),
    );
    expect(textOf(await diagrams.load("diagram-1"))).toBe("second");
    expect((await diagrams.list()).map((diagram) => diagram.name)).toEqual(["Blog 2"]);
  });

  test("PG-08.2 lists every saved diagram, the most recently saved first", async () => {
    const { diagrams } = browserWithStorage();
    await diagrams.save(
      "older",
      bytesOf("{}"),
      summary("older", "Older", "2026-11-01T09:00:00.000Z"),
    );
    await diagrams.save(
      "newest",
      bytesOf("{}"),
      summary("newest", "Newest", "2026-11-30T09:00:00.000Z"),
    );
    await diagrams.save(
      "middle",
      bytesOf("{}"),
      summary("middle", "Middle", "2026-11-15T09:00:00.000Z"),
    );
    expect((await diagrams.list()).map((diagram) => diagram.id)).toEqual([
      "newest",
      "middle",
      "older",
    ]);
  });

  test("PG-08.2 renaming changes the summary and the name inside the document", async () => {
    const browser = browserWithStorage();
    await browser.diagrams.save(
      "blog",
      bytesOf(blogFileText),
      summary("blog", "Blog", "2026-11-30T10:00:00.000Z"),
    );

    const renamed = await browser.diagrams.rename("blog", "Company blog");

    expect(renamed).toEqual(summary("blog", "Company blog", "2026-11-30T10:00:00.000Z"));
    const reloaded = browser.reload();
    expect(await reloaded.diagrams.list()).toEqual([renamed]);
    const document = readDiagramFile(await reloaded.diagrams.load("blog"));
    expect(document.ok && document.diagram.name).toBe("Company blog");
  });

  test("PG-08.2 deleting removes the diagram and its recovery draft", async () => {
    const browser = browserWithStorage();
    await browser.diagrams.save(
      "blog",
      bytesOf(blogFileText),
      summary("blog", "Blog", "2026-11-30T10:00:00.000Z"),
    );
    await browser.drafts.write({
      diagramId: "blog",
      bytes: bytesOf("draft"),
      writtenAt: "2026-11-30T10:05:00.000Z",
    });

    await browser.diagrams.remove("blog");

    expect(await browser.diagrams.list()).toEqual([]);
    expect((await rejection(browser.diagrams.load("blog"))).problem).toBe("not_found");
    expect(await browser.drafts.read("blog")).toBeNull();
  });

  test("PG-09.5 deleting a diagram removes its file link", async () => {
    const browser = browserWithStorage();
    await browser.diagrams.save(
      "blog",
      bytesOf(blogFileText),
      summary("blog", "Blog", "2026-11-30T10:00:00.000Z"),
    );
    await browser.fileLinks.write({
      diagramId: "blog",
      fileHandle: { kind: "file", name: "blog.dbts.json" } as unknown as FileSystemFileHandle,
      folderHandle: null,
      fileName: "blog.dbts.json",
      stamp: null,
    });

    await browser.diagrams.remove("blog");

    expect(await browser.fileLinks.read("blog")).toBeNull();
  });

  test("loading or renaming a diagram that is not saved fails with not_found", async () => {
    const { diagrams } = browserWithStorage();
    expect((await rejection(diagrams.load("missing"))).problem).toBe("not_found");
    expect((await rejection(diagrams.rename("missing", "Name"))).problem).toBe("not_found");
  });

  test("PG-08.5 a browser without IndexedDB fails with the blocked problem", async () => {
    const diagrams = new BrowserStorage({ database: () => openBrowserDatabase(undefined) });
    expect((await rejection(diagrams.list())).problem).toBe("blocked");
    const bytes = bytesOf("{}");
    const savedSummary = summary("blog", "Blog", "2026-11-30T10:00:00.000Z");
    expect((await rejection(diagrams.save("blog", bytes, savedSummary))).problem).toBe("blocked");
  });

  test("PG-08.5 a browser that refuses to open IndexedDB fails with the blocked problem", async () => {
    const refusingFactory = {
      open: () => {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
    } as unknown as IDBFactory;
    const diagrams = new BrowserStorage({ database: () => openBrowserDatabase(refusingFactory) });
    expect((await rejection(diagrams.list())).problem).toBe("blocked");
  });

  test("PG-08.5 full storage fails the save with the full problem", async () => {
    const fullDatabase = {
      transaction: () => {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      },
    } as unknown as IDBDatabase;
    const diagrams = new BrowserStorage({ database: async () => fullDatabase });
    const error = await rejection(
      diagrams.save("blog", bytesOf("{}"), summary("blog", "Blog", "2026-11-30T10:00:00.000Z")),
    );
    expect(error.problem).toBe("full");
  });

  test("a failed open is tried again on the next call", async () => {
    let attempts = 0;
    const databaseFactory = new IDBFactory();
    const database = sharedDatabaseConnection(() => {
      attempts += 1;
      return attempts === 1
        ? Promise.reject(new DOMException("Blocked", "SecurityError"))
        : openBrowserDatabase(databaseFactory);
    });
    const diagrams = new BrowserStorage({ database });
    await rejection(diagrams.list());
    expect(await diagrams.list()).toEqual([]);
    expect(attempts).toBe(2);
  });
});

describe("renameDiagramDocument", () => {
  test("gives the bytes the file format writer gives, with only the name changed", () => {
    const read = readDiagramFile(blogFileText);
    if (!read.ok) {
      throw new Error(read.problem.message);
    }
    const expected = writeDiagramFile({ ...read.diagram, name: "Company blog" });
    expect(textOf(renameDiagramDocument(bytesOf(blogFileText), "Company blog"))).toBe(expected);
  });

  test("keeps fields it does not know, so a newer file loses nothing", () => {
    const newerDocument = `{\n  "format": "dbtablesketch",\n  "format_version": 9,\n  "name": "Old",\n  "future_field": [1, 2]\n}\n`;
    const renamed = JSON.parse(textOf(renameDiagramDocument(bytesOf(newerDocument), "New")));
    expect(renamed).toEqual({
      format: "dbtablesketch",
      format_version: 9,
      name: "New",
      future_field: [1, 2],
    });
  });

  test("refuses bytes that are not a JSON object", () => {
    expect(() => renameDiagramDocument(bytesOf("[1]"), "Name")).toThrow(StorageError);
    expect(() => renameDiagramDocument(bytesOf("not json"), "Name")).toThrow(StorageError);
  });
});
