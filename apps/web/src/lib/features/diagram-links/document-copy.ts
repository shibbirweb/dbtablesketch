// A snapshot's document as a new diagram for the editor to open unsaved (PG-07.1, PG-07.5): with an
// id of its own, so it never takes the place of the diagram it was made from.
import { newObjectId } from "#lib/core";
import type { LinkedDiagramFile } from "#lib/features/diagrams/opened-files.ts";
import { diagramFileName } from "#lib/features/diagrams/save-places.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { giveDocumentNewId } from "#lib/storage/diagram-document.ts";

export type DocumentCopy = { diagramId: string; file: LinkedDiagramFile };

/**
 * Reads the document in the session first, so one that cannot be read makes no diagram. Throws a
 * TableCapError when it has more tables than the session's playground allows (PG-02.3).
 */
export async function copyDocument(
  session: CoreSession,
  document: ArrayBuffer,
): Promise<DocumentCopy> {
  const diagramId = newObjectId();
  const bytes = giveDocumentNewId(document, diagramId);
  await session.open(bytes, "dbtablesketch");
  await session.requireTableCap();
  const { name: diagramName } = await session.summary();
  return {
    diagramId,
    file: {
      name: diagramFileName(diagramName),
      bytes,
      handle: null,
      stamp: null,
      openedLink: { reading: null },
    },
  };
}
