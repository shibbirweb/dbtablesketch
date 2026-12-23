// BrowserVersions (VH-01.4): static mode keeps tagged versions in this browser's IndexedDB beside
// their diagram. A version is two records written in one transaction: its summary, which the list
// reads without loading any document, and its bytes. Saving and renaming a diagram never touch
// them (VH-01.5); deleting the diagram does (BrowserStorage.remove).
import { newObjectId } from "#lib/core";

import {
  abortQuietly,
  requestResult,
  storeNames,
  transactionDone,
  versionsByDiagramIndex,
} from "./browser-database.ts";
import { StorageError, toStorageError } from "./storage-adapter.ts";
import {
  versionProblems,
  type LoadedVersion,
  type VersionInput,
  type VersionStorage,
  type VersionSummary,
} from "./version-storage.ts";

/** A record of the `diagramVersions` store. */
type VersionRecord = VersionSummary & { diagramId: string };

type BrowserVersionsOptions = {
  /** The connection shared with BrowserStorage (sharedDatabaseConnection). */
  database: () => Promise<IDBDatabase>;
  /** The current time; replaced in tests. */
  now?: () => Date;
};

export class BrowserVersions implements VersionStorage {
  readonly #database: () => Promise<IDBDatabase>;
  readonly #now: () => Date;

  constructor(options: BrowserVersionsOptions) {
    this.#database = options.database;
    this.#now = options.now ?? (() => new Date());
  }

  async tag(diagramId: string, version: VersionInput): Promise<VersionSummary> {
    const problems = versionProblems(version);
    if (problems.length > 0) {
      throw new StorageError(
        "failed",
        `The version's name or note needs changes (${problems.join(", ")}).`,
      );
    }
    const taggedAt = this.#now();
    const summary: VersionSummary = {
      id: newObjectId(taggedAt.getTime()),
      name: version.name.trim(),
      note: version.note,
      taggedAt: taggedAt.toISOString(),
      revision: null,
      author: null,
    };
    return this.#inTransaction(
      [storeNames.diagramDocuments, storeNames.diagramVersions, storeNames.versionDocuments],
      "readwrite",
      "The version could not be tagged.",
      async (transaction) => {
        const bytes = await requestResult<ArrayBuffer | undefined>(
          transaction.objectStore(storeNames.diagramDocuments).get(diagramId),
        );
        if (!bytes) {
          throw diagramNotFound(diagramId);
        }
        const record: VersionRecord = { ...summary, diagramId };
        transaction.objectStore(storeNames.diagramVersions).add(record);
        transaction.objectStore(storeNames.versionDocuments).add(bytes, summary.id);
        return summary;
      },
    );
  }

  async list(diagramId: string): Promise<VersionSummary[]> {
    return this.#inTransaction(
      [storeNames.diagramSummaries, storeNames.diagramVersions],
      "readonly",
      "The versions could not be listed.",
      async (transaction) => {
        const [savedDiagrams, records] = await Promise.all([
          requestResult(transaction.objectStore(storeNames.diagramSummaries).count(diagramId)),
          requestResult<VersionRecord[]>(
            transaction
              .objectStore(storeNames.diagramVersions)
              .index(versionsByDiagramIndex)
              .getAll(diagramId),
          ),
        ]);
        if (savedDiagrams === 0) {
          throw diagramNotFound(diagramId);
        }
        return records.map(summaryOf).sort(compareByTaggedTime);
      },
    );
  }

  async load(diagramId: string, versionId: string): Promise<LoadedVersion> {
    return this.#inTransaction(
      [storeNames.diagramVersions, storeNames.versionDocuments],
      "readonly",
      "The version could not be read from browser storage.",
      async (transaction) => {
        const [record, bytes] = await Promise.all([
          findRecord(transaction, diagramId, versionId),
          requestResult<ArrayBuffer | undefined>(
            transaction.objectStore(storeNames.versionDocuments).get(versionId),
          ),
        ]);
        if (!bytes) {
          throw versionNotFound(versionId);
        }
        return { summary: summaryOf(record), bytes };
      },
    );
  }

  async remove(diagramId: string, versionId: string): Promise<void> {
    await this.#inTransaction(
      [storeNames.diagramVersions, storeNames.versionDocuments],
      "readwrite",
      "The version could not be deleted.",
      async (transaction) => {
        await findRecord(transaction, diagramId, versionId);
        transaction.objectStore(storeNames.diagramVersions).delete(versionId);
        transaction.objectStore(storeNames.versionDocuments).delete(versionId);
      },
    );
  }

  /** Runs the steps in one transaction and waits until it is written; a failure undoes all of it. */
  async #inTransaction<Result>(
    names: string[],
    mode: IDBTransactionMode,
    failureMessage: string,
    runSteps: (transaction: IDBTransaction) => Promise<Result>,
  ): Promise<Result> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(names, mode);
      const finished = transactionDone(transaction);
      // Keep the rejection handled while the steps run; it is awaited at the end.
      finished.catch(() => undefined);
      try {
        const result = await runSteps(transaction);
        await finished;
        return result;
      } catch (error) {
        abortQuietly(transaction);
        throw error;
      }
    } catch (error) {
      throw toStorageError(error, failureMessage);
    }
  }
}

/** The version's record; one of another diagram counts as missing, as on the server. */
async function findRecord(
  transaction: IDBTransaction,
  diagramId: string,
  versionId: string,
): Promise<VersionRecord> {
  const record = await requestResult<VersionRecord | undefined>(
    transaction.objectStore(storeNames.diagramVersions).get(versionId),
  );
  if (record?.diagramId !== diagramId) {
    throw versionNotFound(versionId);
  }
  return record;
}

function summaryOf(record: VersionRecord): VersionSummary {
  const { id, name, note, taggedAt, revision, author } = record;
  return { id, name, note, taggedAt, revision, author };
}

/** Newest first; the id breaks ties so the order never jumps. */
function compareByTaggedTime(first: VersionSummary, second: VersionSummary): number {
  if (first.taggedAt !== second.taggedAt) {
    return first.taggedAt < second.taggedAt ? 1 : -1;
  }
  return first.id < second.id ? 1 : -1;
}

function diagramNotFound(diagramId: string): StorageError {
  return new StorageError("not_found", `The diagram ${diagramId} is not saved in this browser.`);
}

function versionNotFound(versionId: string): StorageError {
  return new StorageError("not_found", `The diagram has no version ${versionId}.`);
}
