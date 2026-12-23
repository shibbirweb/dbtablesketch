// The real editor's versions (VH-01, VH-02) over a storage whose answers each test decides: what
// happens when saving, tagging, listing or deleting fails, and when an answer comes late.
import { describe, expect, test, vi } from "vitest";

import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";
import type { VersionInput, VersionStorage, VersionSummary } from "#lib/storage/version-storage.ts";

import { VersionHistoryState } from "./version-history-state.svelte.ts";

const problems = editorMessages.versionHistory.storageProblems;

function versionNamed(name: string): VersionSummary {
  return {
    id: `id-${name}`,
    name,
    note: "",
    taggedAt: "2026-12-23T12:00:00.000Z",
    revision: null,
    author: null,
  };
}

/** A promise answered by the test. */
function heldAnswer<Answer>() {
  let answer!: (value: Answer) => void;
  const promise = new Promise<Answer>((resolve) => {
    answer = resolve;
  });
  return { promise, answer };
}

type SetUpOptions = {
  isOnServer?: boolean;
  readOnlyReason?: string | null;
  saveDiagram?: () => Promise<string | null>;
};

function setUp(options: SetUpOptions = {}) {
  const storage = {
    list: vi.fn<VersionStorage["list"]>(async () => [
      versionNamed("Second"),
      versionNamed("First"),
    ]),
    tag: vi.fn<VersionStorage["tag"]>(async (_diagramId: string, { name }: VersionInput) =>
      versionNamed(name),
    ),
    load: vi.fn<VersionStorage["load"]>(),
    remove: vi.fn<VersionStorage["remove"]>(async () => undefined),
  };
  const reportConflict = vi.fn();
  const saveDiagram = vi.fn(options.saveDiagram ?? (async () => null));
  const history = new VersionHistoryState({
    diagramId: "blog",
    openStorage: async () => storage,
    saveDiagram,
    readOnlyReason: () => options.readOnlyReason ?? null,
    reportConflict,
    isOnServer: options.isOnServer ?? false,
  });
  const names = () => history.versions.map(({ name }) => name);
  return { storage, reportConflict, saveDiagram, history, names };
}

describe("VersionHistoryState", () => {
  test("VH-02.1 is loading until the first list, which it keeps in the storage's order", async () => {
    const { history, names, storage } = setUp();
    expect(history.isLoading).toBe(true);
    await history.load();
    expect(history.isLoading).toBe(false);
    expect(names()).toEqual(["Second", "First"]);
    expect(storage.list).toHaveBeenCalledWith("blog");
  });

  test("VH-02.1 a diagram never saved has no versions and no problem", async () => {
    const { history, names, storage } = setUp();
    storage.list.mockRejectedValue(new StorageError("not_found", "Not saved."));
    await history.load();
    expect(names()).toEqual([]);
    expect(history.problem).toBeNull();
    expect(history.isLoading).toBe(false);
  });

  test("a list that fails says why, keeps the versions it had and recovers on the next one", async () => {
    const { history, names, storage } = setUp();
    storage.list.mockRejectedValueOnce(new StorageError("offline", "No answer."));
    await history.load();
    expect(history.problem).toBe(problems.offline);
    expect(history.isLoading).toBe(false);
    await history.load();
    expect(history.problem).toBeNull();
    storage.list.mockRejectedValueOnce(new Error("a browser's own words"));
    await history.load();
    expect(history.problem).toBe(problems.failed);
    expect(names()).toEqual(["Second", "First"]);
  });

  test("the answer of an older list is dropped", async () => {
    const { history, names, storage } = setUp();
    const older = heldAnswer<VersionSummary[]>();
    storage.list.mockReturnValueOnce(older.promise);
    const olderLoad = history.load();
    await history.load();
    older.answer([versionNamed("Old answer")]);
    await olderLoad;
    expect(names()).toEqual(["Second", "First"]);
  });

  test("answers that come after the editor closed are dropped", async () => {
    const { history, names, storage, reportConflict } = setUp();
    const late = heldAnswer<VersionSummary[]>();
    storage.list.mockReturnValueOnce(late.promise);
    const load = history.load();
    history.close();
    late.answer([versionNamed("Late")]);
    await load;
    storage.tag.mockRejectedValue(new StorageError("conflict", "Changed."));
    await history.tag({ name: "Late too", note: "" });
    expect(names()).toEqual([]);
    expect(reportConflict).not.toHaveBeenCalled();
  });

  test("VH-01.2 saves before it tags, then lists the version first", async () => {
    const { history, names, storage, saveDiagram } = setUp();
    await history.load();
    expect(await history.tag({ name: "Third", note: "n" })).toBeNull();
    expect(storage.tag).toHaveBeenCalledWith("blog", { name: "Third", note: "n" });
    expect(saveDiagram.mock.invocationCallOrder[0]).toBeLessThan(
      storage.tag.mock.invocationCallOrder[0] ?? 0,
    );
    expect(names()).toEqual(["Third", "Second", "First"]);
    expect(storage.list).toHaveBeenCalledTimes(1);
  });

  test("VH-01.2 a save that did not succeed tags nothing and says why", async () => {
    const { history, storage } = setUp({ saveDiagram: async () => "Storage is full" });
    expect(await history.tag({ name: "Third", note: "" })).toBe("Storage is full");
    const throwing = setUp({ saveDiagram: () => Promise.reject(new Error("The core stopped")) });
    expect(await throwing.history.tag({ name: "Third", note: "" })).toBe(problems.failed);
    expect(storage.tag).not.toHaveBeenCalled();
    expect(throwing.storage.tag).not.toHaveBeenCalled();
  });

  test("tagging while a list is on its way asks for the list again", async () => {
    const { history, names, storage } = setUp();
    const withoutTagged = heldAnswer<VersionSummary[]>();
    storage.list.mockReturnValueOnce(withoutTagged.promise);
    const load = history.load();
    storage.list.mockResolvedValueOnce([versionNamed("Third"), versionNamed("Second")]);
    await history.tag({ name: "Third", note: "" });
    withoutTagged.answer([versionNamed("Second")]);
    await load;
    await vi.waitFor(() => expect(names()).toEqual(["Third", "Second"]));
  });

  test("VH-01.2 a conflict on tagging goes to the save's question", async () => {
    const { history, storage, reportConflict } = setUp({ isOnServer: true });
    const conflict = new StorageError("conflict", "Changed.", { storedRevision: 3 });
    storage.tag.mockRejectedValue(conflict);
    expect(await history.tag({ name: "Third", note: "" })).toBe(messages.storageProblems.conflict);
    expect(reportConflict).toHaveBeenCalledWith(conflict);
  });

  test("a failed tag says the storage's problem, and the server's own sentence", async () => {
    const inBrowser = setUp();
    inBrowser.storage.tag.mockRejectedValue(new StorageError("full", "Quota"));
    expect(await inBrowser.history.tag({ name: "Third", note: "" })).toBe(problems.full);
    const onServer = setUp({ isOnServer: true });
    onServer.storage.tag.mockRejectedValue(new StorageError("failed", "The database is busy."));
    expect(await onServer.history.tag({ name: "Third", note: "" })).toBe("The database is busy.");
    expect(onServer.reportConflict).not.toHaveBeenCalled();
  });

  test("VH-02.3 deletes a version, also one that is already gone, and keeps it when that fails", async () => {
    const { history, names, storage } = setUp();
    await history.load();
    storage.remove.mockRejectedValueOnce(new StorageError("offline", "No answer."));
    expect(await history.remove(versionNamed("Second"))).toBe(problems.offline);
    expect(names()).toEqual(["Second", "First"]);
    expect(await history.remove(versionNamed("Second"))).toBeNull();
    expect(storage.remove).toHaveBeenLastCalledWith("blog", "id-Second");
    expect(names()).toEqual(["First"]);
    storage.remove.mockRejectedValueOnce(new StorageError("not_found", "No such version."));
    expect(await history.remove(versionNamed("First"))).toBeNull();
    expect(names()).toEqual([]);
  });

  test("a read-only diagram lists its versions but is neither saved, tagged nor changed", async () => {
    const { history, names, storage, saveDiagram } = setUp({ readOnlyReason: "Open elsewhere" });
    await history.load();
    expect(names()).toEqual(["Second", "First"]);
    expect(await history.tag({ name: "Third", note: "" })).toBe("Open elsewhere");
    expect(await history.remove(versionNamed("First"))).toBe("Open elsewhere");
    expect(saveDiagram).not.toHaveBeenCalled();
    expect(storage.tag).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });
});
