// Restoring's last steps with each answer of the core and of the save (VH-04.2, VH-04.3).
import { expect, test, vi } from "vitest";

import type { SaveResult } from "#lib/features/diagrams/diagram-storage-controller.svelte.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";

import { replaceWithVersion } from "./replace-with-version.ts";

function setUp() {
  const steps: string[] = [];
  const session = {
    apply: vi.fn<CoreSession["apply"]>(async () => {
      steps.push("replace");
      return {} as Awaited<ReturnType<CoreSession["apply"]>>;
    }),
  };
  const controller = {
    waitForSaves: vi.fn(async () => void steps.push("wait")),
    save: vi.fn(async (): Promise<SaveResult> => {
      steps.push("save");
      return { ok: true, fileProblem: null };
    }),
  };
  const onReplaced = vi.fn();
  const reportSaveResult = vi.fn();
  const replace = () =>
    replaceWithVersion({ session, controller, onReplaced, reportSaveResult }, "{}");
  return { steps, session, controller, onReplaced, reportSaveResult, replace };
}

test("VH-04.3 replaces the document as one step, then saves once a running save has answered", async () => {
  const { steps, session, onReplaced, reportSaveResult, replace } = setUp();
  await replace();
  expect(session.apply).toHaveBeenCalledExactlyOnceWith("Restore version", [
    { op: "document.replace", json: "{}" },
  ]);
  expect(steps).toEqual(["replace", "wait", "save"]);
  expect(onReplaced).toHaveBeenCalledOnce();
  expect(reportSaveResult).not.toHaveBeenCalled();
});

test("VH-04.3 a save that fails or misses the linked file is told, and the document stays replaced", async () => {
  const { controller, reportSaveResult, replace } = setUp();
  const results: SaveResult[] = [
    { ok: true, fileProblem: "permission_denied" },
    { ok: false, reason: "storage", problem: "conflict" },
    { ok: false, reason: "file_changed", fileName: "blog.dbts.json" },
  ];
  for (const result of results) {
    controller.save.mockResolvedValueOnce(result);
    await replace();
    expect(reportSaveResult).toHaveBeenLastCalledWith(result);
  }
  controller.save.mockRejectedValueOnce(new StorageError("full", "Quota"));
  await replace();
  expect(reportSaveResult).toHaveBeenLastCalledWith({
    ok: false,
    reason: "storage",
    problem: "full",
  });
});

test("VH-04.2 a document the core refuses is not saved", async () => {
  const { session, controller, onReplaced, replace } = setUp();
  session.apply.mockRejectedValueOnce(new Error("Refused"));
  await expect(replace()).rejects.toThrow("Refused");
  expect(onReplaced).not.toHaveBeenCalled();
  expect(controller.save).not.toHaveBeenCalled();
});
