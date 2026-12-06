// Linked files (PG-09.5, D9 and D10 of the saving plan): the file a diagram is saved to, kept in
// browser storage so the link survives a reload, a closed tab and an app update. Only browsers with
// the File System Access API (Chrome, Edge) make links. Not part of the StorageAdapter port: server
// mode keeps links in the browser too.
import {
  requestResult,
  sharedDatabaseConnection,
  storeNames,
  transactionDone,
} from "./browser-database.ts";
import { toStorageError } from "./storage-adapter.ts";

/** The file's last modified time and size when the app last read or wrote it (PG-09.7). */
export type FileStamp = { lastModified: number; size: number };

export type FileLink = {
  diagramId: string;
  /** The file's own handle: from the open picker or a drop, or got from the folder on save. */
  fileHandle: FileSystemFileHandle;
  /** The folder Save as > This device chose (D9); null for a file opened from the computer (D10). */
  folderHandle: FileSystemDirectoryHandle | null;
  /** The file name, also kept apart so the list shows it without touching the handle. */
  fileName: string;
  /** Null until the file was read or written once in this link. */
  stamp: FileStamp | null;
};

export class FileLinks {
  readonly #database: () => Promise<IDBDatabase>;

  /** `database` is the connection shared with BrowserStorage (sharedDatabaseConnection). */
  constructor(database: () => Promise<IDBDatabase> = sharedDatabaseConnection()) {
    this.#database = database;
  }

  /** The diagram's link, or null when it has none. */
  async read(diagramId: string): Promise<FileLink | null> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(storeNames.fileLinks, "readonly");
      const link = await requestResult<FileLink | undefined>(
        transaction.objectStore(storeNames.fileLinks).get(diagramId),
      );
      return link ?? null;
    } catch (error) {
      throw toStorageError(error, "The file link could not be read.");
    }
  }

  /** Every link, for the diagram list's file names (PG-09.8). */
  async list(): Promise<FileLink[]> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(storeNames.fileLinks, "readonly");
      return await requestResult<FileLink[]>(
        transaction.objectStore(storeNames.fileLinks).getAll(),
      );
    } catch (error) {
      throw toStorageError(error, "The file links could not be read.");
    }
  }

  /** Writes the link, replacing the diagram's earlier one. */
  async write(link: FileLink): Promise<void> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(storeNames.fileLinks, "readwrite");
      const written = transactionDone(transaction);
      transaction.objectStore(storeNames.fileLinks).put(link);
      await written;
    } catch (error) {
      throw toStorageError(error, "The file link could not be written.");
    }
  }

  /** Keeps a new stamp after the file was read or written; does nothing when there is no link. */
  async updateStamp(diagramId: string, stamp: FileStamp): Promise<void> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(storeNames.fileLinks, "readwrite");
      const written = transactionDone(transaction);
      const links = transaction.objectStore(storeNames.fileLinks);
      const link = await requestResult<FileLink | undefined>(links.get(diagramId));
      if (link) {
        links.put({ ...link, stamp });
      }
      await written;
    } catch (error) {
      throw toStorageError(error, "The file link could not be written.");
    }
  }

  async remove(diagramId: string): Promise<void> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(storeNames.fileLinks, "readwrite");
      const written = transactionDone(transaction);
      transaction.objectStore(storeNames.fileLinks).delete(diagramId);
      await written;
    } catch (error) {
      throw toStorageError(error, "The file link could not be removed.");
    }
  }
}

/** The stamp of a file as the browser reports it now. */
export function stampOf(file: { lastModified: number; size: number }): FileStamp {
  return { lastModified: file.lastModified, size: file.size };
}

/** Whether two stamps describe the same file contents as far as the browser can tell. */
export function isSameStamp(first: FileStamp, second: FileStamp): boolean {
  return first.lastModified === second.lastModified && first.size === second.size;
}
