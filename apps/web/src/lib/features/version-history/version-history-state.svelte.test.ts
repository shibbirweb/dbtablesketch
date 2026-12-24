// The real editor's versions (VH-01, VH-02, VH-04) over a storage whose answers each test decides: what
// happens when saving, tagging, listing, restoring or deleting fails, and when an answer comes late.
import { describe, expect, test, vi } from "vitest";

import blogText from "../../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import newerBlogText from "../../../../../../packages/file-format/fixtures/newer/blog-version-8.dbts.json?raw";
import unreadableNewerText from "../../../../../../packages/file-format/fixtures/newer/tables-as-map-version-8.dbts.json?raw";
import olderBlogText from "../../../../../../packages/file-format/fixtures/upgrade/blog-version-1.dbts.json?raw";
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
  /** The text of the document every version has. */
  documentText?: string;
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
    load: vi.fn<VersionStorage["load"]>(async () => ({
      summary: versionNamed("First"),
      bytes: new TextEncoder().encode(options.documentText ?? blogText).buffer as ArrayBuffer,
    })),
    remove: vi.fn<VersionStorage["remove"]>(async () => undefined),
  };
  const reportConflict = vi.fn();
  const saveDiagram = vi.fn(options.saveDiagram ?? (async () => null));
  const replaceDocument = vi.fn<(documentText: string) => Promise<void>>(async () => undefined);
  let readOnlyReason = options.readOnlyReason ?? null;
  const becomeReadOnly = (reason: string) => (readOnlyReason = reason);
  const history = new VersionHistoryState({
    diagramId: "blog",
    openStorage: async () => storage,
    saveDiagram,
    readOnlyReason: () => readOnlyReason,
    reportConflict,
    replaceDocument,
    isOnServer: options.isOnServer ?? false,
  });
  const names = () => history.versions.map(({ name }) => name);
  return { storage, reportConflict, saveDiagram, replaceDocument, becomeReadOnly, history, names };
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

  test("VH-04.1 a version is found by its id without the list", async () => {
    const { history, storage } = setUp();
    expect(await history.find("id-First")).toEqual(versionNamed("First"));
    expect(storage.load).toHaveBeenCalledWith("blog", "id-First");
    storage.load.mockRejectedValueOnce(new StorageError("not_found", "No such version."));
    expect(await history.find("unknown")).toBeNull();
    storage.load.mockRejectedValueOnce(new StorageError("offline", "No answer."));
    expect(await history.find("id-First")).toBe(problems.offline);
    expect(storage.list).not.toHaveBeenCalled();
  });

  test("VH-04.1 restoring tags the diagram first only when asked, then replaces it", async () => {
    const { history, names, storage, saveDiagram, replaceDocument } = setUp();
    await history.load();
    expect(await history.restore(versionNamed("First"), false)).toBeNull();
    expect(storage.load).toHaveBeenCalledWith("blog", "id-First");
    expect(saveDiagram).not.toHaveBeenCalled();
    expect(storage.tag).not.toHaveBeenCalled();
    expect(replaceDocument).toHaveBeenLastCalledWith(blogText);

    expect(await history.restore(versionNamed("First"), true)).toBeNull();
    expect(names()).toEqual(["Before restoring First", "Second", "First"]);
    expect(saveDiagram).toHaveBeenCalledOnce();
    expect(storage.tag.mock.invocationCallOrder[0]).toBeLessThan(
      replaceDocument.mock.invocationCallOrder[1] ?? 0,
    );
  });

  test("VH-04.1 a version that is gone, or a tag that fails, stops before anything is replaced", async () => {
    const { history, storage, saveDiagram, replaceDocument } = setUp();
    storage.load.mockRejectedValueOnce(new StorageError("not_found", "No such version."));
    expect(await history.restore(versionNamed("First"), true)).toBe(
      editorMessages.versionHistory.versionGone,
    );
    storage.load.mockRejectedValueOnce(new StorageError("offline", "No answer."));
    expect(await history.restore(versionNamed("First"), true)).toBe(problems.offline);
    expect(saveDiagram).not.toHaveBeenCalled();
    expect(storage.tag).not.toHaveBeenCalled();

    storage.tag.mockRejectedValueOnce(new StorageError("full", "Quota"));
    expect(await history.restore(versionNamed("First"), true)).toBe(problems.full);
    saveDiagram.mockResolvedValueOnce("Not saved");
    expect(await history.restore(versionNamed("First"), true)).toBe("Not saved");
    expect(replaceDocument).not.toHaveBeenCalled();
  });

  test("VH-04.1 a refused replacement says why, and editing taken over meanwhile stops it", async () => {
    const { history, saveDiagram, replaceDocument, becomeReadOnly } = setUp();
    replaceDocument.mockRejectedValueOnce(new Error("The core refused it."));
    expect(await history.restore(versionNamed("First"), false)).toBe("The core refused it.");
    replaceDocument.mockClear();
    saveDiagram.mockImplementationOnce(async () => {
      becomeReadOnly("Open elsewhere");
      return null;
    });
    expect(await history.restore(versionNamed("First"), true)).toBe("Open elsewhere");
    expect(await history.restore(versionNamed("First"), false)).toBe("Open elsewhere");
    expect(replaceDocument).not.toHaveBeenCalled();
  });

  test("VH-05.2 a version is read to compare, also where nothing can be changed", async () => {
    const { history, storage } = setUp({ readOnlyReason: "Open elsewhere" });
    const read = await history.readForComparison("id-First");
    expect(read).toEqual({ summary: versionNamed("First"), bytes: expect.anything() });
    expect(storage.load).toHaveBeenCalledWith("blog", "id-First");
    for (const documentText of [olderBlogText, newerBlogText]) {
      const other = setUp({ documentText });
      expect(await other.history.readForComparison("id-First")).toBeTypeOf("object");
    }
  });

  test("VH-05.2 a version that is gone or cannot be read says why, and one that is gone leaves the list", async () => {
    const { history, names, storage } = setUp();
    await history.load();
    storage.load.mockRejectedValueOnce(new StorageError("offline", "No answer."));
    expect(await history.readForComparison("id-First")).toBe(problems.offline);
    storage.load.mockRejectedValueOnce(new StorageError("not_found", "No such version."));
    storage.list.mockResolvedValueOnce([versionNamed("Second")]);
    expect(await history.readForComparison("id-First")).toBe(
      editorMessages.versionHistory.versionGone,
    );
    await vi.waitFor(() => expect(names()).toEqual(["Second"]));
    const broken = setUp({ documentText: "{" });
    expect(await broken.history.readForComparison("id-First")).toBe("The file is not valid JSON.");
    const unreadable = setUp({ documentText: unreadableNewerText });
    expect(await unreadable.history.readForComparison("id-First")).toBeTypeOf("string");
  });

  test("VH-04.4 a newer app's version is not restored, tags nothing and is remembered", async () => {
    for (const documentText of [newerBlogText, unreadableNewerText]) {
      const { history, storage, saveDiagram, replaceDocument } = setUp({ documentText });
      expect(history.newerVersionIds).toEqual([]);
      expect(await history.restore(versionNamed("First"), true)).toBe(
        "This version was tagged by a newer app.",
      );
      expect(history.newerVersionIds).toEqual(["id-First"]);
      expect(saveDiagram).not.toHaveBeenCalled();
      expect(storage.tag).not.toHaveBeenCalled();
      expect(replaceDocument).not.toHaveBeenCalled();
    }
  });

  test("VH-04.4 an older version goes to the core as it is stored; a broken one goes nowhere", async () => {
    const older = setUp({ documentText: olderBlogText });
    expect(await older.history.restore(versionNamed("First"), false)).toBeNull();
    expect(older.replaceDocument).toHaveBeenCalledWith(olderBlogText);
    const broken = setUp({ documentText: "{" });
    expect(await broken.history.restore(versionNamed("First"), true)).toBe(
      "The file is not valid JSON.",
    );
    expect(broken.storage.tag).not.toHaveBeenCalled();
    expect(broken.replaceDocument).not.toHaveBeenCalled();
  });
});
