// Make a copy on a dashboard card (DM-11.4, DM-11.6): the card's diagram is loaded from the server
// into a short core session, which is the source of the editor's own Make a copy
// (`make-diagram-copy.ts`). A new diagram is created on the server with `POST` (SV-06.1); adding
// into another of the user's diagrams loads that one first, so it is saved with one `PUT` as one
// new revision (SV-06.3). Each returns the card the dashboard shows for the result.
import type { ImportConflictChoice } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import { copyIntoDiagram, makeDiagramCopy } from "#lib/features/diagrams/make-diagram-copy.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DashboardDiagram, ServerStorage } from "#lib/storage/server-storage.ts";
import type { StorageAdapter } from "#lib/storage/storage-adapter.ts";

/** The parts of the server's storage Make a copy uses. */
export type DashboardCopyStorage = StorageAdapter & Pick<ServerStorage, "revisionOf">;

type DashboardCopyOptions = {
  storage: DashboardCopyStorage;
  /** Starts a core session; the source and the copy each get one, closed once the copy is saved. */
  startSession: () => Promise<CoreSession>;
  /** The card's diagram, the one being copied. */
  diagram: DashboardDiagram;
  /** The current time as ISO 8601, shown as the card's edited time until the next list. */
  now?: () => string;
};

type CopyIntoDashboardOptions = DashboardCopyOptions & {
  /** The user's other diagram the tables, groups and notes are added into. */
  target: DashboardDiagram;
  /** What happens to a table whose name the target already uses (IM-03). */
  onConflict: ImportConflictChoice;
  /** The grid the added objects are placed on; whole units when null. */
  gridStep: number | null;
};

const currentTime = () => new Date().toISOString();

/** Opens the card's diagram from the server in a new core session, for `copy` to read. */
async function withSourceSession<Result>(
  options: DashboardCopyOptions,
  copy: (source: CoreSession) => Promise<Result>,
): Promise<Result> {
  const { storage, startSession, diagram } = options;
  const bytes = await storage.load(diagram.id);
  const source = await startSession();
  try {
    await source.open(bytes);
    return await copy(source);
  } finally {
    source.close();
  }
}

/** Makes "Copy of <name>" as a new server diagram; returns the copy's card (DM-11.4). */
export async function makeDashboardCopy(options: DashboardCopyOptions): Promise<DashboardDiagram> {
  const { storage, startSession, diagram } = options;
  const now = options.now ?? currentTime;
  const savedAt = now();
  const copyId = await withSourceSession(options, (source) =>
    makeDiagramCopy({
      source,
      startSession,
      storage,
      copyName: messages.makeCopy.copyName,
      now: () => savedAt,
    }),
  );
  return {
    id: copyId,
    name: messages.makeCopy.copyName(diagram.name),
    description: diagram.description,
    dialect: diagram.dialect,
    tableCount: diagram.tableCount,
    editedAt: savedAt,
    createdAt: savedAt,
    thumbnailRevision: null,
    isFavorite: false,
    visibility: "private",
    revision: storage.revisionOf(copyId) ?? 1,
  };
}

/** Adds the card's diagram into the target diagram; returns the target's changed card (DM-11.6). */
export async function copyIntoDashboardDiagram(
  options: CopyIntoDashboardOptions,
): Promise<DashboardDiagram> {
  const { storage, startSession, target, onConflict, gridStep } = options;
  const now = options.now ?? currentTime;
  const savedAt = now();
  const targetSummary = await withSourceSession(options, (source) =>
    copyIntoDiagram({
      source,
      startSession,
      storage,
      targetDiagramId: target.id,
      onConflict,
      gridStep,
      now: () => savedAt,
    }),
  );
  return {
    ...target,
    tableCount: targetSummary.tableCount,
    editedAt: savedAt,
    revision: storage.revisionOf(target.id) ?? target.revision,
  };
}
