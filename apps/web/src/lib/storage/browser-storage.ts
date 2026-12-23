// BrowserStorage (09-core-interface.md, Persistence): static mode keeps saved diagrams in this
// browser's IndexedDB (PG-08). A diagram is two records written in one transaction: its summary,
// which the list reads without loading any document, and its bytes.
import {
  abortQuietly,
  requestResult,
  sharedDatabaseConnection,
  storeNames,
  transactionDone,
  versionsByDiagramIndex,
} from "./browser-database.ts";
import { renameDiagramDocument } from "./diagram-document.ts";
import {
  StorageError,
  toStorageError,
  type DiagramSummary,
  type StorageAdapter,
} from "./storage-adapter.ts";

type BrowserStorageOptions = {
  /** The database connection, shared with RecoveryDrafts (sharedDatabaseConnection). */
  database?: () => Promise<IDBDatabase>;
  renameDocument?: (bytes: ArrayBuffer, diagramName: string) => ArrayBuffer;
};

/** The most recently saved first; the name breaks ties so the order never jumps. */
export function compareBySavedTime(first: DiagramSummary, second: DiagramSummary): number {
  if (first.savedAt !== second.savedAt) {
    return first.savedAt < second.savedAt ? 1 : -1;
  }
  return first.name.localeCompare(second.name);
}

export class BrowserStorage implements StorageAdapter {
  readonly #database: () => Promise<IDBDatabase>;
  readonly #renameDocument: (bytes: ArrayBuffer, diagramName: string) => ArrayBuffer;

  constructor(options: BrowserStorageOptions = {}) {
    this.#database = options.database ?? sharedDatabaseConnection();
    this.#renameDocument = options.renameDocument ?? renameDiagramDocument;
  }

  async list(): Promise<DiagramSummary[]> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(storeNames.diagramSummaries, "readonly");
      const summaries = await requestResult<DiagramSummary[]>(
        transaction.objectStore(storeNames.diagramSummaries).getAll(),
      );
      return summaries.sort(compareBySavedTime);
    } catch (error) {
      throw toStorageError(error, "The saved diagrams could not be listed.");
    }
  }

  async load(diagramId: string): Promise<ArrayBuffer> {
    let bytes: ArrayBuffer | undefined;
    try {
      const database = await this.#database();
      const transaction = database.transaction(storeNames.diagramDocuments, "readonly");
      bytes = await requestResult<ArrayBuffer | undefined>(
        transaction.objectStore(storeNames.diagramDocuments).get(diagramId),
      );
    } catch (error) {
      throw toStorageError(error, "The diagram could not be read from browser storage.");
    }
    if (!bytes) {
      throw new StorageError("not_found", `The diagram ${diagramId} is not saved in this browser.`);
    }
    return bytes;
  }

  async save(diagramId: string, bytes: ArrayBuffer, summary: DiagramSummary): Promise<void> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(
        [storeNames.diagramSummaries, storeNames.diagramDocuments],
        "readwrite",
      );
      const written = transactionDone(transaction);
      transaction.objectStore(storeNames.diagramSummaries).put({ ...summary, id: diagramId });
      transaction.objectStore(storeNames.diagramDocuments).put(bytes, diagramId);
      await written;
    } catch (error) {
      throw toStorageError(error, "The diagram could not be saved in browser storage.");
    }
  }

  async rename(diagramId: string, diagramName: string): Promise<DiagramSummary> {
    let database: IDBDatabase;
    try {
      database = await this.#database();
    } catch (error) {
      throw toStorageError(error, "The diagram could not be renamed.");
    }
    const transaction = database.transaction(
      [storeNames.diagramSummaries, storeNames.diagramDocuments],
      "readwrite",
    );
    const written = transactionDone(transaction);
    // Keep the rejection handled while the reads below run; it is awaited at the end.
    written.catch(() => undefined);
    try {
      const summaries = transaction.objectStore(storeNames.diagramSummaries);
      const documents = transaction.objectStore(storeNames.diagramDocuments);
      const [summary, bytes] = await Promise.all([
        requestResult<DiagramSummary | undefined>(summaries.get(diagramId)),
        requestResult<ArrayBuffer | undefined>(documents.get(diagramId)),
      ]);
      if (!summary || !bytes) {
        throw new StorageError(
          "not_found",
          `The diagram ${diagramId} is not saved in this browser.`,
        );
      }
      const renamed: DiagramSummary = { ...summary, name: diagramName };
      summaries.put(renamed);
      documents.put(this.#renameDocument(bytes, diagramName), diagramId);
      await written;
      return renamed;
    } catch (error) {
      abortQuietly(transaction);
      throw toStorageError(error, "The diagram could not be renamed.");
    }
  }

  async remove(diagramId: string): Promise<void> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(
        [
          storeNames.diagramSummaries,
          storeNames.diagramDocuments,
          storeNames.recoveryDrafts,
          storeNames.fileLinks,
          storeNames.diagramVersions,
          storeNames.versionDocuments,
        ],
        "readwrite",
      );
      const written = transactionDone(transaction);
      // Keep the rejection handled while the versions are looked up; it is awaited at the end.
      written.catch(() => undefined);
      transaction.objectStore(storeNames.diagramSummaries).delete(diagramId);
      transaction.objectStore(storeNames.diagramDocuments).delete(diagramId);
      transaction.objectStore(storeNames.recoveryDrafts).delete(diagramId);
      transaction.objectStore(storeNames.fileLinks).delete(diagramId);
      const versions = transaction.objectStore(storeNames.diagramVersions);
      const versionIds = await requestResult(
        versions.index(versionsByDiagramIndex).getAllKeys(diagramId),
      );
      for (const versionId of versionIds) {
        versions.delete(versionId);
        transaction.objectStore(storeNames.versionDocuments).delete(versionId);
      }
      await written;
    } catch (error) {
      throw toStorageError(error, "The diagram could not be deleted.");
    }
  }
}
