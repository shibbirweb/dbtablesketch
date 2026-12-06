// The storage controller with the real core in a worker, IndexedDB from fake-indexeddb and fake
// File System Access handles.
import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, test } from "vitest";

import blogFileText from "../../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import newerBlogFileText from "../../../../../../packages/file-format/fixtures/newer/blog-version-6.dbts.json?raw";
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

import { DiagramStorageController } from "./diagram-storage-controller.svelte.ts";

const blogId = (JSON.parse(blogFileText) as { id: string }).id;

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function textOf(bytes: ArrayBuffer | Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

type FakeHandleOptions = {
  /** granted: allowed already; asked: the browser asks and the user allows; denied: refused. */
  permission?: "granted" | "asked" | "denied";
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
  const disk = { text: "", lastModified: 1_000 };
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
    queryPermission: async () =>
      (options.permission ?? "granted") === "granted" ? "granted" : "prompt",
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
  readonly #handles = new Map<string, FileSystemFileHandle>();

  override async read(diagramId: string): Promise<FileLink | null> {
    const link = await super.read(diagramId);
    const fileHandle = this.#handles.get(diagramId);
    return link && fileHandle ? { ...link, fileHandle } : link;
  }

  override async write(link: FileLink): Promise<void> {
    this.#handles.set(link.diagramId, link.fileHandle);
    const storedHandle = { kind: "file", name: link.fileHandle.name };
    await super.write({ ...link, fileHandle: storedHandle as unknown as FileSystemFileHandle });
  }
}

function fileAccess(options: { canWriteFiles: boolean }) {
  const downloads: { fileName: string; text: string }[] = [];
  const pickedHandle = fakeFileHandle("picked.dbts.json");
  const access: FileSystemAccess = {
    chooseFileWithInput: async () => null,
    download: (bytes, fileName) => downloads.push({ fileName, text: textOf(bytes) }),
    ...(options.canWriteFiles
      ? {
          showOpenFilePicker: async () => [],
          showSaveFilePicker: async () => pickedHandle.handle,
        }
      : {}),
  };
  return { access, downloads, pickedHandle };
}

const sessions: CoreSession[] = [];

/** One browser (its IndexedDB); `openPage()` is a fresh page load with its own core. */
function browser(options: { canWriteFiles?: boolean; storageBlocked?: boolean } = {}) {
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
      const storage = new BrowserStorage({ database });
      const controller = new DiagramStorageController({
        session,
        storage,
        files: new FileStorage(files.access),
        fileLinks,
        recoveryDrafts: new RecoveryDrafts(database),
        now: () => clock.time,
      });
      return { session, storage, controller };
    },
  };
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

    expect(await firstPage.controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(firstPage.controller.savedAt).toBe("2026-11-30T12:00:00.000Z");
    expect(firstPage.controller.hasUnsavedChanges).toBe(false);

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
    expect(await controller.save()).toEqual({ ok: false, reason: "storage", problem: "blocked" });
    expect(controller.storageProblem).toBe("blocked");
    expect(controller.hasUnsavedChanges).toBe(true);
  });

  test("PG-09.2 Save to file writes back to the opened .dbts.json file where the browser allows it", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller } = await thisBrowser.openPage();
    const opened = fakeFileHandle("blog.dbts.json");
    await controller.openFile(openedFile("blog.dbts.json", blogFileText, opened.handle));

    const saved = await controller.saveToFile();

    expect(saved).toMatchObject({ method: "file", name: "blog.dbts.json" });
    expect(opened.writes).toEqual([blogFileText]);
    expect(thisBrowser.files.downloads).toEqual([]);
  });

  test("PG-09.1 an SQL file opens as a new diagram named after the file, and Save to file never writes over the SQL file", async () => {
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
    expect(await controller.saveToFile()).toMatchObject({
      method: "file",
      name: "picked.dbts.json",
    });
    expect(sqlFile.writes).toEqual([]);
  });

  test("PG-09.2 Save to file asks where to save a diagram that came from elsewhere", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));

    expect(await controller.saveToFile()).toMatchObject({
      method: "file",
      name: "picked.dbts.json",
    });
    expect(thisBrowser.files.pickedHandle.writes).toEqual([blogFileText]);
    // The picked file is remembered, so the next Save to file writes there without asking.
    expect(controller.link?.fileHandle).toBe(thisBrowser.files.pickedHandle.handle);
  });

  test("PG-09.2 Save to file downloads a .dbts.json file where the browser cannot write files", async () => {
    const thisBrowser = browser({ canWriteFiles: false });
    const { controller } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));

    expect(await controller.saveToFile()).toEqual({ method: "download", name: "Blog.dbts.json" });
    expect(thisBrowser.files.downloads).toEqual([
      { fileName: "Blog.dbts.json", text: blogFileText },
    ]);
  });

  test("PG-09.3 the saved file is pretty-printed with stable key order: saving twice gives identical files", async () => {
    const thisBrowser = browser({ canWriteFiles: false });
    const { controller } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", blogFileText));

    await controller.saveToFile();
    await controller.saveToFile();

    const [first, second] = thisBrowser.files.downloads.map((download) => download.text);
    expect(second).toBe(first);
    expect(first).toBe(blogFileText);
    expect(first).toMatch(/^\{\n {2}"format": "dbtablesketch",\n {2}"format_version": 5,\n/);
    expect(first?.endsWith("}\n")).toBe(true);
  });

  test("a file from a newer format version opens, but Save and Save to file refuse it", async () => {
    const thisBrowser = browser({ canWriteFiles: false });
    const { controller, session } = await thisBrowser.openPage();
    await controller.openFile(openedFile("blog.dbts.json", newerBlogFileText));
    expect(controller.status).toBe("ready");
    expect(session.isReadOnly).toBe(true);
    expect(await controller.save()).toEqual({ ok: false, reason: "read_only" });
    expect(await controller.saveToFile()).toEqual({ readOnly: true });
    expect(thisBrowser.files.downloads).toEqual([]);
  });

  test("PG-08.3 a change gets a recovery draft without being marked saved; the next visit offers to restore it", async () => {
    const thisBrowser = browser();
    const firstPage = await thisBrowser.openPage();
    await firstPage.controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await firstPage.controller.save();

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
    await page.controller.save();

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
    await page.controller.save();

    await crashAndRestartCore(page);
    expect(page.controller.status).toBe("ready");
    expect(page.controller.diagramName).toBe("Company blog");
    expect(page.controller.hasUnsavedChanges).toBe(false);
  });

  test("CR-02.4 a recovery draft from an earlier visit is not used after a crash", async () => {
    const thisBrowser = browser();
    const firstPage = await thisBrowser.openPage();
    await firstPage.controller.openFile(openedFile("blog.dbts.json", blogFileText));
    await firstPage.controller.save();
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

    // Save to file, which the message offers, saves it again where the user picks.
    expect(await missingPage.controller.saveToFile()).toMatchObject({
      method: "file",
      name: "picked.dbts.json",
    });
    expect(missingBrowser.files.pickedHandle.writes).toEqual([blogFileText]);
    expect(missingPage.controller.linkedFile).toEqual({
      folderName: null,
      fileName: "picked.dbts.json",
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

  test("PG-09.8 Save to file to another file moves the link", async () => {
    const thisBrowser = browser({ canWriteFiles: true });
    const { controller } = await thisBrowser.openPage();
    const first = fakeFileHandle("blog.dbts.json", { isMissing: true });
    await openLinkedFile(controller, first, blogFileText);
    // The linked file is gone, so Save to file asks where to save it.
    expect(await controller.saveToFile()).toMatchObject({
      method: "file",
      name: "picked.dbts.json",
    });
    expect(controller.linkedFile).toEqual({ folderName: null, fileName: "picked.dbts.json" });
    expect((await thisBrowser.fileLinks.read(blogId))?.fileName).toBe("picked.dbts.json");

    await controller.rename("Company blog");
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(thisBrowser.files.pickedHandle.writes).toHaveLength(2);
    expect(thisBrowser.files.pickedHandle.writes[1]).toContain('"name": "Company blog"');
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
    expect(await controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(sqlFile.writes).toEqual([]);
    expect(await thisBrowser.fileLinks.list()).toEqual([]);
  });

  test("CR-02.4 a core that crashed too often shows the failure screen's message", async () => {
    const page = await browser().openPage();
    await page.controller.openFile(openedFile("blog.dbts.json", blogFileText));
    page.controller.reportCoreStopped();
    expect(page.controller.status).toBe("failed");
    expect(page.controller.loadProblem).toBe(messages.coreCrash.stoppedTooOften);
  });
});
