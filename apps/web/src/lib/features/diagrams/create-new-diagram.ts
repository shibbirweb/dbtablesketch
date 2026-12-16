// New diagram from the list (DB-01.1): an empty diagram with a name and a dialect, made by the
// core (`new`) and saved where new diagrams go (PG-11.4, D5 of the saving plan): in browser storage
// right away, also in a file in a chosen folder (This device), or nowhere until the first Save as
// (Decide later), handed to the editor page unsaved. In server mode the launchpad creates it on
// the server instead (DM-07.2).
import type { Dialect } from "@dbtablesketch/core-protocol";

import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { FileLinks } from "#lib/storage/file-links.ts";
import { writeLinkedFile, type OpenedFile } from "#lib/storage/file-storage.ts";
import type { StorageAdapter } from "#lib/storage/storage-adapter.ts";
import type { StoragePersistence } from "#lib/storage/storage-persistence.svelte.ts";

import { diagramFileName } from "./save-places.ts";
import type { NewDiagramPlace } from "./saving-preferences.svelte.ts";

/** The dialects a new diagram can have in Phase 1 (DB-01), the default first. */
export const newDiagramDialects = ["mysql", "postgresql"] as const satisfies readonly Dialect[];

type NewDiagramOptions = {
  diagramName: string;
  dialect: Dialect;
  /** Where the new diagram is saved (PG-11.4); "later" saves it nowhere yet (D5). */
  place: NewDiagramPlace;
  /** Starts a core session for the new diagram; it is closed once the diagram is saved. */
  startSession: () => Promise<CoreSession>;
  storage: StorageAdapter;
  fileLinks: FileLinks;
  /** The chosen folder and the file name to write in it, for This device (D9). */
  folder?: { handle: FileSystemDirectoryHandle; fileName: string };
  /** Asked to keep the app's storage after the browser save (PG-08.8). */
  persistence?: StoragePersistence;
  /** The current time as ISO 8601, used as the saved time. */
  now: () => string;
};

export type NewDiagram = {
  diagramId: string;
  /** The diagram's bytes for the editor to open, for Decide later; null once saved. */
  unsavedFile: OpenedFile | null;
};

/** Makes the new diagram and saves it where its place says. */
export async function createNewDiagram(options: NewDiagramOptions): Promise<NewDiagram> {
  const session = await options.startSession();
  try {
    const diagramName = options.diagramName.trim();
    const diagramId = await session.create(diagramName, options.dialect);
    const summary = await session.summary();
    const bytes = await session.serialize();
    if (options.place === "later") {
      const unsavedFile: OpenedFile = {
        name: diagramFileName(diagramName),
        bytes,
        handle: null,
        stamp: null,
      };
      return { diagramId, unsavedFile };
    }
    await options.storage.save(diagramId, bytes, {
      id: diagramId,
      name: summary.name,
      dialect: summary.dialect,
      tableCount: summary.tables,
      savedAt: options.now(),
    });
    void options.persistence?.askOnce();
    if (options.place === "device" && options.folder) {
      const { handle: folderHandle, fileName } = options.folder;
      const fileHandle = await folderHandle.getFileHandle(fileName, { create: true });
      const stamp = await writeLinkedFile(fileHandle, bytes);
      await options.fileLinks.write({ diagramId, fileHandle, folderHandle, fileName, stamp });
    }
    return { diagramId, unsavedFile: null };
  } finally {
    session.close();
  }
}

type ServerDiagramOptions = {
  diagramName: string;
  dialect: Dialect;
  /** Starts a core session for the new diagram; it is closed once the diagram is created. */
  startSession: () => Promise<CoreSession>;
  /** The server's storage: a diagram it never loaded is created with `POST` (revision 1). */
  storage: StorageAdapter;
  /** The current time as ISO 8601, used as the saved time. */
  now: () => string;
};

/**
 * Server mode (DM-07.2): makes the empty diagram in a short core session and creates it on the
 * server (`POST`, revision 1), with no file link; throws the storage's error (DM-07.6). Returns the
 * new diagram's id.
 */
export async function createServerDiagram(options: ServerDiagramOptions): Promise<string> {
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
