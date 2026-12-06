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
import { FileStorage, type FileSystemAccess, type OpenedFile } from "#lib/storage/file-storage.ts";
import { RecoveryDrafts } from "#lib/storage/recovery-drafts.ts";

import { DiagramStorageController } from "./diagram-storage-controller.svelte.ts";

const blogId = (JSON.parse(blogFileText) as { id: string }).id;

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function textOf(bytes: ArrayBuffer | Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

/** A file handle that keeps what is written to it. */
function fakeFileHandle(name: string) {
  const writes: string[] = [];
  const handle = {
    kind: "file",
    name,
    getFile: async () => new File([writes.at(-1) ?? ""], name),
    createWritable: async () => {
      let written = "";
      return {
        write: async (bytes: ArrayBuffer) => {
          written += textOf(bytes);
        },
        close: async () => {
          writes.push(written);
        },
        abort: async () => undefined,
      };
    },
    queryPermission: async () => "granted",
    requestPermission: async () => "granted",
  } as unknown as FileSystemFileHandle;
  return { handle, writes };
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
  return {
    files,
    clock,
    async openPage() {
      const session = new CoreSession(startCoreWorker());
      sessions.push(session);
      await session.start("test");
      const database = sharedDatabaseConnection(() =>
        openBrowserDatabase(options.storageBlocked ? undefined : databaseFactory),
      );
      const storage = new BrowserStorage({ database });
      const controller = new DiagramStorageController({
        session,
        storage,
        files: new FileStorage(files.access),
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
  return { name, bytes: bytesOf(text), handle };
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

    expect(await firstPage.controller.save()).toEqual({ ok: true });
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
    expect(controller.fileHandle).toBeNull();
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
    expect(controller.fileHandle).toBe(thisBrowser.files.pickedHandle.handle);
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

  test("CR-02.4 a core that crashed too often shows the failure screen's message", async () => {
    const page = await browser().openPage();
    await page.controller.openFile(openedFile("blog.dbts.json", blogFileText));
    page.controller.reportCoreStopped();
    expect(page.controller.status).toBe("failed");
    expect(page.controller.loadProblem).toBe(messages.coreCrash.stoppedTooOften);
  });
});
