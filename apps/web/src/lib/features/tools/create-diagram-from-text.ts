// Create diagram on a tools page (IM-12.3): a short core session reads the text into a new diagram
// and lays it out. In static mode it is saved where new diagrams go, browser storage unless the
// person chose another place; in server mode it is a draft that only Save stores, as a link's is.
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { AppStorage } from "#lib/storage/storage-context.ts";

import { saveNewDiagram } from "#lib/features/diagrams/create-new-diagram.ts";
import { importTextIntoNewDiagram } from "#lib/features/diagrams/new-diagram-from-text.ts";
import type { LinkedDiagramFile } from "#lib/features/diagrams/opened-files.ts";
import type {
  NewDiagramPlace,
  SavingPreferences,
} from "#lib/features/diagrams/saving-preferences.svelte.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import type { ToolText } from "./tool-pages.ts";

type CreateDiagramOptions = {
  diagramName: string;
  format: "sql" | "dbml";
  startSession: () => Promise<CoreSession>;
  storage: Pick<AppStorage, "diagrams" | "fileLinks" | "persistence">;
  /** Where the diagram is saved; "server_draft" saves it nowhere before the first Save. */
  place: NewDiagramPlace | "server_draft";
  /** The chosen folder and the file name to write in it, for This device. */
  folder?: { handle: FileSystemDirectoryHandle; fileName: string };
  /** The current time as ISO 8601, used as the saved time. */
  now: () => string;
};

/** The new diagram; `file` has its bytes for the editor to open while it is saved nowhere. */
export type CreatedDiagram = { diagramId: string; file: LinkedDiagramFile | null };

/**
 * Where static mode saves the diagram: the place the person chose (PG-11.4), browser storage before
 * they were asked, and Decide later once they said so for good.
 */
export function placeForToolDiagram(
  preferences: Pick<SavingPreferences, "newDiagramPlace" | "shouldAskOnFirstVisit">,
  canChooseFolders: boolean,
): NewDiagramPlace {
  const { newDiagramPlace, shouldAskOnFirstVisit } = preferences;
  if (newDiagramPlace === null) {
    return shouldAskOnFirstVisit ? "browser" : "later";
  }
  return newDiagramPlace === "device" && !canChooseFolders ? "browser" : newDiagramPlace;
}

/** Makes the diagram and saves it where `place` says; throws when the text cannot be read. */
export async function createDiagramFromText(
  { text, dialect }: ToolText,
  options: CreateDiagramOptions,
): Promise<CreatedDiagram> {
  const { diagramName, format, place, storage, folder, now } = options;
  const session = await options.startSession();
  try {
    const bytes = new TextEncoder().encode(text).buffer as ArrayBuffer;
    const { diagramId, hasContent } = await importTextIntoNewDiagram(
      session,
      { diagramName, bytes, format },
      dialect,
    );
    if (!hasContent) {
      throw new Error(editorMessages.importDialog.nothingToImport);
    }
    const { unsavedFile } = await saveNewDiagram(session, diagramId, {
      place: place === "server_draft" ? "later" : place,
      storage: storage.diagrams,
      fileLinks: storage.fileLinks,
      persistence: storage.persistence,
      folder,
      now,
    });
    if (unsavedFile !== null && place === "server_draft") {
      // The page has shown the log already, so the editor has nothing to report.
      return { diagramId, file: { ...unsavedFile, openedLink: { reading: null } } };
    }
    return { diagramId, file: unsavedFile };
  } finally {
    session.close();
  }
}
