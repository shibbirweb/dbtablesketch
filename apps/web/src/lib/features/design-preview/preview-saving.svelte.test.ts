// The design preview's pretend saving (D3 of the saving plan): Save, Save as and the save status
// (PG-11.2, PG-11.3), with nothing written anywhere.
import { afterEach, describe, expect, test, vi } from "vitest";

import { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { previewSampleFor } from "./preview-samples.ts";
import { PreviewSaving, type PreviewFolder } from "./preview-saving.svelte.ts";

const now = "2026-12-06T12:00:00.000Z";

function previewSaving(canWriteFiles = true): PreviewSaving {
  return new PreviewSaving({ canWriteFiles, now: () => now, saveDelayMilliseconds: 0 });
}

/** A folder window that picks `folderName`, holding `existingFileNames`; null pretends a cancel. */
function folderWindow(
  folderName: string | null,
  existingFileNames: string[] = [],
): () => Promise<PreviewFolder | null> {
  return async () =>
    folderName === null
      ? null
      : { name: folderName, hasFile: async (fileName) => existingFileNames.includes(fileName) };
}

function previewSavingWithFolder(chooseFolder: () => Promise<PreviewFolder | null>): PreviewSaving {
  return new PreviewSaving({
    canWriteFiles: true,
    now: () => now,
    saveDelayMilliseconds: 0,
    chooseFolder,
  });
}

describe("preview saving", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("the sample starts saved in this browser 2 minutes ago", () => {
    const saving = previewSaving();
    expect(saving.status).toEqual({
      kind: "saved",
      place: "browser",
      fileName: null,
      savedAt: "2026-12-06T11:58:00.000Z",
    });
    expect(saving.places).toEqual(["device", "browser"]);
    expect(previewSaving(false).places).toEqual(["browser", "download"]);
  });

  test("PG-11.3 a change shows unsaved changes and Save saves to the same place", async () => {
    const saving = previewSaving();
    saving.noteChange();
    expect(saving.status).toEqual({ kind: "unsaved", place: "browser", fileName: null });
    const pendingSave = saving.save();
    expect(saving.status.kind).toBe("saving");
    expect(await pendingSave).toBe("browser");
    expect(saving.status).toEqual({
      kind: "saved",
      place: "browser",
      fileName: null,
      savedAt: now,
    });
  });

  test("the preview's Save opens Save as when it was never saved", async () => {
    const saving = previewSaving();
    saving.place = null;
    expect(saving.status).toEqual({ kind: "never_saved" });
    expect(await saving.save()).toBeNull();
    expect(saving.isSaveAsOpen).toBe(true);
    expect(saving.isSaving).toBe(false);
  });

  test("the preview's Save as moves the save place and remembers it", async () => {
    const saving = previewSaving();
    saving.openSaveAs();
    saving.noteChange();
    await saving.saveAs({ place: "device", fileName: "Online shop" });
    expect(saving.isSaveAsOpen).toBe(false);
    expect(saving.lastPlace).toBe("device");
    expect(saving.status).toEqual({
      kind: "saved",
      place: "device",
      fileName: "Online shop.dbts.json",
      savedAt: now,
    });
    await saving.saveAs({ place: "browser", fileName: "Online shop" });
    expect(saving.lastPlace).toBe("browser");
    expect(saving.fileName).toBeNull();
  });

  test("the preview's Save as to This device keeps the chosen folder's name", async () => {
    const saving = previewSavingWithFolder(folderWindow("Projects"));
    expect(saving.linkedFile).toBeNull();
    saving.openSaveAs();
    expect(await saving.saveAs({ place: "device", fileName: "orders" })).toBe("saved");
    expect(saving.isSaveAsOpen).toBe(false);
    expect(saving.linkedFile).toEqual({ folderName: "Projects", fileName: "orders.dbts.json" });
    saving.unlinkFile();
    expect(saving.folderName).toBeNull();
    expect(saving.linkedFile).toBeNull();
  });

  test("the preview asks before replacing a file already in the folder", async () => {
    const saving = previewSavingWithFolder(folderWindow("Projects", ["orders.dbts.json"]));
    saving.openSaveAs();
    expect(await saving.saveAs({ place: "device", fileName: "orders" })).toBe("asking");
    expect(saving.replaceQuestion).toEqual({
      fileName: "orders.dbts.json",
      folderName: "Projects",
    });
    expect(saving.place).toBe("browser");
    expect(saving.isSaveAsOpen).toBe(true);

    saving.cancelReplace();
    expect(saving.replaceQuestion).toBeNull();
    expect(saving.place).toBe("browser");
    expect(saving.isSaveAsOpen).toBe(true);

    expect(await saving.saveAs({ place: "device", fileName: "orders" })).toBe("asking");
    await saving.replaceFile();
    expect(saving.replaceQuestion).toBeNull();
    expect(saving.isSaveAsOpen).toBe(false);
    expect(saving.linkedFile).toEqual({ folderName: "Projects", fileName: "orders.dbts.json" });
    expect(saving.status.kind).toBe("saved");

    // Another name is not in the folder: saved without asking.
    expect(await saving.saveAs({ place: "device", fileName: "shop" })).toBe("saved");
    expect(saving.replaceQuestion).toBeNull();
  });

  test("a cancelled folder window leaves the diagram as it was", async () => {
    const saving = previewSavingWithFolder(folderWindow(null));
    saving.openSaveAs();
    saving.noteChange();
    expect(await saving.saveAs({ place: "device", fileName: "orders" })).toBe("cancelled");
    expect(saving.isSaveAsOpen).toBe(true);
    expect(saving.lastPlace).toBeNull();
    expect(saving.status).toEqual({ kind: "unsaved", place: "browser", fileName: null });
  });

  test("PG-17.1 the preview autosaves a second after the last change", async () => {
    vi.useFakeTimers();
    const saving = previewSaving();
    saving.noteChange();
    await vi.advanceTimersByTimeAsync(600);
    saving.noteChange();
    await vi.advanceTimersByTimeAsync(600);
    expect(saving.status.kind).toBe("unsaved");
    // A second after the second change autosave starts the pretend write, which ends a tick later.
    await vi.advanceTimersByTimeAsync(500);
    expect(saving.status).toEqual({
      kind: "saved",
      place: "browser",
      fileName: null,
      savedAt: now,
    });
  });

  test("PG-17.2 turning autosave off leaves the changes unsaved", async () => {
    vi.useFakeTimers();
    const saving = previewSaving();
    expect(saving.isAutosaveOn).toBe(true);
    saving.noteChange();
    saving.toggleAutosave();
    expect(saving.isAutosaveOn).toBe(false);
    saving.noteChange();
    await vi.advanceTimersByTimeAsync(5000);
    expect(saving.status.kind).toBe("unsaved");
    saving.toggleAutosave();
    expect(saving.isAutosaveOn).toBe(true);
  });

  test("PG-09.8 Unlink file keeps the diagram in the browser", async () => {
    const saving = previewSaving();
    expect(saving.isLinked).toBe(false);
    expect(saving.unlinkFile()).toBeNull();
    await saving.saveAs({ place: "device", fileName: "orders" });
    expect(saving.isLinked).toBe(true);
    expect(saving.unlinkFile()).toBe("orders.dbts.json");
    expect(saving.isLinked).toBe(false);
    expect(saving.status).toEqual({
      kind: "saved",
      place: "browser",
      fileName: null,
      savedAt: now,
    });
  });

  test("the preview's Save on a changed linked file asks first", async () => {
    const saving = new PreviewSaving({
      canWriteFiles: true,
      now: () => now,
      saveDelayMilliseconds: 0,
      isFileChangedOnDisk: true,
    });
    // Browser storage is not a file: Save writes as usual.
    expect(await saving.save()).toBe("browser");
    expect(saving.isFileChangedOpen).toBe(false);

    await saving.saveAs({ place: "device", fileName: "orders" });
    vi.useFakeTimers();
    saving.noteChange();
    // Autosave never overwrites the changed file (PG-17.4).
    await vi.advanceTimersByTimeAsync(5000);
    expect(saving.status.kind).toBe("unsaved");

    expect(await saving.save()).toBeNull();
    expect(saving.isFileChangedOpen).toBe(true);
    saving.cancelFileChanged();
    expect(saving.isFileChangedOpen).toBe(false);
    expect(saving.status.kind).toBe("unsaved");

    expect(await saving.save()).toBeNull();
    saving.openFileVersion();
    expect(saving.isFileChangedOpen).toBe(false);
    expect(saving.isFileChangedOnDisk).toBe(false);
    expect(saving.status.kind).toBe("saved");

    saving.isFileChangedOnDisk = true;
    saving.noteChange();
    expect(await saving.save()).toBeNull();
    const pendingOverwrite = saving.overwriteChangedFile();
    await vi.advanceTimersByTimeAsync(0);
    await pendingOverwrite;
    expect(saving.isFileChangedOpen).toBe(false);
    expect(saving.status).toEqual({
      kind: "saved",
      place: "device",
      fileName: "orders.dbts.json",
      savedAt: now,
    });
  });

  test("PG-17.4 the preview tells once that the pretend file changed, when autosave finds it", async () => {
    const notices: unknown[] = [];
    const saving = new PreviewSaving({
      canWriteFiles: true,
      now: () => now,
      saveDelayMilliseconds: 0,
      isFileChangedOnDisk: true,
      onFileChanged: (notice) => notices.push(notice),
    });
    vi.useFakeTimers();
    // Not linked to a file yet: autosave saves in the browser and says nothing.
    saving.noteChange();
    await vi.advanceTimersByTimeAsync(5000);
    saving.tellFileChanged("opening");
    expect(notices).toEqual([]);

    const savedAs = saving.saveAs({ place: "device", fileName: "orders" });
    await vi.advanceTimersByTimeAsync(0);
    await savedAs;
    for (let edit = 0; edit < 2; edit += 1) {
      saving.noteChange();
      await vi.advanceTimersByTimeAsync(5000);
    }
    expect(notices).toEqual([{ foundBy: "autosave", fileName: "orders.dbts.json" }]);
    saving.askAboutChangedFile();
    expect(saving.isFileChangedOpen).toBe(true);
  });

  test("every recorded step, undo and redo raises the preview diagram's change count", () => {
    const diagram = new PreviewDiagram(previewSampleFor("blog"));
    expect(diagram.changeCount).toBe(0);
    diagram.recordStep("Move table");
    expect(diagram.changeCount).toBe(1);
    diagram.undo();
    expect(diagram.changeCount).toBe(2);
    diagram.redo();
    expect(diagram.changeCount).toBe(3);
  });
});
