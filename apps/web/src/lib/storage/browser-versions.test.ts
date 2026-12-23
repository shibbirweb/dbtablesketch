// What only BrowserVersions does (VH-01.4, VH-01.5), over an in-memory IndexedDB; the tests both
// adapters share are in version-storage.test.ts.
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test } from "vitest";

import {
  openBrowserDatabase,
  requestResult,
  sharedDatabaseConnection,
  storeNames,
  transactionDone,
} from "./browser-database.ts";
import { BrowserStorage } from "./browser-storage.ts";
import { BrowserVersions } from "./browser-versions.ts";
import { FileLinks } from "./file-links.ts";
import { FileStorage, writeLinkedFile } from "./file-storage.ts";
import { RecoveryDrafts } from "./recovery-drafts.ts";
import { StorageError, type DiagramSummary } from "./storage-adapter.ts";

const blogSummary: DiagramSummary = {
  id: "blog",
  name: "Blog",
  dialect: "postgresql",
  tableCount: 3,
  savedAt: "2026-12-23T10:00:00.000Z",
};

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function textOf(bytes: ArrayBuffer): string {
  return new TextDecoder().decode(bytes);
}

/** Storage over one in-memory browser; `reload()` opens it again like a new page would. */
function browserWithVersions() {
  const databaseFactory = new IDBFactory();
  const open = () => {
    const database = sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory));
    return {
      database,
      diagrams: new BrowserStorage({ database }),
      versions: new BrowserVersions({ database }),
    };
  };
  return { ...open(), reload: open };
}

/** How many records the two version stores hold, for every diagram. */
async function countVersionRecords(database: IDBDatabase): Promise<number[]> {
  const transaction = database.transaction(
    [storeNames.diagramVersions, storeNames.versionDocuments],
    "readonly",
  );
  return Promise.all([
    requestResult(transaction.objectStore(storeNames.diagramVersions).count()),
    requestResult(transaction.objectStore(storeNames.versionDocuments).count()),
  ]);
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

describe("BrowserVersions", () => {
  test("VH-01.4 a version is listed after a reload, with no author and no revision", async () => {
    const browser = browserWithVersions();
    await browser.diagrams.save("blog", bytesOf("document"), blogSummary);
    const tagged = await browser.versions.tag("blog", { name: "Release", note: "Sent" });
    expect(tagged).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-/),
      name: "Release",
      note: "Sent",
      taggedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
      revision: null,
      author: null,
    });

    const reloaded = browser.reload();
    expect(await reloaded.versions.list("blog")).toEqual([tagged]);
    expect(textOf((await reloaded.versions.load("blog", tagged.id)).bytes)).toBe("document");
  });

  test("VH-01.4 VH-01.5 deleting a diagram deletes its versions and no other diagram's", async () => {
    const { database, diagrams, versions } = browserWithVersions();
    await diagrams.save("blog", bytesOf("blog"), blogSummary);
    await diagrams.save("shop", bytesOf("shop"), { ...blogSummary, id: "shop", name: "Shop" });
    await versions.tag("blog", { name: "One", note: "" });
    await versions.tag("blog", { name: "Two", note: "" });
    const shopVersion = await versions.tag("shop", { name: "Shop", note: "" });
    expect(await countVersionRecords(await database())).toEqual([3, 3]);

    await diagrams.remove("blog");
    expect(await countVersionRecords(await database())).toEqual([1, 1]);
    expect(await versions.list("shop")).toEqual([shopVersion]);

    await diagrams.remove("shop");
    expect(await countVersionRecords(await database())).toEqual([0, 0]);
  });

  test("VH-01.5 renaming a diagram leaves its versions as tagged", async () => {
    const { diagrams, versions } = browserWithVersions();
    await diagrams.save("blog", bytesOf('{ "name": "Blog" }'), blogSummary);
    const tagged = await versions.tag("blog", { name: "Release", note: "" });

    await diagrams.rename("blog", "Company blog");

    expect(await versions.list("blog")).toEqual([tagged]);
    expect(textOf((await versions.load("blog", tagged.id)).bytes)).toBe('{ "name": "Blog" }');
  });

  test("VH-01.4 a file downloaded or saved from the diagram holds no versions", async () => {
    const { diagrams, versions } = browserWithVersions();
    await diagrams.save("blog", bytesOf("document"), blogSummary);
    await versions.tag("blog", { name: "Release", note: "Sent" });
    const bytes = await diagrams.load("blog");

    const writtenTexts: string[] = [];
    const files = new FileStorage({
      chooseFileWithInput: async () => null,
      download: (downloaded) => writtenTexts.push(textOf(downloaded)),
    });
    files.download(bytes, "blog.dbts.json");
    const fileHandle = {
      createWritable: async () => ({
        write: async (written: ArrayBuffer) => {
          writtenTexts.push(textOf(written));
        },
        close: async () => undefined,
      }),
      getFile: async () => new File([], "blog.dbts.json"),
    } as unknown as FileSystemFileHandle;
    await writeLinkedFile(fileHandle, bytes);

    expect(writtenTexts).toEqual(["document", "document"]);
  });

  test("VH-01.4 blocked storage fails with the blocked problem", async () => {
    const versions = new BrowserVersions({ database: () => openBrowserDatabase(undefined) });
    const input = { name: "Release", note: "" };
    expect((await rejection(versions.tag("blog", input))).problem).toBe("blocked");
    expect((await rejection(versions.list("blog"))).problem).toBe("blocked");
  });

  test("VH-01.4 storage that fills up while tagging gives full and leaves neither record", async () => {
    const { database, diagrams } = browserWithVersions();
    await diagrams.save("blog", bytesOf("document"), blogSummary);
    const connection = await database();
    const versions = new BrowserVersions({ database: async () => fillingUp(connection) });

    const error = await rejection(versions.tag("blog", { name: "Release", note: "" }));

    expect(error.problem).toBe("full");
    expect(await countVersionRecords(connection)).toEqual([0, 0]);
  });
});

/** The database with no room for a version's document: its summary is written, its bytes not. */
function fillingUp(database: IDBDatabase): IDBDatabase {
  return {
    transaction: (names: string[], mode: IDBTransactionMode) => {
      const transaction = database.transaction(names, mode);
      const openStore = transaction.objectStore.bind(transaction);
      transaction.objectStore = (name) => {
        const store = openStore(name);
        if (name === storeNames.versionDocuments) {
          store.add = () => {
            throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
          };
        }
        return store;
      };
      return transaction;
    },
  } as unknown as IDBDatabase;
}

describe("browser database upgrade", () => {
  test("VH-01.4 a version 2 database opens as version 3 with its diagram, draft and link", async () => {
    const databaseFactory = new IDBFactory();
    const request = databaseFactory.open("dbtablesketch", 2);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("diagramSummaries", { keyPath: "id" });
      request.result.createObjectStore("diagramDocuments");
      request.result.createObjectStore("recoveryDrafts", { keyPath: "diagramId" });
      request.result.createObjectStore("fileLinks", { keyPath: "diagramId" });
    };
    const versionTwo = await requestResult(request);
    const transaction = versionTwo.transaction([...versionTwo.objectStoreNames], "readwrite");
    const written = transactionDone(transaction);
    const link = {
      diagramId: "blog",
      fileHandle: { kind: "file", name: "blog.dbts.json" } as unknown as FileSystemFileHandle,
      folderHandle: null,
      fileName: "blog.dbts.json",
      stamp: null,
    };
    transaction.objectStore("diagramSummaries").put(blogSummary);
    transaction.objectStore("diagramDocuments").put(bytesOf("document"), "blog");
    transaction
      .objectStore("recoveryDrafts")
      .put({ diagramId: "blog", bytes: bytesOf("draft"), writtenAt: "2026-12-23T10:05:00.000Z" });
    transaction.objectStore("fileLinks").put(link);
    await written;
    versionTwo.close();

    const database = await openBrowserDatabase(databaseFactory);
    expect(database.version).toBe(3);
    const connection = async () => database;
    const diagrams = new BrowserStorage({ database: connection });
    expect(await diagrams.list()).toEqual([blogSummary]);
    expect(textOf(await diagrams.load("blog"))).toBe("document");
    const draft = await new RecoveryDrafts(connection).read("blog");
    expect(draft && textOf(draft.bytes)).toBe("draft");
    expect(await new FileLinks(connection).read("blog")).toEqual(link);

    const versions = new BrowserVersions({ database: connection });
    const tagged = await versions.tag("blog", { name: "Release", note: "" });
    expect(await versions.list("blog")).toEqual([tagged]);
  });
});
