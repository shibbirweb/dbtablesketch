// What Tag a version does with each answer of the save before it (VH-01.2).
import { describe, expect, test, vi } from "vitest";

import type { SaveResult } from "#lib/features/diagrams/diagram-storage-controller.svelte.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { messages } from "#lib/i18n/en.ts";

import { saveBeforeTagging } from "./save-before-tagging.ts";

function setUp(result: SaveResult, storageProblemReason: string | null = null) {
  const controller = {
    savedAt: null as string | null,
    storageProblemReason,
    saveForVersion: async () => result,
    waitForSaves: vi.fn(async () => undefined),
  };
  const askSaveAs = vi.fn(async () => undefined);
  const reportSaveResult = vi.fn();
  const save = () =>
    saveBeforeTagging({ controller, askSaveAs, reportSaveResult, isOnServer: false });
  return { controller, askSaveAs, reportSaveResult, save };
}

describe("saving before a version is tagged", () => {
  test("VH-01.2 a saved diagram may be tagged, with no toast of its own", async () => {
    const { save, reportSaveResult, askSaveAs } = setUp({ ok: true, fileProblem: null });
    expect(await save()).toBeNull();
    expect(reportSaveResult).not.toHaveBeenCalled();
    expect(askSaveAs).not.toHaveBeenCalled();
  });

  test("a linked file that was not written is reported, and the saved diagram is tagged", async () => {
    const result: SaveResult = { ok: true, fileProblem: "file_missing" };
    const { save, reportSaveResult } = setUp(result);
    expect(await save()).toBeNull();
    expect(reportSaveResult).toHaveBeenCalledWith(result);
  });

  test("VH-01.2 a diagram never saved asks Save as: saved it may be tagged, cancelled it may not", async () => {
    const cancelled = setUp({ ok: false, reason: "never_saved" });
    expect(await cancelled.save()).toBe(editorMessages.versionHistory.saveFirst);
    expect(cancelled.askSaveAs).toHaveBeenCalledOnce();

    // Save as closed while its save still ran.
    const saved = setUp({ ok: false, reason: "never_saved" });
    saved.controller.waitForSaves.mockImplementation(async () => {
      saved.controller.savedAt = "2026-12-23T12:00:00.000Z";
      return undefined;
    });
    expect(await saved.save()).toBeNull();

    const failed = setUp({ ok: false, reason: "never_saved" }, "Storage is full");
    expect(await failed.save()).toBe("Storage is full");
  });

  test("VH-01.2 a changed file, a conflict, a read-only file and failed storage are not tagged", async () => {
    const changed = setUp({ ok: false, reason: "file_changed", fileName: "shop.dbts.json" });
    expect(await changed.save()).toContain("shop.dbts.json changed on disk");
    const conflict = setUp({ ok: false, reason: "storage", problem: "conflict" });
    expect(await conflict.save()).toBe(messages.storageProblems.conflict);
    const readOnly = setUp({ ok: false, reason: "read_only" });
    expect(await readOnly.save()).toBe(messages.saving.readOnly);
    const full = setUp({ ok: false, reason: "storage", problem: "full" });
    expect(await full.save()).toBe(messages.storageProblems.full);
    expect(full.reportSaveResult).not.toHaveBeenCalled();
    // The download it still gave is told, as Save tells it.
    const downloaded = setUp({
      ok: false,
      reason: "storage",
      problem: "blocked",
      downloadedAs: "Blog.dbts.json",
    });
    expect(await downloaded.save()).toBe(messages.storageProblems.blocked);
    expect(downloaded.reportSaveResult).toHaveBeenCalledOnce();
  });
});
