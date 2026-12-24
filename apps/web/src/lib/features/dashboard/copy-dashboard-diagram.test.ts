// Make a copy on a dashboard card with a fake server storage and fake core sessions (DM-11.4,
// DM-11.6). The copy's content and ids are tested with the real core in make-diagram-copy.test.ts.
import { describe, expect, test } from "vitest";

import blogFileText from "../../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DashboardDiagram } from "#lib/storage/server-storage.ts";
import type { DiagramSummary } from "#lib/storage/storage-adapter.ts";

import {
  copyIntoDashboardDiagram,
  makeDashboardCopy,
  type DashboardCopyStorage,
} from "./copy-dashboard-diagram.ts";

const sourceId = "0193a000-0000-7000-8000-000000000001";
const targetId = "0193a000-0000-7000-8000-000000000002";
const copyId = "0193a000-0000-7000-8000-000000000003";
const sourceBytes = new TextEncoder().encode(blogFileText).buffer as ArrayBuffer;
const targetBytes = new TextEncoder().encode("target").buffer as ArrayBuffer;
const writtenBytes = new TextEncoder().encode("written").buffer as ArrayBuffer;
const savedAt = "2026-12-17T12:00:00.000Z";

const sourceDiagram: DashboardDiagram = {
  id: sourceId,
  name: "Blog",
  description: "Posts",
  dialect: "postgresql",
  tableCount: 2,
  editedAt: "2026-12-10T10:00:00Z",
  createdAt: "2026-12-01T10:00:00Z",
  thumbnailRevision: 2,
  isFavorite: true,
  visibility: "public",
  revision: 3,
};

const targetDiagram: DashboardDiagram = {
  ...sourceDiagram,
  id: targetId,
  name: "Billing",
  description: "Invoices",
  tableCount: 1,
  thumbnailRevision: null,
  isFavorite: false,
  revision: 5,
};

/** A server storage holding the source and the target; a save moves a revision on by one. */
function fakeStorage(options: { isSaveRefused?: boolean } = {}) {
  const storedRevisions = new Map([
    [sourceId, 3],
    [targetId, 5],
  ]);
  const loadedRevisions = new Map<string, number>();
  const loaded: string[] = [];
  const saved: { diagramId: string; bytes: ArrayBuffer }[] = [];
  const storage: DashboardCopyStorage = {
    list: async (): Promise<DiagramSummary[]> => [],
    load: async (diagramId) => {
      loaded.push(diagramId);
      loadedRevisions.set(diagramId, storedRevisions.get(diagramId) ?? 0);
      return diagramId === sourceId ? sourceBytes : targetBytes;
    },
    save: async (diagramId, bytes) => {
      if (options.isSaveRefused) {
        throw new Error("The server refused the save.");
      }
      saved.push({ diagramId, bytes });
      const revision = (loadedRevisions.get(diagramId) ?? 0) + 1;
      storedRevisions.set(diagramId, revision);
      loadedRevisions.set(diagramId, revision);
    },
    rename: async () => {
      throw new Error("Make a copy never renames.");
    },
    remove: async () => {
      throw new Error("Make a copy never deletes.");
    },
    revisionOf: (diagramId) => loadedRevisions.get(diagramId) ?? null,
  };
  return { storage, loaded, saved };
}

/** Core sessions that record what each opened and whether it was closed. */
function fakeSessions() {
  const sessions: { opened: ArrayBuffer[]; created: string[]; isClosed: boolean }[] = [];
  const startSession = async (): Promise<CoreSession> => {
    const record = { opened: [] as ArrayBuffer[], created: [] as string[], isClosed: false };
    sessions.push(record);
    const session = {
      open: async (bytes: ArrayBuffer) => {
        record.opened.push(bytes);
        return { document_id: sourceId, read_only: false, warnings: [] };
      },
      create: async (diagramName: string) => {
        record.created.push(diagramName);
        return copyId;
      },
      apply: async () => ({}),
      objectIndex: async () => [],
      serialize: async (serializeOptions: { markSaved?: boolean } = {}) =>
        serializeOptions.markSaved === false ? sourceBytes : writtenBytes,
      summary: async () => ({ name: "Billing", dialect: "postgresql", tables: 3 }),
      parseImport: async () => ({ import_id: "import-1" }),
      applyImport: async () => ({}),
      close: () => {
        record.isClosed = true;
      },
    };
    return session as unknown as CoreSession;
  };
  return { startSession, sessions };
}

describe("makeDashboardCopy", () => {
  test("DM-11.4 opens the card's diagram from the server and returns the new copy's card", async () => {
    const { storage, loaded, saved } = fakeStorage();
    const { startSession, sessions } = fakeSessions();

    const copy = await makeDashboardCopy({
      storage,
      startSession,
      diagram: sourceDiagram,
      now: () => savedAt,
    });

    expect(loaded).toEqual([sourceId]);
    expect(sessions[0]?.opened).toEqual([sourceBytes]);
    expect(sessions[1]?.created).toEqual(["Copy of Blog"]);
    expect(saved).toEqual([{ diagramId: copyId, bytes: writtenBytes }]);
    expect(sessions.every((session) => session.isClosed)).toBe(true);
    expect(copy).toEqual({
      id: copyId,
      name: "Copy of Blog",
      description: "Posts",
      dialect: "postgresql",
      tableCount: 2,
      editedAt: savedAt,
      createdAt: savedAt,
      thumbnailRevision: null,
      isFavorite: false,
      visibility: "private",
      revision: 1,
    });
  });

  test("DM-11.4 a refused save throws, and every session is closed", async () => {
    const { storage } = fakeStorage({ isSaveRefused: true });
    const { startSession, sessions } = fakeSessions();

    const error = await makeDashboardCopy({ storage, startSession, diagram: sourceDiagram }).catch(
      (caught: unknown) => caught,
    );

    expect((error as Error).message).toBe("The server refused the save.");
    expect(sessions).toHaveLength(2);
    expect(sessions.every((session) => session.isClosed)).toBe(true);
  });
});

describe("copyIntoDashboardDiagram", () => {
  test("DM-11.6 saves the target once and returns its card with the new revision", async () => {
    const { storage, loaded, saved } = fakeStorage();
    const { startSession, sessions } = fakeSessions();

    const changed = await copyIntoDashboardDiagram({
      storage,
      startSession,
      diagram: sourceDiagram,
      target: targetDiagram,
      onConflict: "keep_both",
      gridStep: null,
      now: () => savedAt,
    });

    expect(loaded).toEqual([sourceId, targetId]);
    expect(sessions[0]?.opened).toEqual([sourceBytes]);
    expect(sessions[1]?.opened).toEqual([targetBytes]);
    expect(saved).toEqual([{ diagramId: targetId, bytes: writtenBytes }]);
    expect(sessions.every((session) => session.isClosed)).toBe(true);
    expect(changed).toEqual({ ...targetDiagram, tableCount: 3, editedAt: savedAt, revision: 6 });
  });

  test("DM-11.6 a refused save throws, and every session is closed", async () => {
    const { storage } = fakeStorage({ isSaveRefused: true });
    const { startSession, sessions } = fakeSessions();

    const error = await copyIntoDashboardDiagram({
      storage,
      startSession,
      diagram: sourceDiagram,
      target: targetDiagram,
      onConflict: "override",
      gridStep: null,
    }).catch((caught: unknown) => caught);

    expect((error as Error).message).toBe("The server refused the save.");
    expect(sessions).toHaveLength(2);
    expect(sessions.every((session) => session.isClosed)).toBe(true);
  });
});
