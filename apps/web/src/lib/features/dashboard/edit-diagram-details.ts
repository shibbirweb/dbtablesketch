// Edit on a dashboard card (DM-08.1): loads the diagram from the server, changes its name and
// description through the core in a short session and saves it with the revision it loaded
// (SV-06.3). When the stored revision is newer than the one the dashboard listed, or the save
// answers 409, nothing is saved and the `conflict` problem is thrown (DM-08.2).
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DashboardDiagram, ServerStorage } from "#lib/storage/server-storage.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";

/** The parts of the server's storage Edit uses. */
export type DiagramDetailsStorage = Pick<ServerStorage, "load" | "save" | "revisionOf">;

/** The parts of a core session Edit uses. */
export type DiagramDetailsSession = Pick<CoreSession, "open" | "apply" | "serialize" | "close">;

type EditDiagramDetailsOptions = {
  storage: DiagramDetailsStorage;
  /** Starts a core session for the change; it is closed once the document is written. */
  startSession: () => Promise<DiagramDetailsSession>;
  /** The diagram as the dashboard listed it, with the revision it listed. */
  diagram: DashboardDiagram;
  diagramName: string;
  description: string;
  /** The current time as ISO 8601, shown as the card's edited time until the next list. */
  now?: () => string;
};

/** Saves the new name and description; returns the card's changed diagram. */
export async function editDiagramDetails(
  options: EditDiagramDetailsOptions,
): Promise<DashboardDiagram> {
  const { storage, diagram, description } = options;
  const diagramName = options.diagramName.trim();
  const bytes = await storage.load(diagram.id);
  const storedRevision = storage.revisionOf(diagram.id);
  if (storedRevision !== diagram.revision) {
    throw new StorageError("conflict", "The diagram changed since the dashboard was loaded.", {
      storedRevision,
    });
  }
  const session = await options.startSession();
  let changedBytes: ArrayBuffer;
  try {
    await session.open(bytes);
    await session.apply("Edit diagram", [
      { op: "diagram.update", set: { name: diagramName, description } },
    ]);
    changedBytes = await session.serialize();
  } finally {
    session.close();
  }
  await storage.save(diagram.id, changedBytes);
  return {
    ...diagram,
    name: diagramName,
    description,
    revision: storage.revisionOf(diagram.id) ?? diagram.revision,
    editedAt: (options.now ?? (() => new Date().toISOString()))(),
  };
}
