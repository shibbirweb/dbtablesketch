// Recovery drafts (PG-08.3): the store, and the debounced writer the editor calls after every
// change.
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { openBrowserDatabase, sharedDatabaseConnection } from "./browser-database.ts";
import { DraftWriter, RecoveryDrafts, type RecoveryDraft } from "./recovery-drafts.ts";
import { StorageError } from "./storage-adapter.ts";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function textOf(bytes: ArrayBuffer): string {
  return new TextDecoder().decode(bytes);
}

describe("RecoveryDrafts", () => {
  test("a written draft is read back after the page is opened again, until it is removed", async () => {
    const databaseFactory = new IDBFactory();
    const openDrafts = () =>
      new RecoveryDrafts(sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory)));
    await openDrafts().write({
      diagramId: "blog",
      bytes: bytesOf("unsaved"),
      writtenAt: "2026-11-30T10:00:00.000Z",
    });

    const draft = await openDrafts().read("blog");
    expect(draft && textOf(draft.bytes)).toBe("unsaved");
    expect(draft?.writtenAt).toBe("2026-11-30T10:00:00.000Z");
    expect(await openDrafts().read("other")).toBeNull();

    await openDrafts().remove("blog");
    expect(await openDrafts().read("blog")).toBeNull();
  });
});

describe("DraftWriter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function writerWithMemory(options: { failWrites?: boolean } = {}) {
    const written: RecoveryDraft[] = [];
    const problems: StorageError[] = [];
    let documentText = "version 1";
    const writer = new DraftWriter({
      diagramId: "blog",
      drafts: {
        write: async (draft) => {
          if (options.failWrites) {
            throw new DOMException("Full", "QuotaExceededError");
          }
          written.push(draft);
        },
      },
      readDocument: async () => bytesOf(documentText),
      delayMilliseconds: 1000,
      onProblem: (problem) => problems.push(problem),
      now: () => new Date("2026-11-30T10:00:00.000Z"),
    });
    return {
      writer,
      written,
      problems,
      change(text: string) {
        documentText = text;
        writer.schedule();
      },
    };
  }

  test("PG-08.3 writes one draft shortly after the last of a burst of changes", async () => {
    const { written, change } = writerWithMemory();
    change("version 2");
    await vi.advanceTimersByTimeAsync(500);
    change("version 3");
    await vi.advanceTimersByTimeAsync(999);
    expect(written).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    expect(written.map((draft) => textOf(draft.bytes))).toEqual(["version 3"]);
    expect(written[0]).toMatchObject({ diagramId: "blog", writtenAt: "2026-11-30T10:00:00.000Z" });
  });

  test("flush writes a waiting change at once; cancel drops it", async () => {
    const { writer, written, change } = writerWithMemory();
    change("flushed");
    expect(writer.isPending).toBe(true);
    await writer.flush();
    expect(writer.isPending).toBe(false);
    expect(written.map((draft) => textOf(draft.bytes))).toEqual(["flushed"]);

    change("cancelled");
    writer.cancel();
    await vi.advanceTimersByTimeAsync(5000);
    expect(written).toHaveLength(1);
  });

  test("a draft that cannot be written is reported with its storage problem", async () => {
    const { problems, change } = writerWithMemory({ failWrites: true });
    change("version 2");
    await vi.advanceTimersByTimeAsync(1000);
    expect(problems.map((problem) => problem.problem)).toEqual(["full"]);
  });
});
