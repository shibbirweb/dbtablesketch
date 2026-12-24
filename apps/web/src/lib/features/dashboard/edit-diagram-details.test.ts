// Edit's save on a fake server storage and a fake core session (DM-08.1, DM-08.2).
import { describe, expect, test } from "vitest";

import type { Operation } from "@dbtablesketch/core-protocol";

import type { DashboardDiagram } from "#lib/storage/server-storage.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";

import {
  editDiagramDetails,
  type DiagramDetailsSession,
  type DiagramDetailsStorage,
} from "./edit-diagram-details.ts";

const diagramId = "0193a000-0000-7000-8000-000000000001";
const storedBytes = new TextEncoder().encode("stored").buffer as ArrayBuffer;
const changedBytes = new TextEncoder().encode("changed").buffer as ArrayBuffer;

const listedDiagram: DashboardDiagram = {
  id: diagramId,
  name: "Blog",
  description: "Posts",
  dialect: "postgresql",
  tableCount: 2,
  editedAt: "2026-12-10T10:00:00Z",
  createdAt: "2026-12-01T10:00:00Z",
  thumbnailRevision: null,
  isFavorite: true,
  visibility: "public",
  revision: 3,
};

/** A storage holding one diagram at a revision; `save` moves it on by one. */
function fakeStorage(storedRevision: number) {
  const saves: ArrayBuffer[] = [];
  let revision: number | null = null;
  const storage: DiagramDetailsStorage = {
    load: async () => {
      revision = storedRevision;
      return storedBytes;
    },
    save: async (_diagramId, bytes) => {
      saves.push(bytes);
      revision = (revision ?? 0) + 1;
    },
    revisionOf: () => revision,
  };
  return { storage, saves };
}

/** A session that records what it opened and applied. */
function fakeSessions() {
  const opened: ArrayBuffer[] = [];
  const applied: { label: string; operations: Operation[] }[] = [];
  let closedCount = 0;
  let startedCount = 0;
  const startSession = async (): Promise<DiagramDetailsSession> => {
    startedCount += 1;
    return {
      open: async (bytes) => {
        opened.push(bytes);
        return { document_id: diagramId, read_only: false, warnings: [] } as unknown as Awaited<
          ReturnType<DiagramDetailsSession["open"]>
        >;
      },
      apply: async (label, operations) => {
        applied.push({ label, operations });
        return {} as Awaited<ReturnType<DiagramDetailsSession["apply"]>>;
      },
      serialize: async () => changedBytes,
      close: () => {
        closedCount += 1;
      },
    };
  };
  return {
    startSession,
    opened,
    applied,
    closedCount: () => closedCount,
    startedCount: () => startedCount,
  };
}

describe("editDiagramDetails", () => {
  test("DM-08.1 applies one diagram.update with the trimmed name and saves once", async () => {
    const { storage, saves } = fakeStorage(3);
    const sessions = fakeSessions();

    const updated = await editDiagramDetails({
      storage,
      startSession: sessions.startSession,
      diagram: listedDiagram,
      diagramName: "  Shop  ",
      description: "Orders and customers",
      now: () => "2026-12-17T12:00:00.000Z",
    });

    expect(sessions.opened).toEqual([storedBytes]);
    expect(sessions.applied).toEqual([
      {
        label: "Edit diagram",
        operations: [
          { op: "diagram.update", set: { name: "Shop", description: "Orders and customers" } },
        ],
      },
    ]);
    expect(saves).toEqual([changedBytes]);
    expect(sessions.closedCount()).toBe(1);
    expect(updated).toEqual({
      ...listedDiagram,
      name: "Shop",
      description: "Orders and customers",
      revision: 4,
      editedAt: "2026-12-17T12:00:00.000Z",
    });
  });

  test("DM-08.2 a newer stored revision throws conflict and neither applies nor saves", async () => {
    const { storage, saves } = fakeStorage(4);
    const sessions = fakeSessions();

    const error = await editDiagramDetails({
      storage,
      startSession: sessions.startSession,
      diagram: listedDiagram,
      diagramName: "Shop",
      description: "",
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(StorageError);
    expect((error as StorageError).problem).toBe("conflict");
    expect(sessions.startedCount()).toBe(0);
    expect(sessions.applied).toEqual([]);
    expect(saves).toEqual([]);
  });

  test("DM-08.2 a 409 from the save passes through as conflict, and the session is closed", async () => {
    const { storage } = fakeStorage(3);
    storage.save = async () => {
      throw new StorageError("conflict", "revision_conflict", { storedRevision: 4 });
    };
    const sessions = fakeSessions();

    const error = await editDiagramDetails({
      storage,
      startSession: sessions.startSession,
      diagram: listedDiagram,
      diagramName: "Shop",
      description: "",
    }).catch((caught: unknown) => caught);

    expect((error as StorageError).problem).toBe("conflict");
    expect(sessions.closedCount()).toBe(1);
  });
});
