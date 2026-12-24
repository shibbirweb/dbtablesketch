// New diagram from the list (DB-01.1): an empty diagram with a name and a dialect, made by the
// core (`new`) and saved where new diagrams go (PG-11.4, D5 of the saving plan): in browser storage
// right away, also in a file in a chosen folder (This device), or nowhere until the first Save as
// (Decide later), handed to the editor page unsaved. In server mode the launchpad creates it on
// the server instead (DM-07.2), or creates a chosen file's document there as it is (DM-07.4).
import type { Dialect } from "@dbtablesketch/core-protocol";

import { newObjectId } from "#lib/core";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { FileLinks } from "#lib/storage/file-links.ts";
import { writeLinkedFile, type OpenedFile } from "#lib/storage/file-storage.ts";
import { StorageError, type StorageAdapter } from "#lib/storage/storage-adapter.ts";
import type { StoragePersistence } from "#lib/storage/storage-persistence.svelte.ts";

import { diagramFileName } from "./save-places.ts";
import type { NewDiagramPlace } from "./saving-preferences.svelte.ts";

/** The dialects a new diagram can have (DB-01.1, DB-02.1), the default first. */
export const newDiagramDialects = [
  "mysql",
  "mariadb",
  "postgresql",
  "sqlite",
  "sqlserver",
] as const satisfies readonly Dialect[];

type SaveNewDiagramOptions = {
  /** Where the new diagram is saved (PG-11.4); "later" saves it nowhere yet (D5). */
  place: NewDiagramPlace;
  storage: StorageAdapter;
  fileLinks: FileLinks;
  /** The chosen folder and the file name to write in it, for This device (D9). */
  folder?: { handle: FileSystemDirectoryHandle; fileName: string };
  /** Asked to keep the app's storage after the browser save (PG-08.8). */
  persistence?: StoragePersistence;
  /** The current time as ISO 8601, used as the saved time. */
  now: () => string;
};

type NewDiagramOptions = SaveNewDiagramOptions & {
  diagramName: string;
  dialect: Dialect;
  /** Starts a core session for the new diagram; it is closed once the diagram is saved. */
  startSession: () => Promise<CoreSession>;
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
    const diagramId = await session.create(options.diagramName.trim(), options.dialect);
    return await saveNewDiagram(session, diagramId, options);
  } finally {
    session.close();
  }
}

/** Saves the new diagram the session holds where its place says; the session stays open. */
export async function saveNewDiagram(
  session: CoreSession,
  diagramId: string,
  options: SaveNewDiagramOptions,
): Promise<NewDiagram> {
  const summary = await session.summary();
  const bytes = await session.serialize();
  if (options.place === "later") {
    const unsavedFile: OpenedFile = {
      name: diagramFileName(summary.name),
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

/** Creates a diagram on the server with `POST`, whatever the tab already holds (`ServerStorage`). */
export type ServerDiagramCreator = {
  create(diagramId: string, bytes: ArrayBuffer): Promise<void>;
};

type ServerDiagramFromFileOptions = {
  /** A `.dbts.json` file chosen or dropped on the launchpad. */
  file: OpenedFile;
  /**
   * Always creates, never saves over: the port's `save` would `PUT` over a diagram this tab
   * already created or opened (D8 of the server-saving plan).
   */
  storage: ServerDiagramCreator;
};

/**
 * Server mode's Open a file (DM-07.4): creates the file's document on the server as it is, under
 * its own id. When the server already holds that id (409 `diagram_exists`), the same document is
 * created again under a new id, so opening one file twice gives two diagrams. A file that cannot
 * be read throws its problem; any other storage error (a refused file, SV-06.7) passes through
 * with the server's reason. Returns the created diagram's id.
 */
export async function createServerDiagramFromFile(
  options: ServerDiagramFromFileOptions,
): Promise<string> {
  // Loaded with the first file, since the start page has no other use for it (PF-03.1).
  const { describeDiagramFile } = await import("#lib/storage/diagram-summary.ts");
  const described = describeDiagramFile(options.file.bytes);
  try {
    await options.storage.create(described.id, options.file.bytes);
    return described.id;
  } catch (error) {
    if (!(error instanceof StorageError) || error.problem !== "exists") {
      throw error;
    }
  }
  const { readDiagramFile, writeDiagramFile } = await import("@dbtablesketch/file-format");
  const read = readDiagramFile(options.file.bytes);
  if (!read.ok) {
    throw new StorageError("failed", read.problem.message);
  }
  // A new id made the way the core makes a new document's (UUIDv7, 06-data-model.md, IDs).
  const diagramId = newObjectId();
  const text = writeDiagramFile({ ...read.diagram, id: diagramId });
  const bytes = new TextEncoder().encode(text).buffer as ArrayBuffer;
  await options.storage.create(diagramId, bytes);
  return diagramId;
}
