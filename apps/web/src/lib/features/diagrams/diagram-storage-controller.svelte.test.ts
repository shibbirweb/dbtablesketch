// The storage controller with the real core in a worker, IndexedDB from fake-indexeddb and fake
// File System Access handles.
import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, test, vi } from "vitest";

import blogFileText from "../../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import newerBlogFileText from "../../../../../../packages/file-format/fixtures/newer/blog-version-9.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { messages } from "#lib/i18n/en.ts";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { openBrowserDatabase, sharedDatabaseConnection } from "#lib/storage/browser-database.ts";
import { BrowserStorage } from "#lib/storage/browser-storage.ts";
import { FileLinks, type FileLink } from "#lib/storage/file-links.ts";
import {
  FileStorage,
  openedFileFromFile,
  type FileSystemAccess,
  type OpenedFile,
} from "#lib/storage/file-storage.ts";
import { RecoveryDrafts } from "#lib/storage/recovery-drafts.ts";
import { ServerStorage } from "#lib/storage/server-storage.ts";
import { StorageError, type StorageAdapter } from "#lib/storage/storage-adapter.ts";
import { StoragePersistence } from "#lib/storage/storage-persistence.svelte.ts";

import { DiagramStorageController } from "./diagram-storage-controller.svelte.ts";
import type { FileChangedNotice } from "./file-changed-notice.ts";
import { makeDiagramCopy } from "./make-diagram-copy.ts";
import { describeSaveStatus } from "./save-places.ts";
import { describeSavedTime } from "./saved-time.ts";

const blogId = (JSON.parse(blogFileText) as { id: string }).id;
/** The blog diagram with autosave off (`autosave_seconds: null`, DM-03.4): only Save saves. */
const blogWithAutosaveOffText = blogFileText.replace(
  '"autosave_seconds": 20',
  '"autosave_seconds": null',
);

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function textOf(bytes: ArrayBuffer | Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

type FakeHandleOptions = {
  /**
   * granted: allowed already; read_only: allowed to read, asked to write; asked: the browser asks
   * and the user allows; denied: refused.
   */
  permission?: "granted" | "read_only" | "asked" | "denied";
  /** The file was moved or deleted: writing fails with NotFoundError. */
  isMissing?: boolean;
  /** Where "permission" (a request) and "write" are noted, to check their order. */
  events?: string[];
};

/**
 * A file handle that keeps what is written to it. Its last modified time changes only when the
 * file is written, here or on disk (`changeOnDisk`), as a browser reports it.
 */
function fakeFileHandle(name: string, options: FakeHandleOptions = {}) {
  const writes: string[] = [];
  const disk = { text: "", lastModified: Date.parse("2026-11-30T12:00:01.000Z") };
  const handle = {
    kind: "file",
    name,
    getFile: async () => new File([disk.text], name, { lastModified: disk.lastModified }),
    createWritable: async () => {
      if (options.isMissing) {
        throw new DOMException("", "NotFoundError");
      }
      options.events?.push("write");
      let written = "";
      return {
        write: async (bytes: ArrayBuffer) => {
          written += textOf(bytes);
        },
        close: async () => {
          writes.push(written);
          disk.text = written;
          disk.lastModified += 1_000;
        },
        abort: async () => undefined,
      };
    },
    queryPermission: async ({ mode }: { mode: string }) =>
      (options.permission ?? "granted") === "granted" ||
      (options.permission === "read_only" && mode === "read")
        ? "granted"
        : "prompt",
    requestPermission: async () => {
      options.events?.push("permission");
      return options.permission === "denied" ? "denied" : "granted";
    },
  } as unknown as FileSystemFileHandle;
  /** Another program writes the file. */
  function changeOnDisk(text: string): void {
    disk.text = text;
    disk.lastModified += 1_000;
  }
  return { handle, writes, options, changeOnDisk };
}

/**
 * FileLinks over the test database. The browser stores real handles in IndexedDB, but fake ones
 * hold functions that cannot be cloned, so this keeps them aside and stores their names instead.
 */
class HandleKeepingFileLinks extends FileLinks {
  readonly #handles = new Map<
    string,
    { fileHandle: FileSystemFileHandle; folderHandle: FileSystemDirectoryHandle | null }
  >();

  override async read(diagramId: string): Promise<FileLink | null> {
    const link = await super.read(diagramId);
    const handles = this.#handles.get(diagramId);
    return link && handles ? { ...link, ...handles } : link;
  }

  override async write(link: FileLink): Promise<void> {
    this.#handles.set(link.diagramId, {
      fileHandle: link.fileHandle,
      folderHandle: link.folderHandle,
    });
    const storedFileHandle = { kind: "file", name: link.fileHandle.name };
    const storedFolderHandle = link.folderHandle
      ? { kind: "directory", name: link.folderHandle.name }
      : null;
    await super.write({
      ...link,
      fileHandle: storedFileHandle as unknown as FileSystemFileHandle,
      folderHandle: storedFolderHandle as unknown as FileSystemDirectoryHandle | null,
    });
  }
}

/**
 * A folder chosen in Save as > This device (D9): it finds the files already in it and makes the
 * ones Save as asks for, each a fake file handle.
 */
function fakeFolder(name: string, existingFileNames: string[] = []) {
  const files = new Map<string, ReturnType<typeof fakeFileHandle>>();
  for (const fileName of existingFileNames) {
    files.set(fileName, fakeFileHandle(fileName));
  }
  const handle = {
    kind: "directory",
    name,
    getFileHandle: async (fileName: string, options: { create?: boolean } = {}) => {
      let file = files.get(fileName);
      if (!file && options.create) {
        file = fakeFileHandle(fileName);
        files.set(fileName, file);
      }
      if (!file) {
        throw new DOMException("", "NotFoundError");
      }
      return file.handle;
    },
    queryPermission: async () => "granted",
    requestPermission: async () => "granted",
  } as unknown as FileSystemDirectoryHandle;
  return { handle, files };
}

function fileAccess(options: { canWriteFiles: boolean }) {
  const downloads: { fileName: string; text: string }[] = [];
  /** The folder the next folder window answers; null cancels the window. */
  const folderWindow: { folder: ReturnType<typeof fakeFolder> | null } = {
    folder: fakeFolder("Projects"),
  };
  const access: FileSystemAccess = {
    chooseFileWithInput: async () => null,
    download: (bytes, fileName) => downloads.push({ fileName, text: textOf(bytes) }),
    ...(options.canWriteFiles
      ? {
          showOpenFilePicker: async () => [],
          showSaveFilePicker: async () => fakeFileHandle("picked.dbts.json").handle,
          showDirectoryPicker: async () => {
            if (!folderWindow.folder) {
              throw new DOMException("", "AbortError");
            }
            return folderWindow.folder.handle;
          },
        }
      : {}),
  };
  return { access, downloads, folderWindow };
}

const sessions: CoreSession[] = [];

/** One browser (its IndexedDB); `openPage()` is a fresh page load with its own core. */
function browser(
  options: {
    canWriteFiles?: boolean;
    storageBlocked?: boolean;
    persistence?: StoragePersistence;
    /** Static mode's autosave (PG-17), off unless a test turns it on; server mode ignores it. */
    isAutosaveOn?: () => boolean;
    /** Server mode (SV-06.9): saved diagrams on this fake server instead of IndexedDB. */
    server?: ReturnType<typeof fakeDiagramServer>;
    /** How long after the last change autosave runs; 5 milliseconds unless a test sets it. */
    autosaveQuietMilliseconds?: number;
    /**
     * Server mode: how long one of the diagram's `autosave_seconds` lasts; 10 milliseconds (so 20
     * seconds wait 200) unless a test sets it.
     */
    autosaveSecondMilliseconds?: number;
    /** Server mode: called after each successful server save (DM-01.6). */
    afterServerSave?: (diagramId: string) => void;
    /** Called when the linked file is found changed on disk. */
    onFileChanged?: (notice: FileChangedNotice) => void;
  } = {},
) {
  const databaseFactory = new IDBFactory();
  const files = fileAccess({ canWriteFiles: options.canWriteFiles ?? false });
  const clock = { time: "2026-11-30T12:00:00.000Z" };
  const database = sharedDatabaseConnection(() =>
    openBrowserDatabase(options.storageBlocked ? undefined : databaseFactory),
  );
  // One per browser: its handles stand for the ones the browser keeps across page loads.
  const fileLinks = new HandleKeepingFileLinks(database);
  return {
    files,
    clock,
    fileLinks,
    recoveryDrafts: new RecoveryDrafts(database),
    async openPage() {
      const session = new CoreSession(startCoreWorker());
      sessions.push(session);
      await session.start("test");
      const server = options.server;
      const storage: StorageAdapter = server
        ? new ServerStorage({ fetchFunction: server.fetchFunction })
        : new BrowserStorage({ database });
      const controller = new DiagramStorageController({
        session,
        storage,
        files: new FileStorage(files.access),
        fileLinks,
        recoveryDrafts: new RecoveryDrafts(database),
        now: () => clock.time,
        persistence: options.persistence,
        isAutosaveOn: options.isAutosaveOn,
        // Short waits so the tests do not sleep for a second (the timing has its own tests).
        autosaveQuietMilliseconds: options.autosaveQuietMilliseconds ?? 5,
        autosaveLongestWaitMilliseconds: Math.max(200, options.autosaveQuietMilliseconds ?? 0),
        autosaveSecondMilliseconds: options.autosaveSecondMilliseconds ?? 10,
        isServerStorage: server !== undefined,
        afterServerSave: options.afterServerSave,
        onFileChanged: options.onFileChanged,
      });
      return { session, storage, controller };
    },
  };
}

/**
 * A server holding one diagram at revision 1 (SV-06.9), answering `/api/diagrams` as the real one
 * does for the requests the controller sends, and recording every save. `failure` makes the next
 * requests fail (SV-06.11): `offline` throws as `fetch` does without a network, `server_error`
 * answers 500; `created` holds the diagrams made with `POST` (SV-06.10's copy).
 */
function fakeDiagramServer(documentText: string) {
  const stored = { text: documentText, revision: 1, updatedAt: "2026-12-16T10:00:00Z" };
  const saves: Array<{ baseRevision: number; text: string }> = [];
  const created = new Map<string, { text: string; revision: number }>();
  const failure: { kind: "offline" | "server_error" | null } = { kind: null };
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  /** Another tab or browser saves the diagram: the stored revision moves on. */
  function saveElsewhere(text: string): void {
    stored.text = text;
    stored.revision += 1;
  }
  /** The answer the next `PUT` waits for before it is sent (a slow save, DM-03.7). */
  let heldAnswer: Promise<void> | null = null;
  /**
   * Holds the answer to the next `PUT`: the save is recorded and stored at once, as the server does
   * on receiving it, and answered only once the returned `release` is called.
   */
  function holdNextSave(): () => void {
    let release!: () => void;
    heldAnswer = new Promise<void>((resolve) => {
      release = resolve;
    });
    return release;
  }
  const fetchFunction = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const address = new URL(String(input), "http://server.test");
    const method = init?.method ?? "GET";
    if (failure.kind === "offline") {
      throw new TypeError("Failed to fetch");
    }
    if (failure.kind === "server_error") {
      return json(500, { error: { code: "internal", message: "The database is busy." } });
    }
    if (method === "POST" && address.pathname === "/api/diagrams") {
      const text = new TextDecoder().decode(init?.body as ArrayBuffer);
      const { id } = JSON.parse(text) as { id: string };
      created.set(id, { text, revision: 1 });
      return json(201, { id, revision: 1, updated_at: stored.updatedAt });
    }
    if (method === "GET" && address.pathname === "/api/diagrams") {
      const document = JSON.parse(stored.text) as { id: string; name: string; dialect: string };
      return json(200, [
        {
          id: document.id,
          name: document.name,
          dialect: document.dialect,
          table_count: 3,
          revision: stored.revision,
          updated_at: stored.updatedAt,
        },
      ]);
    }
    if (method === "GET") {
      return new Response(
        `{"revision":${stored.revision},"updated_at":"${stored.updatedAt}","document":${stored.text}}`,
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (method === "PUT") {
      const baseRevision = Number(address.searchParams.get("base_revision"));
      const text = new TextDecoder().decode(init?.body as ArrayBuffer);
      saves.push({ baseRevision, text });
      if (baseRevision !== stored.revision) {
        return json(409, {
          error: { code: "revision_conflict", message: "Changed.", revision: stored.revision },
        });
      }
      stored.text = text;
      stored.revision += 1;
      const answer = json(200, { revision: stored.revision, updated_at: stored.updatedAt });
      const waitingAnswer = heldAnswer;
      heldAnswer = null;
      if (waitingAnswer) {
        await waitingAnswer;
      }
      return answer;
    }
    return json(500, { error: { code: "internal", message: "Not in this fake." } });
  }) as typeof fetch;
  return { stored, saves, created, failure, saveElsewhere, holdNextSave, fetchFunction };
}

function openedFile(
  name: string,
  text: string,
  handle: FileSystemFileHandle | null = null,
): OpenedFile {
  return { name, bytes: bytesOf(text), handle, stamp: null };
}

/**
 * The core's worker crashed and restarted (CR-02.4), as CoreCrashRecovery does it: the old core
 * is gone with the document and its undo history, then the controller reopens the diagram.
 */
async function crashAndRestartCore(page: {
  session: CoreSession;
  controller: DiagramStorageController;
}): Promise<void> {
  page.controller.noteCrash();
  await page.session.restart(startCoreWorker(), "test");
  await page.controller.reopenAfterCrash();
}

/** Opens a linked file from the computer, with the stamp the browser reports (PG-09.7). */
async function openLinkedFile(
  controller: DiagramStorageController,
  linked: ReturnType<typeof fakeFileHandle>,
  text: string,
): Promise<void> {
  linked.changeOnDisk(text);
  await controller.openFile(await openedFileFromFile(await linked.handle.getFile(), linked.handle));
}

/** Save as > Browser: the first Save of a diagram opened from elsewhere (PG-11.3). */
async function saveInBrowser(controller: DiagramStorageController) {
  return controller.saveAs({ place: "browser", fileName: "Blog" });
}

/** Long enough for a waiting autosave to have run, when a test checks that none did. */
/** Diagram settings with only autosave changed (DM-05.6), as the dialog applies it. */
async function applyAutosaveSeconds(
  controller: DiagramStorageController,
  autosaveSeconds: number | null,
): Promise<void> {
  const before = await controller.readSettingsValues();
  await controller.applySettings(before, { ...before, autosaveSeconds });
}

async function waitLongerThanAutosave(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 100));
}

const savedWithoutProblems = { outcome: "saved", result: { ok: true, fileProblem: null } };

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

describe("DiagramStorageController", () => {
  test("PG-08.1 Save writes the diagram to browser storage; the next page load restores it exactly", async () => {
    const thisBrowser = browser();
    const firstPage = await thisBrowser.openPage();
    await firstPage.controller.openFile(openedFile("blog.dbts.json", blogFileText));
    expect(firstPage.controller.status).toBe("ready");
    expect(firstPage.controller.savedAt).toBeNull();

    expect(await saveInBrowser(firstPage.controller)).toEqual(savedWithoutProblems);
    expect(firstPage.controller.savedAt).toBe("2026-11-30T12:00:00.000Z");
    expect(firstPage.controller.hasUnsavedChanges).toBe(false);
    expect(await firstPage.controller.save()).toEqual({ ok: true, fileProblem: null });

    const nextPage = await thisBrowser.openPage();
    expect(await nextPage.storage.list()).toEqual([
      {
        id: blogId,
        name: "Blog",
        dialect: "postgresql",
        tableCount: 2,
        savedAt: "2026-11-30T12:00:00.000Z",
      },
    ]);
    await nextPage.controller.openSaved(blogId);
    expect(nextPage.controller.status).toBe("ready");
    expect(nextPage.controller.diagramName).toBe("Blog");
    expect(nextPage.controller.savedAt).toBe("2026-11-30T12:00:00.000Z");
    expect(textOf(await nextPage.session.serialize())).toBe(blogFileText);
  });

  test("opening a diagram that is not saved in this browser reports not_found", async () => {
    const { controller } = await browser().openPage();
    await controller.openSaved("missing");
    expect(controller.status).toBe("not_found");
  });

  test("a file that is not a diagram fails to open with the file format's message", async () => {
    const { controller } = await browser().openPage();
    await controller.openFile(openedFile("notes.json", '{"hello": 1}'));
    expect(controller.status).toBe("failed");
    expect(controller.loadProblem).toContain("not a DBTableSketch diagram");
  });

  test("PG-08.5 Save with blocked browser storage reports the problem and keeps the changes unsaved", async () => {
    const { controller } = await browser({ storageBlocked: true }).openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    expect(await saveInBrowser(controller)).toEqual({
      outcome: "saved",
      result: { ok: false, reason: "storage", problem: "blocked" },
    });
    expect(controller.storageProblem).toBe("blocked");
    expect(controller.hasUnsavedChanges).toBe(true);
  });

  test("PG-08.5 Download still downloads the file when browser storage is blocked", async () => {
    const blockedBrowser = browser({ storageBlocked: true });
    const { controller } = await blockedBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    expect(await controller.saveAs({ place: "download", fileName: "Blog" })).toEqual({
      outcome: "saved",
      result: { ok: false, reason: "storage", problem: "blocked", downloadedAs: "Blog.dbts.json" },
    });
    expect(blockedBrowser.files.downloads).toEqual([
      { fileName: "Blog.dbts.json", text: blogFileText },
    ]);
  });

  test("PG-09.2 Save writes back to the opened .dbts.json file where the browser allows it", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller } = await thisBrowser.openPage();
    const opened = fakeFileHandle("blog.dbts.json");
    await controller.openFile(openedFile("blog.dbts.json", blogFileText, opened.handle));

    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });

    expect(opened.writes).toEqual([blogFileText]);
    expect(thisBrowser.files.downloads).toEqual([]);
  });

  test("PG-09.1 an SQL file opens as a new diagram named after the file, and Save as never writes over the SQL file", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller } = await thisBrowser.openPage();
    const sqlFile = fakeFileHandle("shop.sql");
    await controller.openFile(
      openedFile(
        "shop.sql",
        "CREATE TABLE `customers` (`id` int NOT NULL AUTO_INCREMENT, PRIMARY KEY (`id`)) ENGINE=InnoDB;",
        sqlFile.handle,
      ),
    );
    expect(controller.status).toBe("ready");
    expect(controller.diagramName).toBe("shop");
    expect(controller.link).toBeNull();
    expect(await controller.saveAs({ place: "device", fileName: "shop" })).toEqual(
      savedWithoutProblems,
    );
    expect(controller.linkedFile).toEqual({ folderName: "Projects", fileName: "shop.dbts.json" });
    expect(sqlFile.writes).toEqual([]);
  });

  test("PG-09.2 Save as > Download downloads a .dbts.json file where the browser cannot write files", async () => {
    const thisBrowser = browser({ canWriteFiles: false });
    const { controller } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));

    expect(await controller.saveAs({ place: "download", fileName: "Blog" })).toEqual(
      savedWithoutProblems,
    );
    expect(thisBrowser.files.downloads).toEqual([
      { fileName: "Blog.dbts.json", text: blogFileText },
    ]);
  });

  test("PG-09.3 the saved file is pretty-printed with stable key order: saving twice gives identical files", async () => {
    const thisBrowser = browser({ canWriteFiles: false });
    const { controller } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));

    await controller.saveAs({ place: "download", fileName: "Blog" });
    await controller.save();

    const [first, second] = thisBrowser.files.downloads.map((download) => download.text);
    expect(second).toBe(first);
    expect(first).toBe(blogFileText);
    expect(first).toMatch(/^\{\n {2}"format": "dbtablesketch",\n {2}"format_version": 8,\n/);
    expect(first?.endsWith("}\n")).toBe(true);
  });

  test("a file from a newer format version opens, but Save and Save as refuse it", async () => {
    const thisBrowser = browser({ canWriteFiles: false });
    const { controller, session } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", newerBlogFileText));
    expect(controller.status).toBe("ready");
    expect(session.isReadOnly).toBe(true);
    expect(await controller.save()).toEqual({ ok: false, reason: "read_only" });
    expect(await controller.saveAs({ place: "download", fileName: "Blog" })).toEqual({
      outcome: "saved",
      result: { ok: false, reason: "read_only" },
    });
    expect(thisBrowser.files.downloads).toEqual([]);
  });

  test("VH-05.4 the open document is read with its unsaved changes, which stay unsaved", async () => {
    const { controller, session } = await browser().openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await saveInBrowser(controller);
    await controller.rename("Company blog");
    const { revision, history } = session;
    const bytes = await controller.readOpenDocument();
    expect(JSON.parse(new TextDecoder().decode(bytes)).name).toBe("Company blog");
    expect(controller.hasUnsavedChanges).toBe(true);
    expect(session.revision).toBe(revision);
    expect(session.history).toEqual(history);
  });

  test("VH-05.4 a newer app's file, which cannot be serialized, is read as it was opened", async () => {
    const { controller } = await browser().openPage();
    await controller.openFile(openedFile("blog.dbts.json", newerBlogFileText));
    expect(new TextDecoder().decode(await controller.readOpenDocument())).toBe(newerBlogFileText);
  });

  test("PG-08.8 the first browser save asks the browser to keep the app's storage once per page", async () => {
    let persistCalls = 0;
    const persistence = new StoragePersistence({
      storageManager: {
        persist: async () => {
          persistCalls += 1;
          return true;
        },
        persisted: async () => false,
      },
      memory: null,
    });
    const page = await browser({ persistence }).openPage();
    await page.controller.openFile(openedFile("blog.dbts.json", blogFileText));
    expect(persistCalls).toBe(0);

    await saveInBrowser(page.controller);
    await page.controller.save();

    expect(persistCalls).toBe(1);
    expect(persistence.isRefused).toBe(false);
  });

  test("PG-11.1 Save as to This device asks for a folder and links the file in it", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const firstPage = await thisBrowser.openPage();
    await firstPage.controller.openFile(openedFile("blog.dbts.json", blogFileText));

    thisBrowser.files.folderWindow.folder = null;
    expect(await firstPage.controller.saveAs({ place: "device", fileName: "Blog" })).toEqual({
      outcome: "cancelled",
    });
    expect(firstPage.controller.link).toBeNull();
    expect(await firstPage.storage.list()).toEqual([]);

    const folder = fakeFolder("Projects");
    thisBrowser.files.folderWindow.folder = folder;
    expect(await firstPage.controller.saveAs({ place: "device", fileName: "Blog" })).toEqual(
      savedWithoutProblems,
    );
    expect(folder.files.get("Blog.dbts.json")?.writes).toEqual([blogFileText]);
    expect(firstPage.controller.linkedFile).toEqual({
      folderName: "Projects",
      fileName: "Blog.dbts.json",
    });
    expect(firstPage.controller.savePlace).toBe("device");
    expect(textOf(await firstPage.storage.load(blogId))).toBe(blogFileText);

    const nextPage = await thisBrowser.openPage();
    await nextPage.controller.openSaved(blogId);
    expect(nextPage.controller.linkedFile).toEqual({
      folderName: "Projects",
      fileName: "Blog.dbts.json",
    });
    await nextPage.controller.rename("Company blog");
    expect(await nextPage.controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(folder.files.get("Blog.dbts.json")?.writes[1]).toContain('"name": "Company blog"');
  });

  test("PG-11.1 a name already in the folder asks Replace first", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller, storage } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    const folder = fakeFolder("Projects", ["Blog.dbts.json"]);
    thisBrowser.files.folderWindow.folder = folder;

    expect(await controller.saveAs({ place: "device", fileName: "Blog" })).toEqual({
      outcome: "asking",
    });
    expect(controller.replaceQuestion).toEqual({
      fileName: "Blog.dbts.json",
      folderName: "Projects",
    });
    controller.cancelReplace();
    expect(controller.replaceQuestion).toBeNull();
    expect(controller.link).toBeNull();
    expect(folder.files.get("Blog.dbts.json")?.writes).toEqual([]);
    expect(await storage.list()).toEqual([]);

    expect(await controller.saveAs({ place: "device", fileName: "Blog.dbts.json" })).toEqual({
      outcome: "asking",
    });
    expect(await controller.replaceFile()).toEqual(savedWithoutProblems);
    expect(controller.replaceQuestion).toBeNull();
    expect(folder.files.get("Blog.dbts.json")?.writes).toEqual([blogFileText]);
    expect(controller.linkedFile).toEqual({ folderName: "Projects", fileName: "Blog.dbts.json" });
  });

  test("PG-11.1 Save as to Browser drops the link", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller } = await thisBrowser.openPage();
    const linked = fakeFileHandle("blog.dbts.json");
    await openLinkedFile(controller, linked, blogFileText);
    expect(controller.savePlace).toBe("device");

    expect(await saveInBrowser(controller)).toEqual(savedWithoutProblems);

    expect(controller.link).toBeNull();
    expect(controller.savePlace).toBe("browser");
    expect(await thisBrowser.fileLinks.list()).toEqual([]);
    await controller.rename("Company blog");
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(linked.writes).toEqual([]);
  });

  test("PG-11.1 Download keeps the diagram in the browser and downloads it on every Save (D4)", async () => {
    const thisBrowser = browser({ canWriteFiles: false });
    const firstPage = await thisBrowser.openPage();
    await firstPage.controller.openFile(openedFile("blog.dbts.json", blogFileText));

    expect(await firstPage.controller.saveAs({ place: "download", fileName: "orders" })).toEqual(
      savedWithoutProblems,
    );
    expect(firstPage.controller.savePlace).toBe("download");
    expect(textOf(await firstPage.storage.load(blogId))).toBe(blogFileText);
    expect(thisBrowser.files.downloads.map((download) => download.fileName)).toEqual([
      "orders.dbts.json",
    ]);

    const nextPage = await thisBrowser.openPage();
    expect((await nextPage.storage.list())[0]?.downloadFileName).toBe("orders.dbts.json");
    await nextPage.controller.openSaved(blogId);
    expect(nextPage.controller.savePlace).toBe("download");
    await nextPage.controller.rename("Company blog");
    expect(await nextPage.controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(thisBrowser.files.downloads).toHaveLength(2);
    expect(thisBrowser.files.downloads[1]?.fileName).toBe("orders.dbts.json");
    expect(thisBrowser.files.downloads[1]?.text).toContain('"name": "Company blog"');
  });

  test("PG-11.2 Save as moves the diagram's save place", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller, storage } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    const folder = fakeFolder("Projects");
    thisBrowser.files.folderWindow.folder = folder;

    await saveInBrowser(controller);
    expect(controller.savePlace).toBe("browser");

    await controller.saveAs({ place: "device", fileName: "Blog" });
    expect(controller.savePlace).toBe("device");
    expect(folder.files.get("Blog.dbts.json")?.writes).toHaveLength(1);

    await controller.saveAs({ place: "download", fileName: "Blog" });
    expect(controller.savePlace).toBe("download");
    expect(controller.link).toBeNull();
    expect(thisBrowser.files.downloads).toHaveLength(1);

    await saveInBrowser(controller);
    expect(controller.savePlace).toBe("browser");
    expect(controller.downloadFileName).toBeNull();
    expect((await storage.list())[0]?.downloadFileName).toBeUndefined();
    await controller.rename("Company blog");
    await controller.save();
    expect(thisBrowser.files.downloads).toHaveLength(1);
    expect(folder.files.get("Blog.dbts.json")?.writes).toHaveLength(1);
  });

  test("PG-11.3 the status names the place and Save on a never saved diagram asks for Save as", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller, storage } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    expect(controller.saveStatus).toEqual({ kind: "never_saved" });

    expect(await controller.save()).toEqual({ ok: false, reason: "never_saved" });
    expect(await storage.list()).toEqual([]);

    await saveInBrowser(controller);
    expect(controller.saveStatus).toEqual({
      kind: "saved",
      place: "browser",
      fileName: null,
      savedAt: "2026-11-30T12:00:00.000Z",
    });
    await controller.rename("Company blog");
    expect(controller.saveStatus).toEqual({ kind: "unsaved", place: "browser", fileName: null });

    await controller.saveAs({ place: "device", fileName: "Blog" });
    expect(controller.saveStatus).toEqual({
      kind: "saved",
      place: "device",
      fileName: "Blog.dbts.json",
      savedAt: "2026-11-30T12:00:00.000Z",
    });
  });

  test("PG-08.3 a change gets a recovery draft without being marked saved; the next visit offers to restore it", async () => {
    const thisBrowser = browser();
    const firstPage = await thisBrowser.openPage();
    await firstPage.controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await saveInBrowser(firstPage.controller);

    thisBrowser.clock.time = "2026-11-30T12:05:00.000Z";
    await firstPage.controller.rename("Company blog");
    firstPage.controller.noteChange();
    await firstPage.controller.flushDraft();
    // The draft is written with mark_saved: false, so the change is still unsaved.
    expect(firstPage.session.isDirty).toBe(true);
    expect(firstPage.controller.hasUnsavedChanges).toBe(true);

    const nextPage = await thisBrowser.openPage();
    await nextPage.controller.openSaved(blogId);
    expect(nextPage.controller.diagramName).toBe("Blog");
    expect(nextPage.controller.recoveryDraft).not.toBeNull();

    await nextPage.controller.restoreRecoveryDraft();
    expect(nextPage.controller.diagramName).toBe("Company blog");
    expect(nextPage.controller.hasUnsavedChanges).toBe(true);
    expect(nextPage.controller.recoveryDraft).toBeNull();

    // Save keeps the restored changes and drops the draft.
    await nextPage.controller.save();
    const lastPage = await thisBrowser.openPage();
    await lastPage.controller.openSaved(blogId);
    expect(lastPage.controller.diagramName).toBe("Company blog");
    expect(lastPage.controller.recoveryDraft).toBeNull();
  });

  test("CR-02.4 after a crash the diagram reopens from this visit's recovery draft and stays unsaved", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openPage();
    await page.controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await saveInBrowser(page.controller);

    thisBrowser.clock.time = "2026-11-30T12:05:00.000Z";
    await page.controller.rename("Company blog");
    page.controller.noteChange();
    await page.controller.flushDraft();

    await crashAndRestartCore(page);
    expect(page.controller.status).toBe("ready");
    expect(page.controller.diagramName).toBe("Company blog");
    expect(page.controller.hasUnsavedChanges).toBe(true);
    expect(page.session.history.canUndo).toBe(false);
  });

  test("CR-02.4 after a crash with no draft the diagram reopens from the bytes last opened, still unsaved", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openPage();
    await page.controller.openFile(openedFile("blog.dbts.json", blogFileText));
    // A change in the last second before the crash has no draft yet, so it is lost.
    await page.controller.rename("Company blog");

    await crashAndRestartCore(page);
    expect(page.controller.status).toBe("ready");
    expect(page.controller.diagramName).toBe("Blog");
    expect(page.controller.hasUnsavedChanges).toBe(true);
    expect(textOf(await page.session.serialize())).toBe(blogFileText);
  });

  test("CR-02.4 after a crash the diagram reopens from the bytes last saved, with nothing unsaved", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openPage();
    await page.controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await page.controller.rename("Company blog");
    thisBrowser.clock.time = "2026-11-30T12:05:00.000Z";
    await saveInBrowser(page.controller);

    await crashAndRestartCore(page);
    expect(page.controller.status).toBe("ready");
    expect(page.controller.diagramName).toBe("Company blog");
    expect(page.controller.hasUnsavedChanges).toBe(false);
  });

  test("CR-02.4 a recovery draft from an earlier visit is not used after a crash", async () => {
    const thisBrowser = browser();
    const firstPage = await thisBrowser.openPage();
    await firstPage.controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await saveInBrowser(firstPage.controller);
    thisBrowser.clock.time = "2026-11-30T12:05:00.000Z";
    await firstPage.controller.rename("Company blog");
    firstPage.controller.noteChange();
    await firstPage.controller.flushDraft();

    thisBrowser.clock.time = "2026-11-30T12:10:00.000Z";
    const nextPage = await thisBrowser.openPage();
    await nextPage.controller.openSaved(blogId);
    expect(nextPage.controller.recoveryDraft).not.toBeNull();

    await crashAndRestartCore(nextPage);
    expect(nextPage.controller.status).toBe("ready");
    expect(nextPage.controller.diagramName).toBe("Blog");
    expect(nextPage.controller.hasUnsavedChanges).toBe(false);
  });

  test("PG-09.5 a diagram opened from a file stays linked after the page is opened again", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const firstPage = await thisBrowser.openPage();
    const linked = fakeFileHandle("blog.dbts.json");
    await firstPage.controller.openFile(openedFile("blog.dbts.json", blogFileText, linked.handle));
    expect(firstPage.controller.linkedFile).toEqual({
      folderName: null,
      fileName: "blog.dbts.json",
    });
    await firstPage.controller.save();

    const nextPage = await thisBrowser.openPage();
    await nextPage.controller.openSaved(blogId);
    expect(nextPage.controller.linkedFile).toEqual({
      folderName: null,
      fileName: "blog.dbts.json",
    });
    expect(nextPage.controller.link?.stamp).not.toBeNull();
    await nextPage.controller.rename("Company blog");
    expect(await nextPage.controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(linked.writes).toHaveLength(2);
    expect(linked.writes[1]).toContain('"name": "Company blog"');
  });

  test("PG-09.6 Save on a linked diagram writes browser storage and the file in the saved file format", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller, storage } = await thisBrowser.openPage();
    const linked = fakeFileHandle("blog.dbts.json");
    await controller.openFile(openedFile("blog.dbts.json", blogFileText, linked.handle));

    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });

    expect(linked.writes).toEqual([blogFileText]);
    expect(textOf(await storage.load(blogId))).toBe(blogFileText);
    expect(controller.hasUnsavedChanges).toBe(false);
    expect(thisBrowser.files.downloads).toEqual([]);
  });

  test("PG-09.6 a refused permission or a missing file still saves browser storage and reports the file problem", async () => {
    const refusingBrowser = browser({ canWriteFiles: true });
    const refusingPage = await refusingBrowser.openPage();
    const refused = fakeFileHandle("blog.dbts.json", { permission: "denied" });
    await refusingPage.controller.openFile(
      openedFile("blog.dbts.json", blogFileText, refused.handle),
    );
    expect(await refusingPage.controller.save()).toEqual({
      ok: true,
      fileProblem: "permission_denied",
    });
    expect(refused.writes).toEqual([]);
    expect(textOf(await refusingPage.storage.load(blogId))).toBe(blogFileText);
    expect(refusingPage.controller.savedAt).toBe("2026-11-30T12:00:00.000Z");
    expect(refusingPage.controller.hasUnsavedChanges).toBe(true);

    const missingBrowser = browser({ canWriteFiles: true });
    const missingPage = await missingBrowser.openPage();
    const missing = fakeFileHandle("blog.dbts.json", { isMissing: true });
    await missingPage.controller.openFile(
      openedFile("blog.dbts.json", blogFileText, missing.handle),
    );
    expect(await missingPage.controller.save()).toEqual({
      ok: true,
      fileProblem: "file_missing",
    });
    expect(textOf(await missingPage.storage.load(blogId))).toBe(blogFileText);
    expect(missingPage.controller.hasUnsavedChanges).toBe(true);

    // Save as, which the message offers, saves it again in the folder the user picks.
    const folder = fakeFolder("Projects");
    missingBrowser.files.folderWindow.folder = folder;
    expect(await missingPage.controller.saveAs({ place: "device", fileName: "blog" })).toEqual(
      savedWithoutProblems,
    );
    expect(folder.files.get("blog.dbts.json")?.writes).toEqual([blogFileText]);
    expect(missingPage.controller.linkedFile).toEqual({
      folderName: "Projects",
      fileName: "blog.dbts.json",
    });
    expect(missingPage.controller.hasUnsavedChanges).toBe(false);
  });

  test("PG-09.9 Save asks the write permission before the diagram is serialized", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller, session } = await thisBrowser.openPage();
    const events: string[] = [];
    const linked = fakeFileHandle("blog.dbts.json", { permission: "asked", events });
    await controller.openFile(openedFile("blog.dbts.json", blogFileText, linked.handle));
    const serialize = session.serialize.bind(session);
    session.serialize = (...serializeArguments) => {
      events.push("serialize");
      return serialize(...serializeArguments);
    };

    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });

    expect(events).toEqual(["permission", "serialize", "write"]);
  });

  test("PG-09.9 the recovery draft stays until the file is written", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller } = await thisBrowser.openPage();
    const linked = fakeFileHandle("blog.dbts.json", { permission: "denied" });
    await controller.openFile(openedFile("blog.dbts.json", blogFileText, linked.handle));
    await controller.rename("Company blog");
    controller.noteChange();
    await controller.flushDraft();
    expect(await thisBrowser.recoveryDrafts.read(blogId)).not.toBeNull();

    expect(await controller.save()).toEqual({ ok: true, fileProblem: "permission_denied" });
    expect(await thisBrowser.recoveryDrafts.read(blogId)).not.toBeNull();
    expect(controller.hasUnsavedChanges).toBe(true);

    linked.options.permission = "granted";
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(linked.writes).toHaveLength(1);
    expect(await thisBrowser.recoveryDrafts.read(blogId)).toBeNull();
    expect(controller.hasUnsavedChanges).toBe(false);
  });

  test("PG-09.7 Save asks first when the linked file changed on disk and writes nothing", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller, storage } = await thisBrowser.openPage();
    const linked = fakeFileHandle("blog.dbts.json");
    await openLinkedFile(controller, linked, blogFileText);
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    await controller.rename("Company blog");
    controller.noteChange();
    await controller.flushDraft();
    linked.changeOnDisk(blogFileText.replace('"Blog"', '"Blog from elsewhere"'));

    expect(await controller.save()).toEqual({
      ok: false,
      reason: "file_changed",
      fileName: "blog.dbts.json",
    });

    expect(controller.fileChangedQuestion).toEqual({ fileName: "blog.dbts.json" });
    expect(linked.writes).toHaveLength(1);
    expect(textOf(await storage.load(blogId))).toBe(blogFileText);
    expect(controller.hasUnsavedChanges).toBe(true);
    expect(await thisBrowser.recoveryDrafts.read(blogId)).not.toBeNull();

    controller.cancelFileChanged();
    expect(controller.fileChangedQuestion).toBeNull();
    expect(linked.writes).toHaveLength(1);
  });

  test("PG-09.7 Overwrite writes the file after the question", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller } = await thisBrowser.openPage();
    const linked = fakeFileHandle("blog.dbts.json");
    await openLinkedFile(controller, linked, blogFileText);
    await controller.rename("Company blog");
    linked.changeOnDisk("changed elsewhere");
    expect(await controller.save()).toMatchObject({ ok: false, reason: "file_changed" });

    expect(await controller.overwriteChangedFile()).toEqual({ ok: true, fileProblem: null });

    expect(controller.fileChangedQuestion).toBeNull();
    expect(linked.writes).toHaveLength(1);
    expect(linked.writes[0]).toContain('"name": "Company blog"');
    expect(controller.hasUnsavedChanges).toBe(false);
    // The written file is the one the app knows now: the next Save does not ask.
    await controller.rename("Team blog");
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(linked.writes).toHaveLength(2);
  });

  test("PG-09.7 Open the file's version shows the file's diagram and keeps it in browser storage too", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller, storage } = await thisBrowser.openPage();
    const linked = fakeFileHandle("blog.dbts.json");
    await openLinkedFile(controller, linked, blogFileText);
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    await controller.rename("Company blog");
    const fileVersionText = blogFileText.replace(
      /"name": "[^"]*"/,
      '"name": "Blog from elsewhere"',
    );
    linked.changeOnDisk(fileVersionText);
    expect(await controller.save()).toMatchObject({ ok: false, reason: "file_changed" });

    controller.noteChange();
    await controller.flushDraft();
    thisBrowser.clock.time = "2026-11-30T12:05:00.000Z";

    await controller.openFileVersion();

    expect(controller.status).toBe("ready");
    expect(controller.fileChangedQuestion).toBeNull();
    expect(controller.diagramName).toBe("Blog from elsewhere");
    // As on the design preview: the file's version is saved in the browser too.
    expect(controller.hasUnsavedChanges).toBe(false);
    expect(controller.savedAt).toBe("2026-11-30T12:05:00.000Z");
    expect(textOf(await storage.load(blogId))).toBe(fileVersionText);
    expect(await thisBrowser.recoveryDrafts.read(blogId)).toBeNull();
    expect(controller.linkedFile).toEqual({ folderName: null, fileName: "blog.dbts.json" });
    expect(linked.writes).toHaveLength(1);
    // The file's version is the one the app knows now: Save writes the file without asking.
    await controller.rename("Team blog");
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(linked.writes).toHaveLength(2);
    expect(linked.writes[1]).toContain('"name": "Team blog"');
  });

  test("PG-09.7 a diagram opened from the list tells that its file changed on disk", async () => {
    const notices: FileChangedNotice[] = [];
    const thisBrowser = browser({
      canWriteFiles: true,
      onFileChanged: (notice) => notices.push(notice),
    });
    const firstPage = await thisBrowser.openPage();
    const linked = fakeFileHandle("blog.dbts.json");
    await openLinkedFile(firstPage.controller, linked, blogFileText);
    expect(await firstPage.controller.save()).toEqual({ ok: true, fileProblem: null });

    const openFromList = async () => {
      const { controller } = await thisBrowser.openPage();
      await controller.openSaved(blogId);
      await controller.tellWhenFileChanged();
      return controller;
    };
    await openFromList();
    expect(notices).toEqual([]);

    linked.changeOnDisk(blogFileText.replace('"name": "Blog"', '"name": "Blog from elsewhere"'));
    // Without permission to read the file nothing is said, and the browser is not asked.
    linked.options.events = [];
    linked.options.permission = "asked";
    await openFromList();
    expect(notices).toEqual([]);
    expect(linked.options.events).toEqual([]);

    linked.options.permission = "read_only";
    const controller = await openFromList();
    expect(notices).toEqual([{ foundBy: "opening", fileName: "blog.dbts.json" }]);
    expect(linked.options.events).toEqual([]);
    expect(controller.diagramName).toBe("Blog");
    // Everything in the browser was in the file, so its version can open at once.
    expect(controller.hasChangesMissingFromFile).toBe(false);
    await controller.openFileVersion();
    expect(controller.diagramName).toBe("Blog from elsewhere");
    await openFromList();
    expect(notices).toHaveLength(1);
  });

  test("PG-09.7 changes that only the browser holds are not dropped without asking", async () => {
    const thisBrowser = browser({ canWriteFiles: true, isAutosaveOn: () => true });
    const firstPage = await thisBrowser.openPage();
    const linked = fakeFileHandle("blog.dbts.json");
    await openLinkedFile(firstPage.controller, linked, blogFileText);
    expect(await firstPage.controller.save()).toEqual({ ok: true, fileProblem: null });
    linked.changeOnDisk(blogFileText.replace('"Blog"', '"Blog from elsewhere"'));
    // Autosave leaves the changed file alone, so this name is in the browser only.
    thisBrowser.clock.time = "2026-11-30T12:05:00.000Z";
    await firstPage.controller.rename("Company blog");
    firstPage.controller.noteChange();
    await vi.waitFor(() => {
      expect(firstPage.controller.savedAt).toBe("2026-11-30T12:05:00.000Z");
      expect(firstPage.controller.isSaving).toBe(false);
    });

    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);
    expect(controller.hasUnsavedChanges).toBe(false);
    expect(controller.hasChangesMissingFromFile).toBe(true);
  });

  test("PG-09.8 Unlink file stops writing to the file and removes the link", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const firstPage = await thisBrowser.openPage();
    const linked = fakeFileHandle("blog.dbts.json");
    await openLinkedFile(firstPage.controller, linked, blogFileText);
    expect(await firstPage.controller.save()).toEqual({ ok: true, fileProblem: null });

    expect(await firstPage.controller.unlinkFile()).toBe("blog.dbts.json");

    expect(firstPage.controller.link).toBeNull();
    expect(firstPage.controller.linkedFile).toBeNull();
    expect(await thisBrowser.fileLinks.list()).toEqual([]);
    await firstPage.controller.rename("Company blog");
    expect(await firstPage.controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(linked.writes).toHaveLength(1);
    expect(await firstPage.controller.unlinkFile()).toBeNull();

    const nextPage = await thisBrowser.openPage();
    await nextPage.controller.openSaved(blogId);
    expect(nextPage.controller.diagramName).toBe("Company blog");
    expect(nextPage.controller.linkedFile).toBeNull();
  });

  test("PG-09.8 Save as to another file moves the link", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller } = await thisBrowser.openPage();
    const first = fakeFileHandle("blog.dbts.json", { isMissing: true });
    await openLinkedFile(controller, first, blogFileText);
    const folder = fakeFolder("Projects");
    thisBrowser.files.folderWindow.folder = folder;

    expect(await controller.saveAs({ place: "device", fileName: "orders" })).toEqual(
      savedWithoutProblems,
    );
    expect(controller.linkedFile).toEqual({ folderName: "Projects", fileName: "orders.dbts.json" });
    expect((await thisBrowser.fileLinks.read(blogId))?.fileName).toBe("orders.dbts.json");

    await controller.rename("Company blog");
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    const moved = folder.files.get("orders.dbts.json");
    expect(moved?.writes).toHaveLength(2);
    expect(moved?.writes[1]).toContain('"name": "Company blog"');
  });

  test("an SQL file opened from the computer is never linked", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller } = await thisBrowser.openPage();
    const sqlFile = fakeFileHandle("shop.sql");
    await controller.openFile(
      openedFile(
        "shop.sql",
        "CREATE TABLE `customers` (`id` int NOT NULL AUTO_INCREMENT, PRIMARY KEY (`id`)) ENGINE=InnoDB;",
        sqlFile.handle,
      ),
    );
    expect(controller.link).toBeNull();
    expect(controller.linkedFile).toBeNull();
    // PG-11.3: a diagram from an SQL file was never saved, so its first Save opens Save as.
    expect(await controller.save()).toEqual({ ok: false, reason: "never_saved" });
    expect(await saveInBrowser(controller)).toEqual(savedWithoutProblems);
    expect(sqlFile.writes).toEqual([]);
    expect(await thisBrowser.fileLinks.list()).toEqual([]);
  });

  test("PG-09.1 a schema.rb opened from the computer is named after the file and never linked", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller } = await thisBrowser.openPage();
    const schemaFile = fakeFileHandle("schema.rb");
    await controller.openFile(
      openedFile(
        "schema.rb",
        'ActiveRecord::Schema[8.1].define(version: 1) do\n  create_table "customers"\nend\n',
        schemaFile.handle,
      ),
    );
    expect(controller.diagramName).toBe("schema");
    expect(controller.link).toBeNull();
    expect(await saveInBrowser(controller)).toEqual(savedWithoutProblems);
    expect(schemaFile.writes).toEqual([]);
  });

  test("PG-17.1 an edit in a browser diagram saves itself", async () => {
    const thisBrowser = browser({ isAutosaveOn: () => true });
    const { controller, storage } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await saveInBrowser(controller);

    thisBrowser.clock.time = "2026-11-30T12:05:00.000Z";
    await controller.rename("Company blog");
    controller.noteChange();
    expect(controller.saveStatus.kind).toBe("unsaved");

    await vi.waitFor(() => expect(controller.hasUnsavedChanges).toBe(false));
    expect(textOf(await storage.load(blogId))).toContain('"name": "Company blog"');
    expect(controller.saveStatus).toEqual({
      kind: "saved",
      place: "browser",
      fileName: null,
      savedAt: "2026-11-30T12:05:00.000Z",
    });
  });

  test("SV-06.9 in server mode autosave saves with the opened revision, only with unsaved changes", async () => {
    const server = fakeDiagramServer(blogFileText);
    const thisBrowser = browser({ server });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);
    expect(controller.status).toBe("ready");
    expect(controller.savePlace).toBe("server");
    expect(controller.saveStatus).toEqual({
      kind: "saved",
      place: "server",
      fileName: null,
      savedAt: "2026-12-16T10:00:00Z",
    });

    // Nothing changed: the timer runs, but no save is sent.
    controller.noteChange();
    await waitLongerThanAutosave();
    expect(server.saves).toEqual([]);

    await controller.rename("Company blog");
    controller.noteChange();
    await vi.waitFor(() => expect(controller.hasUnsavedChanges).toBe(false));
    expect(server.saves.map((save) => save.baseRevision)).toEqual([1]);
    expect(server.stored.text).toContain('"name": "Company blog"');

    // The next save sends the revision the first one answered.
    await controller.rename("Team blog");
    controller.noteChange();
    await vi.waitFor(() => expect(controller.hasUnsavedChanges).toBe(false));
    expect(server.saves.map((save) => save.baseRevision)).toEqual([1, 2]);
    expect(server.stored.revision).toBe(3);
  });

  test("DM-03.1 in server mode Save of a diagram the server does not have creates it there, never asking where", async () => {
    const server = fakeDiagramServer(blogFileText);
    const thisBrowser = browser({ server });
    const { controller } = await thisBrowser.openPage();
    const newDiagramId = "01a2291d-7571-713d-9fe5-000000000001";
    await controller.openFile(
      openedFile("blog.dbts.json", blogFileText.replace(blogId, newDiagramId)),
    );
    expect(controller.status).toBe("ready");
    // Never saved on the server, yet Save's place is the server: no Save as.
    expect(controller.savePlace).toBe("server");
    expect(controller.saveStatus.kind).toBe("unsaved");

    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect([...server.created.keys()]).toEqual([newDiagramId]);
    expect(server.saves).toEqual([]);
    expect(controller.saveStatus.kind).toBe("saved");
  });

  test("PG-04.4 PG-17.4 in server mode autosave leaves a diagram from a link alone until Save created it", async () => {
    const server = fakeDiagramServer(blogFileText);
    const thisBrowser = browser({ server });
    const { controller } = await thisBrowser.openPage();
    const newDiagramId = "01a2291d-7571-713d-9fe5-000000000002";
    await controller.openFile(
      openedFile("blog.dbts.json", blogFileText.replace(blogId, newDiagramId)),
      { isLinkDraft: true },
    );
    await controller.rename("Company blog");
    expect(controller.canAutosave).toBe(false);
    expect(controller.savesBeforeLeaving).toBe(false);
    controller.noteChange();
    await controller.saveWhenHidden();
    await waitLongerThanAutosave();
    expect([...server.created.keys()]).toEqual([]);

    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect([...server.created.keys()]).toEqual([newDiagramId]);
    expect(controller.canAutosave).toBe(true);
  });

  test("DM-03.1 in server mode Save sends no request without unsaved changes, then one PUT after an edit", async () => {
    // Autosave is off in the diagram: only Save can send anything.
    const server = fakeDiagramServer(blogWithAutosaveOffText);
    const thisBrowser = browser({ server });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);
    const savedStatus = controller.saveStatus;
    expect(savedStatus.kind).toBe("saved");

    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(server.saves).toEqual([]);
    expect(server.created.size).toBe(0);
    expect(controller.saveStatus).toEqual(savedStatus);

    await controller.rename("Company blog");
    controller.noteChange();
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(server.saves.map((save) => save.baseRevision)).toEqual([1]);
    expect(server.stored.text).toContain('"name": "Company blog"');

    // Saved again with nothing changed: still the one request.
    await controller.save();
    expect(server.saves).toHaveLength(1);
  });

  test("DM-03.2 in server mode the save status reads unsaved changes, saving..., then saved with the time", async () => {
    // Autosave off, so only this Save runs.
    const server = fakeDiagramServer(blogWithAutosaveOffText);
    const thisBrowser = browser({ server });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);
    const now = new Date("2026-12-16T10:00:00Z");
    expect(describeSaveStatus(controller.saveStatus, now)).toBe(
      messages.savedAgo(describeSavedTime("2026-12-16T10:00:00Z", now)),
    );

    await controller.rename("Company blog");
    controller.noteChange();
    expect(describeSaveStatus(controller.saveStatus, now)).toBe(messages.saveStatus.unsaved);

    thisBrowser.clock.time = "2026-12-16T10:05:00.000Z";
    const saving = controller.save();
    expect(describeSaveStatus(controller.saveStatus, now)).toBe(messages.saveStatus.saving);
    await saving;
    expect(controller.saveStatus).toEqual({
      kind: "saved",
      place: "server",
      fileName: null,
      savedAt: "2026-12-16T10:05:00.000Z",
    });
    const later = new Date("2026-12-16T10:05:00Z");
    expect(describeSaveStatus(controller.saveStatus, later)).toBe(
      messages.savedAgo(describeSavedTime("2026-12-16T10:05:00Z", later)),
    );
  });

  test("DM-03.3 in server mode autosave saves a second after a burst of edits, and at least every 20 seconds while editing goes on", async () => {
    const server = fakeDiagramServer(blogFileText);
    // Real lengths: a second's quiet wait and the diagram's 20 seconds, on a fake clock.
    const thisBrowser = browser({
      server,
      autosaveQuietMilliseconds: 1000,
      autosaveSecondMilliseconds: 1000,
    });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);
    expect(controller.autosaveSeconds).toBe(20);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      // A burst: five edits 200 milliseconds apart, then editing stops.
      for (let edit = 1; edit <= 5; edit += 1) {
        await controller.rename(`Blog ${edit}`);
        controller.noteChange();
        await vi.advanceTimersByTimeAsync(200);
      }
      await vi.advanceTimersByTimeAsync(700);
      expect(server.saves).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(100);
      await vi.waitFor(() => expect(server.saves).toHaveLength(1));
      await vi.waitFor(() => expect(controller.hasUnsavedChanges).toBe(false));
      await vi.advanceTimersByTimeAsync(60_000);
      expect(server.saves).toHaveLength(1);

      // 60 seconds of steady editing, an edit every half second, never leave a quiet second.
      for (let elapsed = 0; elapsed < 60_000; elapsed += 500) {
        await controller.rename(`Blog at ${elapsed}`);
        controller.noteChange();
        await vi.advanceTimersByTimeAsync(500);
      }
      await vi.waitFor(() => expect(server.saves.length).toBeGreaterThanOrEqual(1 + 3));
    } finally {
      controller.stopAutosave();
      vi.useRealTimers();
    }
  });

  test("DM-01.6 afterServerSave runs once the save has answered, with the revision it answered", async () => {
    const server = fakeDiagramServer(blogFileText);
    const revisionsAfterSave: Array<number | null> = [];
    let storage: ServerStorage | null = null;
    const thisBrowser = browser({
      server,
      afterServerSave: (diagramId) =>
        revisionsAfterSave.push(storage?.revisionOf(diagramId) ?? null),
    });
    const page = await thisBrowser.openPage();
    storage = page.storage as ServerStorage;
    await page.controller.openSaved(blogId);
    expect(revisionsAfterSave).toEqual([]);

    await page.controller.rename("Company blog");
    expect(await page.controller.save()).toEqual({ ok: true, fileProblem: null });

    expect(server.saves).toHaveLength(1);
    expect(revisionsAfterSave).toEqual([2]);
  });

  test("DM-01.6 an afterServerSave that throws leaves the save saved", async () => {
    const server = fakeDiagramServer(blogFileText);
    const thisBrowser = browser({
      server,
      afterServerSave: () => {
        throw new Error("thumbnail failed");
      },
    });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);

    await controller.rename("Company blog");

    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(controller.storageProblem).toBeNull();
    expect(controller.hasUnsavedChanges).toBe(false);
  });

  test("DM-03.7 a Save and an autosave never overlap: edits made during a save go in the next save with the revision the first answered", async () => {
    const server = fakeDiagramServer(blogFileText);
    const thisBrowser = browser({ server });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);
    expect(controller.canAutosave).toBe(true);

    await controller.rename("Company blog");
    const release = server.holdNextSave();
    const saving = controller.save();
    await vi.waitFor(() => expect(server.saves).toHaveLength(1));

    // An edit while the save runs, then the autosave (the tab is hidden): it waits for the Save.
    await controller.rename("Team blog");
    const autosaving = controller.saveWhenHidden();
    await waitLongerThanAutosave();
    expect(server.saves).toHaveLength(1);

    release();
    expect(await saving).toEqual({ ok: true, fileProblem: null });
    await autosaving;
    expect(server.saves.map((save) => save.baseRevision)).toEqual([1, 2]);
    expect(server.stored.revision).toBe(3);
    expect(server.stored.text).toContain('"name": "Team blog"');
    expect(controller.conflictQuestion).toBeNull();
    expect(controller.storageProblem).toBeNull();
    expect(controller.hasUnsavedChanges).toBe(false);
  });

  test("DM-03.7 a burst of edits during a slow save gives one more save, not a 409", async () => {
    const server = fakeDiagramServer(blogFileText);
    const thisBrowser = browser({ server });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);

    const release = server.holdNextSave();
    await controller.rename("Blog 0");
    controller.noteChange();
    await vi.waitFor(() => expect(server.saves).toHaveLength(1));

    // A burst while the first autosave waits for its answer; Save is pressed in the middle.
    let pressedSave: Promise<unknown> = Promise.resolve();
    for (let edit = 1; edit <= 6; edit += 1) {
      await controller.rename(`Blog ${edit}`);
      controller.noteChange();
      if (edit === 3) {
        pressedSave = controller.save();
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(server.saves).toHaveLength(1);

    release();
    await pressedSave;
    await vi.waitFor(() => expect(controller.hasUnsavedChanges).toBe(false));
    await controller.waitForSaves();
    await waitLongerThanAutosave();
    expect(server.saves.map((save) => save.baseRevision)).toEqual([1, 2]);
    expect(server.stored.text).toContain('"name": "Blog 6"');
    expect(controller.conflictQuestion).toBeNull();
    expect(controller.storageProblem).toBeNull();
  });

  test("DM-03.6 saveBeforeLeaving saves unsaved changes when autosave is on and waits for a running save", async () => {
    const server = fakeDiagramServer(blogFileText);
    const thisBrowser = browser({ server });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);
    expect(controller.savesBeforeLeaving).toBe(true);

    await controller.rename("Company blog");
    const release = server.holdNextSave();
    const saving = controller.save();
    await vi.waitFor(() => expect(server.saves).toHaveLength(1));
    await controller.rename("Team blog");
    controller.noteChange();
    const leaving = controller.saveBeforeLeaving();
    await waitLongerThanAutosave();
    expect(server.saves).toHaveLength(1);

    release();
    await saving;
    expect(await leaving).toBe(true);
    expect(server.saves.map((save) => save.baseRevision)).toEqual([1, 2]);
    expect(server.stored.text).toContain('"name": "Team blog"');
    expect(controller.hasUnsavedChanges).toBe(false);

    // Nothing unsaved: leaving sends nothing.
    expect(await controller.saveBeforeLeaving()).toBe(true);
    expect(server.saves).toHaveLength(2);

    // A save that fails leaves the changes unsaved, so the editor asks instead of leaving.
    await controller.rename("Shop blog");
    server.failure.kind = "server_error";
    expect(await controller.saveBeforeLeaving()).toBe(false);
    expect(controller.hasUnsavedChanges).toBe(true);
    controller.stopAutosave();
  });

  test("DM-03.6 savesBeforeLeaving is false with autosave off and in static mode", async () => {
    const server = fakeDiagramServer(blogWithAutosaveOffText);
    const serverBrowser = browser({ server });
    const onServer = await serverBrowser.openPage();
    await onServer.controller.openSaved(blogId);
    expect(onServer.controller.canAutosave).toBe(false);
    expect(onServer.controller.savesBeforeLeaving).toBe(false);

    // Static mode with its autosave switch on still asks before leaving (PG-08.7).
    const staticBrowser = browser({ isAutosaveOn: () => true });
    const { controller } = await staticBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    expect(await saveInBrowser(controller)).toEqual(savedWithoutProblems);
    expect(controller.canAutosave).toBe(true);
    expect(controller.savesBeforeLeaving).toBe(false);
    controller.stopAutosave();
  });

  test("DM-03.4 a new diagram has autosave on at 20 seconds, stored in its settings", async () => {
    const server = fakeDiagramServer(blogFileText);
    const thisBrowser = browser({ server });
    const { session, controller } = await thisBrowser.openPage();
    await session.create("Shop", "postgresql");
    expect(session.autosaveSeconds).toBe(20);
    expect(controller.autosaveSeconds).toBe(20);
    const document = JSON.parse(textOf(await session.serialize({ markSaved: false }))) as {
      settings: { autosave_seconds: number | null };
    };
    expect(document.settings.autosave_seconds).toBe(20);
  });

  test("DM-03.4 with autosave off only Save saves, and the status says unsaved changes until then", async () => {
    const server = fakeDiagramServer(blogWithAutosaveOffText);
    const thisBrowser = browser({
      server,
      autosaveQuietMilliseconds: 1000,
      autosaveSecondMilliseconds: 1000,
    });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);
    expect(controller.autosaveSeconds).toBeNull();
    expect(controller.canAutosave).toBe(false);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      for (let elapsed = 0; elapsed < 30_000; elapsed += 500) {
        await controller.rename(`Blog at ${elapsed}`);
        controller.noteChange();
        await vi.advanceTimersByTimeAsync(500);
      }
      await vi.advanceTimersByTimeAsync(120_000);
      expect(server.saves).toEqual([]);
      expect(controller.saveStatus.kind).toBe("unsaved");
      expect(describeSaveStatus(controller.saveStatus, new Date())).toBe(
        messages.saveStatus.unsaved,
      );
    } finally {
      vi.useRealTimers();
    }

    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(server.saves).toHaveLength(1);
    expect(server.stored.text).toContain('"autosave_seconds": null');
    expect(controller.saveStatus.kind).toBe("saved");
  });

  test("DM-05.6 Diagram settings changes the autosave interval and turns it off, taking effect at once", async () => {
    const server = fakeDiagramServer(blogFileText);
    const thisBrowser = browser({
      server,
      autosaveQuietMilliseconds: 1000,
      autosaveSecondMilliseconds: 1000,
    });
    const { session, controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);
    expect(controller.autosaveSeconds).toBe(20);
    /** Edits every half second for the given time, never leaving a quiet second. */
    async function editSteadily(milliseconds: number): Promise<void> {
      for (let elapsed = 0; elapsed < milliseconds; elapsed += 500) {
        await controller.rename(`Blog at ${elapsed}`);
        controller.noteChange();
        await vi.advanceTimersByTimeAsync(500);
      }
    }
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      // 20 to 1 minute: steady editing saves once a minute, not every 20 seconds.
      await applyAutosaveSeconds(controller, 60);
      expect(controller.autosaveSeconds).toBe(60);
      controller.noteChange();
      await editSteadily(59_000);
      expect(server.saves).toHaveLength(0);
      await editSteadily(1000);
      await vi.waitFor(() => expect(server.saves).toHaveLength(1));
      expect(server.stored.text).toContain('"autosave_seconds": 60');

      // Off: a waiting autosave is dropped, and nothing saves by itself any more.
      await editSteadily(10_000);
      await applyAutosaveSeconds(controller, null);
      expect(controller.autosaveSeconds).toBeNull();
      controller.noteChange();
      await editSteadily(10_000);
      await vi.advanceTimersByTimeAsync(120_000);
      expect(server.saves).toHaveLength(1);
      expect(controller.saveStatus.kind).toBe("unsaved");

      // On again at 20 seconds with unsaved changes: the save follows at once.
      await applyAutosaveSeconds(controller, 20);
      await vi.advanceTimersByTimeAsync(1000);
      await vi.waitFor(() => expect(server.saves).toHaveLength(2));
    } finally {
      controller.stopAutosave();
      vi.useRealTimers();
    }

    // One Apply is one undo step: name, line notation and autosave come back together.
    const before = await controller.readSettingsValues();
    await controller.applySettings(before, {
      ...before,
      name: "Team blog",
      relationshipStyle: "crows_foot",
      autosaveSeconds: 300,
    });
    expect(controller.autosaveSeconds).toBe(300);
    await session.undo();
    expect(controller.diagramName).not.toBe("Team blog");
    expect(controller.relationshipStyle).toBe("labels");
    expect(session.autosaveSeconds).toBe(20);
  });

  test("DM-05.6 static mode keeps autosave out of Diagram settings", async () => {
    const thisBrowser = browser();
    const { controller, session } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await applyAutosaveSeconds(controller, null);
    expect(session.autosaveSeconds).toBe(20);
    expect(session.history.canUndo).toBe(false);
  });

  test("SV-06.9 in server mode hiding the tab with unsaved changes saves at once", async () => {
    const server = fakeDiagramServer(blogFileText);
    // The quiet wait is a minute, so only the hidden tab's save can send the request.
    const thisBrowser = browser({ server, autosaveQuietMilliseconds: 60_000 });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);

    // Hidden without unsaved changes: nothing is sent.
    await controller.saveWhenHidden();
    expect(server.saves).toEqual([]);

    await controller.rename("Company blog");
    controller.noteChange();
    await controller.saveWhenHidden();
    expect(server.saves.map((save) => save.baseRevision)).toEqual([1]);
    expect(controller.hasUnsavedChanges).toBe(false);
    controller.stopAutosave();
  });

  test("SV-06.9 in server mode a hidden tab does not save while autosave is off", async () => {
    const server = fakeDiagramServer(blogWithAutosaveOffText);
    const thisBrowser = browser({ server });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);

    await controller.rename("Company blog");
    controller.noteChange();
    await controller.saveWhenHidden();
    expect(server.saves).toEqual([]);
    expect(controller.hasUnsavedChanges).toBe(true);
  });

  test("SV-06.10 a revision conflict asks Reload or Save as a copy and pauses autosave", async () => {
    const server = fakeDiagramServer(blogFileText);
    const thisBrowser = browser({ server });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);
    server.saveElsewhere(blogFileText.replace('"name": "Blog"', '"name": "Other tab blog"'));

    await controller.rename("Company blog");
    controller.noteChange();
    await vi.waitFor(() => expect(controller.conflictQuestion).toEqual({ storedRevision: 2 }));
    expect(controller.isConflictDialogOpen).toBe(true);
    expect(controller.storageProblem).toBe("conflict");
    expect(controller.hasUnsavedChanges).toBe(true);
    expect(controller.canAutosave).toBe(false);
    expect(controller.saveStatus).toEqual({
      kind: "not_saved",
      place: "server",
      fileName: null,
      reason: messages.storageProblems.conflict,
    });

    // Autosave waits for the answer: more edits send nothing, and the server keeps its version.
    await controller.rename("Team blog");
    controller.noteChange();
    await waitLongerThanAutosave();
    expect(server.saves.map((save) => save.baseRevision)).toEqual([1]);
    expect(server.stored.revision).toBe(2);
    expect(server.stored.text).toContain('"name": "Other tab blog"');

    // Closed without an answer, the question waits; Save writes nothing and shows it again.
    controller.closeConflictDialog();
    expect(controller.isConflictDialogOpen).toBe(false);
    expect(await controller.save()).toEqual({ ok: false, reason: "storage", problem: "conflict" });
    expect(controller.isConflictDialogOpen).toBe(true);
    expect(server.saves).toHaveLength(1);
  });

  test("VH-01.2 saving for a version writes unsaved changes, and nothing when all is saved", async () => {
    const { controller, storage, session } = await browser().openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    expect(await controller.saveForVersion()).toEqual({ ok: false, reason: "never_saved" });
    await saveInBrowser(controller);
    const save = vi.spyOn(storage, "save");
    expect(await controller.saveForVersion()).toEqual({ ok: true, fileProblem: null });
    expect(save).not.toHaveBeenCalled();
    // An edit still on its way to the core is saved too.
    void session.apply("Rename diagram", [{ op: "diagram.update", set: { name: "Company blog" } }]);
    expect(await controller.saveForVersion()).toEqual({ ok: true, fileProblem: null });
    expect(save).toHaveBeenCalledOnce();
    expect(textOf(await storage.load(blogId))).toContain('"name": "Company blog"');
  });

  test("VH-01.2 saving for a version waits for the save that runs", async () => {
    const { controller, storage } = await browser().openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await saveInBrowser(controller);
    await controller.rename("Company blog");
    // The running save has the edit, but has not written it yet.
    const writeToStorage = storage.save.bind(storage);
    let letSaveWrite!: () => void;
    const mayWrite = new Promise<void>((resolve) => {
      letSaveWrite = resolve;
    });
    const save = vi.spyOn(storage, "save").mockImplementation(async (...saved) => {
      await mayWrite;
      await writeToStorage(...saved);
    });
    const runningSave = controller.save();
    await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
    let isAnswered = false;
    const savingForVersion = controller.saveForVersion().then((result) => {
      isAnswered = true;
      return result;
    });
    await waitLongerThanAutosave();
    expect(isAnswered).toBe(false);
    letSaveWrite();
    expect(await savingForVersion).toEqual({ ok: true, fileProblem: null });
    expect((await runningSave).ok).toBe(true);
    expect(save).toHaveBeenCalledOnce();
    expect(textOf(await storage.load(blogId))).toContain('"name": "Company blog"');
  });

  test("VH-01.2 a conflict on tagging asks the question a save asks", async () => {
    const server = fakeDiagramServer(blogWithAutosaveOffText);
    const { controller } = await browser({ server }).openPage();
    await controller.openSaved(blogId);
    controller.reportVersionConflict(
      new StorageError("conflict", "Changed.", { storedRevision: 2 }),
    );
    expect(controller.conflictQuestion).toEqual({ storedRevision: 2 });
    expect(controller.isConflictDialogOpen).toBe(true);
    // Until it is answered nothing is saved for a version, though nothing is unsaved here.
    controller.closeConflictDialog();
    expect(controller.hasUnsavedChanges).toBe(false);
    expect(await controller.saveForVersion()).toEqual({
      ok: false,
      reason: "storage",
      problem: "conflict",
    });
    expect(controller.isConflictDialogOpen).toBe(true);
    expect(server.saves).toEqual([]);
  });

  test("SV-06.10 Reload opens the stored revision and drops this tab's changes", async () => {
    const server = fakeDiagramServer(blogFileText);
    const thisBrowser = browser({ server });
    const { controller, session, storage } = await thisBrowser.openPage();
    await controller.openSaved(blogId);
    server.saveElsewhere(blogFileText.replace('"name": "Blog"', '"name": "Other tab blog"'));
    await controller.rename("Company blog");
    controller.noteChange();
    await vi.waitFor(() => expect(controller.conflictQuestion).not.toBeNull());
    await controller.flushDraft();

    await controller.reloadStoredVersion();
    expect(controller.status).toBe("ready");
    expect(controller.conflictQuestion).toBeNull();
    expect(controller.isConflictDialogOpen).toBe(false);
    expect(session.diagramName).toBe("Other tab blog");
    expect(controller.hasUnsavedChanges).toBe(false);
    expect(controller.storageProblem).toBeNull();
    expect(controller.saveStatus.kind).toBe("saved");
    expect((storage as ServerStorage).revisionOf(blogId)).toBe(2);
    expect(await thisBrowser.recoveryDrafts.read(blogId)).toBeNull();

    // Autosave runs again, from the stored revision.
    await controller.rename("Team blog");
    controller.noteChange();
    await vi.waitFor(() => expect(controller.hasUnsavedChanges).toBe(false));
    expect(server.saves.map((save) => save.baseRevision)).toEqual([1, 2]);
    expect(server.stored.text).toContain('"name": "Team blog"');
  });

  test("SV-06.10 Save as a copy creates a new diagram and leaves the stored one unchanged", async () => {
    const server = fakeDiagramServer(blogFileText);
    const thisBrowser = browser({ server });
    const { controller, session, storage } = await thisBrowser.openPage();
    await controller.openSaved(blogId);
    const otherTabText = blogFileText.replace('"name": "Blog"', '"name": "Other tab blog"');
    server.saveElsewhere(otherTabText);
    await controller.rename("Company blog");
    controller.noteChange();
    await vi.waitFor(() => expect(controller.conflictQuestion).not.toBeNull());
    await controller.flushDraft();

    const copyId = await makeDiagramCopy({
      source: session,
      startSession: async () => {
        const copySession = new CoreSession(startCoreWorker());
        sessions.push(copySession);
        await copySession.start("test");
        return copySession;
      },
      storage,
      copyName: messages.makeCopy.copyName,
      now: () => thisBrowser.clock.time,
    });
    await controller.dropChangesKeptInCopy();

    expect(copyId).not.toBe(blogId);
    expect([...server.created.keys()]).toEqual([copyId]);
    expect(server.created.get(copyId)?.text).toContain('"name": "Copy of Company blog"');
    expect(server.stored).toMatchObject({ revision: 2, text: otherTabText });
    expect(server.saves).toHaveLength(1);
    expect(controller.conflictQuestion).toBeNull();
    expect(controller.isConflictDialogOpen).toBe(false);
    expect(await thisBrowser.recoveryDrafts.read(blogId)).toBeNull();
  });

  test("SV-06.11 a failed save says not saved with the reason, keeps the changes and tries again", async () => {
    const server = fakeDiagramServer(blogFileText);
    // The longest wait is 200 milliseconds here (browser()); the app's 20 seconds has a timer test.
    const thisBrowser = browser({ server });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);

    server.failure.kind = "offline";
    await controller.rename("Company blog");
    controller.noteChange();
    await vi.waitFor(() => expect(controller.storageProblem).toBe("offline"));
    expect(controller.hasUnsavedChanges).toBe(true);
    expect(controller.saveStatus).toEqual({
      kind: "not_saved",
      place: "server",
      fileName: null,
      reason: messages.storageProblems.offline,
    });

    // A 500 says the server's own message, never the browser storage sentence.
    server.failure.kind = "server_error";
    await vi.waitFor(() => expect(controller.storageProblem).toBe("failed"));
    expect(controller.storageProblemReason).toBe("The database is busy.");
    expect(controller.saveStatus).toMatchObject({
      kind: "not_saved",
      reason: "The database is busy.",
    });
    expect(controller.hasUnsavedChanges).toBe(true);

    // Back online, the next try saves without another edit, and the status reads saved again.
    server.failure.kind = null;
    // The status reads saved once the save has finished, a moment after the changes are written.
    await vi.waitFor(() => expect(controller.saveStatus.kind).toBe("saved"));
    expect(controller.hasUnsavedChanges).toBe(false);
    expect(controller.storageProblem).toBeNull();
    expect(server.saves.map((save) => save.baseRevision)).toEqual([1]);
    expect(server.stored.text).toContain('"name": "Company blog"');

    // Saved: no more tries.
    await waitLongerThanAutosave();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(server.saves).toHaveLength(1);
  });

  test("SV-06.11 Save after a failed save tries again and clears not saved", async () => {
    const server = fakeDiagramServer(blogWithAutosaveOffText);
    const thisBrowser = browser({ server });
    const { controller } = await thisBrowser.openPage();
    await controller.openSaved(blogId);

    server.failure.kind = "server_error";
    await controller.rename("Company blog");
    expect(await controller.save()).toEqual({ ok: false, reason: "storage", problem: "failed" });
    expect(controller.saveStatus.kind).toBe("not_saved");
    // Autosave is off: nothing tries again by itself.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(server.saves).toEqual([]);

    server.failure.kind = null;
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(controller.saveStatus.kind).toBe("saved");
    expect(controller.storageProblemReason).toBeNull();
  });

  test("a failed save in static mode keeps its status words", async () => {
    const thisBrowser = browser();
    const { controller } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await saveInBrowser(controller);
    await controller.rename("Company blog");
    // Without the server the problem is the browser's, and the status stays "unsaved".
    controller.storageProblem = "failed";
    expect(controller.saveStatus.kind).toBe("unsaved");
    expect(controller.storageProblemReason).toBe(messages.storageProblems.failed);
  });

  test("a hidden tab in static mode leaves the save to the autosave timer", async () => {
    const thisBrowser = browser({ isAutosaveOn: () => true, autosaveQuietMilliseconds: 60_000 });
    const { controller, storage } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await saveInBrowser(controller);

    await controller.rename("Company blog");
    controller.noteChange();
    await controller.saveWhenHidden();
    expect(controller.hasUnsavedChanges).toBe(true);
    expect(textOf(await storage.load(blogId))).toBe(blogFileText);
    controller.stopAutosave();
  });

  test("PG-17.2 with autosave off nothing saves by itself", async () => {
    const autosave = { isOn: false };
    const thisBrowser = browser({ isAutosaveOn: () => autosave.isOn });
    const { controller, storage } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await saveInBrowser(controller);

    await controller.rename("Company blog");
    controller.noteChange();
    await waitLongerThanAutosave();
    expect(controller.hasUnsavedChanges).toBe(true);
    expect(textOf(await storage.load(blogId))).toBe(blogFileText);

    // A waiting autosave stops when Autosave is turned off.
    autosave.isOn = true;
    controller.noteChange();
    controller.stopAutosave();
    await waitLongerThanAutosave();
    expect(controller.hasUnsavedChanges).toBe(true);

    // Save works by hand as before.
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(textOf(await storage.load(blogId))).toContain('"name": "Company blog"');
  });

  test("PG-17.3 autosave never requests file permission and still writes browser storage", async () => {
    const thisBrowser = browser({ canWriteFiles: true, isAutosaveOn: () => true });
    const { controller, storage } = await thisBrowser.openPage();
    const events: string[] = [];
    // As after a reload: the browser forgot the permission and asks again on request.
    const linked = fakeFileHandle("blog.dbts.json", { permission: "asked", events });
    await openLinkedFile(controller, linked, blogFileText);

    thisBrowser.clock.time = "2026-11-30T12:05:00.000Z";
    await controller.rename("Company blog");
    controller.noteChange();
    await vi.waitFor(() => expect(controller.savedAt).toBe("2026-11-30T12:05:00.000Z"));
    expect(textOf(await storage.load(blogId))).toContain('"name": "Company blog"');
    expect(events).toEqual([]);
    expect(linked.writes).toEqual([]);
    expect(controller.isWaitingForFilePermission).toBe(true);
    expect(controller.hasUnsavedChanges).toBe(true);

    // One click on Save (or the status) asks, writes the file and resumes.
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(events).toEqual(["permission", "write"]);
    expect(controller.isWaitingForFilePermission).toBe(false);
    expect(controller.hasUnsavedChanges).toBe(false);
  });

  test("PG-17.4 autosave skips a linked file changed on disk without asking", async () => {
    const thisBrowser = browser({ canWriteFiles: true, isAutosaveOn: () => true });
    const { controller, storage } = await thisBrowser.openPage();
    const linked = fakeFileHandle("blog.dbts.json");
    await openLinkedFile(controller, linked, blogFileText);
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    const otherVersion = blogFileText.replace('"Blog"', '"Blog from elsewhere"');
    linked.changeOnDisk(otherVersion);

    thisBrowser.clock.time = "2026-11-30T12:05:00.000Z";
    await controller.rename("Company blog");
    controller.noteChange();
    await vi.waitFor(() => expect(controller.savedAt).toBe("2026-11-30T12:05:00.000Z"));
    expect(textOf(await storage.load(blogId))).toContain('"name": "Company blog"');
    expect(controller.fileChangedQuestion).toBeNull();
    expect(linked.writes).toHaveLength(1);
    expect((await linked.handle.getFile()).size).toBe(new Blob([otherVersion]).size);
    expect(controller.hasUnsavedChanges).toBe(true);

    // Save by hand asks about the changed file, as before.
    expect(await controller.save()).toMatchObject({ ok: false, reason: "file_changed" });
    // No autosave runs while the question waits.
    expect(controller.canAutosave).toBe(false);
  });

  test("PG-17.4 autosave tells once of each change of the linked file on disk", async () => {
    const notices: FileChangedNotice[] = [];
    const thisBrowser = browser({
      canWriteFiles: true,
      isAutosaveOn: () => true,
      onFileChanged: (notice) => notices.push(notice),
    });
    const { controller } = await thisBrowser.openPage();
    const linked = fakeFileHandle("blog.dbts.json");
    await openLinkedFile(controller, linked, blogFileText);
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    let minute = 0;
    const renameAndAutosave = async (diagramName: string) => {
      minute += 1;
      const savedAt = `2026-11-30T12:0${minute}:00.000Z`;
      thisBrowser.clock.time = savedAt;
      await controller.rename(diagramName);
      controller.noteChange();
      await vi.waitFor(() => {
        expect(controller.savedAt).toBe(savedAt);
        expect(controller.isSaving).toBe(false);
      });
    };
    await renameAndAutosave("Company blog");
    expect(notices).toEqual([]);

    linked.changeOnDisk(blogFileText.replace('"Blog"', '"Blog from elsewhere"'));
    await renameAndAutosave("Team blog");
    await renameAndAutosave("Our blog");
    const notice = { foundBy: "autosave", fileName: "blog.dbts.json" };
    expect(notices).toEqual([notice]);

    linked.changeOnDisk(blogFileText.replace('"Blog"', '"Blog changed once more"'));
    await renameAndAutosave("The blog");
    expect(notices).toEqual([notice, notice]);

    // The notice's button asks what Save asks.
    await controller.askAboutChangedFile();
    expect(controller.fileChangedQuestion).toEqual({ fileName: "blog.dbts.json" });
    controller.cancelFileChanged();

    // What Save asked about is known already.
    linked.changeOnDisk(blogFileText.replace('"Blog"', '"Blog changed a third time"'));
    expect(await controller.save()).toMatchObject({ ok: false, reason: "file_changed" });
    controller.cancelFileChanged();
    await renameAndAutosave("Blog again");
    expect(notices).toHaveLength(2);
  });

  test("PG-17.4 autosave says nothing of a diagram without a linked file", async () => {
    const notices: FileChangedNotice[] = [];
    const thisBrowser = browser({
      isAutosaveOn: () => true,
      onFileChanged: (notice) => notices.push(notice),
    });
    const { controller } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await saveInBrowser(controller);
    thisBrowser.clock.time = "2026-11-30T12:05:00.000Z";
    await controller.rename("Company blog");
    controller.noteChange();
    await vi.waitFor(() => expect(controller.savedAt).toBe("2026-11-30T12:05:00.000Z"));
    await controller.tellWhenFileChanged();
    await controller.askAboutChangedFile();
    expect(notices).toEqual([]);
    expect(controller.fileChangedQuestion).toBeNull();
  });

  test("PG-17.4 autosave pauses while the diagram is read-only and is off for a diagram never saved", async () => {
    const thisBrowser = browser({ isAutosaveOn: () => true });
    const { controller, session, storage } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await controller.rename("Company blog");
    expect(controller.canAutosave).toBe(false);
    controller.noteChange();
    await waitLongerThanAutosave();
    expect(await storage.list()).toEqual([]);

    await saveInBrowser(controller);
    await controller.rename("Company blog 2");
    session.isReadOnly = true;
    expect(controller.canAutosave).toBe(false);
    controller.noteChange();
    await waitLongerThanAutosave();
    expect(textOf(await storage.load(blogId))).toContain('"name": "Company blog"');
    expect(textOf(await storage.load(blogId))).not.toContain("Company blog 2");

    session.isReadOnly = false;
    controller.noteChange();
    await vi.waitFor(() => expect(controller.hasUnsavedChanges).toBe(false));
    expect(textOf(await storage.load(blogId))).toContain("Company blog 2");
  });

  test("PG-17.1 autosave never downloads a Download diagram again", async () => {
    const thisBrowser = browser({ isAutosaveOn: () => true });
    const { controller, storage } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await controller.saveAs({ place: "download", fileName: "orders" });
    expect(thisBrowser.files.downloads).toHaveLength(1);

    await controller.rename("Company blog");
    controller.noteChange();
    await vi.waitFor(() => expect(controller.hasUnsavedChanges).toBe(false));
    expect(textOf(await storage.load(blogId))).toContain('"name": "Company blog"');
    expect(thisBrowser.files.downloads).toHaveLength(1);
  });

  test("CR-02.4 a core that crashed too often shows the failure screen's message", async () => {
    const page = await browser().openPage();
    await page.controller.openFile(openedFile("blog.dbts.json", blogFileText));
    page.controller.reportCoreStopped();
    expect(page.controller.status).toBe("failed");
    expect(page.controller.loadProblem).toBe(messages.coreCrash.stoppedTooOften);
  });
});

describe("before the diagram moves to an account", () => {
  test("PG-03.4 unsaved changes are kept in the draft, and come back when it opens again", async () => {
    const visit = browser();
    const firstPage = await visit.openPage();
    await firstPage.controller.openFile(openedBlogFile());
    await firstPage.controller.rename("Company blog");
    await firstPage.controller.keepUnsavedChanges();
    firstPage.session.close();

    const nextPage = await visit.openPage();
    await nextPage.controller.openSaved(blogId);
    await nextPage.controller.restoreRecoveryDraft();
    expect(nextPage.controller.status).toBe("ready");
    expect(nextPage.controller.diagramName).toBe("Company blog");
    expect(nextPage.controller.hasUnsavedChanges).toBe(true);
  });

  test("PG-03.4 a diagram never saved is kept without a change", async () => {
    const visit = browser();
    const { controller } = await visit.openPage();
    await controller.openFile(openedBlogFile());
    await controller.keepUnsavedChanges();
    const draft = await visit.recoveryDrafts.read(blogId);
    expect(draft && textOf(draft.bytes)).toBe(blogFileText);
  });

  test("PG-03.2 nothing is written after stopWriting", async () => {
    const visit = browser({ isAutosaveOn: () => true });
    const { controller, storage } = await visit.openPage();
    await controller.openFile(openedBlogFile());
    await controller.saveAs({ place: "browser", fileName: "" });
    await controller.rename("Company blog");
    controller.noteChange();
    await controller.stopWriting();
    await storage.remove(blogId);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(await storage.list()).toEqual([]);
    expect(await visit.recoveryDrafts.read(blogId)).toBeNull();
  });
});

function openedBlogFile(): OpenedFile {
  return { name: "blog.dbts.json", bytes: bytesOf(blogFileText), handle: null, stamp: null };
}
