// New diagram from the list (DB-01.1): an empty diagram with a name and a dialect, made by the
// core (`new`) and saved in browser storage right away, so the editor opens it by its id.
import type { Dialect } from "@dbtablesketch/core-protocol";

import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { StorageAdapter } from "#lib/storage/storage-adapter.ts";

/** The dialects a new diagram can have in Phase 1 (DB-01), the default first. */
export const newDiagramDialects = ["mysql", "postgresql"] as const satisfies readonly Dialect[];

type NewDiagramOptions = {
  diagramName: string;
  dialect: Dialect;
  /** Starts a core session for the new diagram; it is closed once the diagram is saved. */
  startSession: () => Promise<CoreSession>;
  storage: StorageAdapter;
  /** The current time as ISO 8601, used as the saved time. */
  now: () => string;
};

/** Makes and saves the new diagram; returns its id. */
export async function createNewDiagram(options: NewDiagramOptions): Promise<string> {
  const session = await options.startSession();
  try {
    const diagramId = await session.create(options.diagramName.trim(), options.dialect);
    const summary = await session.summary();
    const bytes = await session.serialize();
    await options.storage.save(diagramId, bytes, {
      id: diagramId,
      name: summary.name,
      dialect: summary.dialect,
      tableCount: summary.tables,
      savedAt: options.now(),
    });
    return diagramId;
  } finally {
    session.close();
  }
}
