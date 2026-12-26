// Recovery drafts (PG-08.3; 11-ui-architecture.md, Saving and recovery): shortly after every
// change the editor writes the unsaved document to browser storage, apart from the saved
// version, so a crash or a closed tab never loses work. Saving or discarding removes the draft;
// opening a diagram that still has one offers to restore it. Server mode keeps its drafts in
// the browser too, so this is not part of the StorageAdapter port.
import {
  requestResult,
  sharedDatabaseConnection,
  storeNames,
  transactionDone,
} from "./browser-database.ts";
import { DraftWorkerClient } from "./draft-worker-client.ts";
import { toStorageError, type StorageError } from "./storage-adapter.ts";

export type RecoveryDraft = {
  diagramId: string;
  bytes: ArrayBuffer;
  /** When the draft was written, as an ISO 8601 date and time. */
  writtenAt: string;
};

/**
 * A draft of this many bytes is written by the draft worker: storing it here would hold the page up
 * for longer than a letter typed meanwhile may wait (CM-03.6).
 */
const largeDraftBytes = 1_000_000;

/** Whether the page can be seen; a hidden one may be closing, and holding it up hurts nobody. */
function isPageShown(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "visible";
}

export class RecoveryDrafts {
  readonly #database: () => Promise<IDBDatabase>;
  readonly #draftWorker: Pick<DraftWorkerClient, "isReady" | "write">;
  /** The worker's last write, over when it is stored or has failed; everything else waits for it. */
  #workerWrite: Promise<void> = Promise.resolve();

  /** `database` is the connection shared with BrowserStorage (sharedDatabaseConnection). */
  constructor(
    database: () => Promise<IDBDatabase> = sharedDatabaseConnection(),
    draftWorker: Pick<DraftWorkerClient, "isReady" | "write"> = new DraftWorkerClient(),
  ) {
    this.#database = database;
    this.#draftWorker = draftWorker;
  }

  /**
   * Writes a draft whose bytes nothing else needs: a large one's are moved to the draft worker, so
   * they are empty here afterwards.
   */
  async writeAndGiveAway(draft: RecoveryDraft): Promise<void> {
    if (draft.bytes.byteLength < largeDraftBytes || !isPageShown()) {
      return this.write(draft);
    }
    const earlierWrite = this.#workerWrite;
    const written = (async () => {
      await earlierWrite;
      if (await this.#draftWorker.isReady()) {
        const { name } = await this.#database();
        await this.#draftWorker.write(name, draft);
      } else {
        await this.#put(draft);
      }
    })();
    this.#workerWrite = written.catch(() => undefined);
    try {
      await written;
    } catch (error) {
      throw toStorageError(error, "The recovery draft could not be written.");
    }
  }

  async write(draft: RecoveryDraft): Promise<void> {
    try {
      await this.#workerWrite;
      await this.#put(draft);
    } catch (error) {
      throw toStorageError(error, "The recovery draft could not be written.");
    }
  }

  async #put(draft: RecoveryDraft): Promise<void> {
    const database = await this.#database();
    const transaction = database.transaction(storeNames.recoveryDrafts, "readwrite");
    const written = transactionDone(transaction);
    transaction.objectStore(storeNames.recoveryDrafts).put(draft);
    await written;
  }

  async read(diagramId: string): Promise<RecoveryDraft | null> {
    try {
      await this.#workerWrite;
      const database = await this.#database();
      const transaction = database.transaction(storeNames.recoveryDrafts, "readonly");
      const draft = await requestResult<RecoveryDraft | undefined>(
        transaction.objectStore(storeNames.recoveryDrafts).get(diagramId),
      );
      return draft ?? null;
    } catch (error) {
      throw toStorageError(error, "The recovery draft could not be read.");
    }
  }

  async remove(diagramId: string): Promise<void> {
    try {
      await this.#workerWrite;
      const database = await this.#database();
      const transaction = database.transaction(storeNames.recoveryDrafts, "readwrite");
      const written = transactionDone(transaction);
      transaction.objectStore(storeNames.recoveryDrafts).delete(diagramId);
      await written;
    } catch (error) {
      throw toStorageError(error, "The recovery draft could not be removed.");
    }
  }
}

type DraftWriterOptions = {
  /** The diagram the drafts belong to; it can change later through `diagramId`. */
  diagramId: string;
  drafts: Pick<RecoveryDrafts, "writeAndGiveAway">;
  /** The current document in bytes of its own, for example from the core's `serialize`. */
  readDocument: () => Promise<ArrayBuffer>;
  /** How long after the last change the draft is written. */
  delayMilliseconds?: number;
  /** Told when a draft could not be written; the writer keeps trying after later changes. */
  onProblem?: (error: StorageError) => void;
  /** The current time as ISO 8601. */
  now?: () => string;
};

/** Writes a recovery draft a short time after the last of a burst of changes (debounced). */
export class DraftWriter {
  readonly #options: Required<Omit<DraftWriterOptions, "onProblem">> &
    Pick<DraftWriterOptions, "onProblem">;
  #timer: ReturnType<typeof setTimeout> | null = null;
  /** The diagram the next draft is written for. */
  diagramId: string;
  /** When this writer last wrote a draft (ISO 8601), or null when it has not yet. */
  lastWrittenAt: string | null = null;
  #writing: Promise<void> = Promise.resolve();

  constructor(options: DraftWriterOptions) {
    this.#options = {
      ...options,
      delayMilliseconds: options.delayMilliseconds ?? 1000,
      now: options.now ?? (() => new Date().toISOString()),
    };
    this.diagramId = options.diagramId;
  }

  /** Whether a change is waiting to be written. */
  get isPending(): boolean {
    return this.#timer !== null;
  }

  /** Call after every change to the document. */
  schedule(): void {
    this.cancel();
    this.#timer = setTimeout(() => {
      this.#timer = null;
      void this.#write();
    }, this.#options.delayMilliseconds);
  }

  /** Writes a waiting change now, for example when the page is being hidden. */
  async flush(): Promise<void> {
    if (this.#timer !== null) {
      this.cancel();
      await this.#write();
    }
    await this.#writing;
  }

  /** Drops a waiting change, for example after Save wrote the document itself. */
  cancel(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
  }

  #write(): Promise<void> {
    const { drafts, readDocument, now, onProblem } = this.#options;
    const diagramId = this.diagramId;
    // One write at a time, in order, so an older draft never replaces a newer one.
    this.#writing = this.#writing.then(async () => {
      try {
        const bytes = await readDocument();
        const writtenAt = now();
        await drafts.writeAndGiveAway({ diagramId, bytes, writtenAt });
        this.lastWrittenAt = writtenAt;
      } catch (error) {
        onProblem?.(toStorageError(error, "The recovery draft could not be written."));
      }
    });
    return this.#writing;
  }
}
