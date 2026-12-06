// Keeping the app's storage (PG-08.8): browsers may clear a site's storage to free disk space
// unless the site is allowed to keep it. The first browser save of a page asks once; a refusal is
// remembered so the diagram list can say the browser may clear saved diagrams.

export const storagePersistenceKey = "dbtablesketch.storage-persistence";

type StorageManagerLike = Pick<StorageManager, "persist" | "persisted">;
type PersistenceMemory = Pick<Storage, "getItem" | "setItem">;

type StoragePersistenceOptions = {
  /** The browser's storage manager; null when the browser has none. */
  storageManager?: StorageManagerLike | null;
  /** Where the answer is remembered; null when local storage is blocked. */
  memory?: PersistenceMemory | null;
};

function browserStorageManager(): StorageManagerLike | null {
  const storageManager = globalThis.navigator?.storage;
  if (!storageManager || typeof storageManager.persist !== "function") {
    return null;
  }
  return storageManager;
}

function browserMemory(): PersistenceMemory | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function readRememberedAnswer(memory: PersistenceMemory | null): string | null {
  try {
    return memory?.getItem(storagePersistenceKey) ?? null;
  } catch {
    return null;
  }
}

export class StoragePersistence {
  /** Whether the browser said no the last time it was asked, in this visit or an earlier one. */
  isRefused = $state(false);

  readonly #storageManager: StorageManagerLike | null;
  readonly #memory: PersistenceMemory | null;
  #hasAskedOnThisPage = false;

  constructor(options: StoragePersistenceOptions = {}) {
    this.#storageManager =
      options.storageManager === undefined ? browserStorageManager() : options.storageManager;
    this.#memory = options.memory === undefined ? browserMemory() : options.memory;
    this.isRefused = readRememberedAnswer(this.#memory) === "refused";
  }

  /** Asks once per page load; a browser without the API counts as granted. */
  async askOnce(): Promise<void> {
    if (this.#hasAskedOnThisPage) {
      return;
    }
    this.#hasAskedOnThisPage = true;
    const storageManager = this.#storageManager;
    if (!storageManager) {
      return;
    }
    let isGranted: boolean;
    try {
      isGranted = (await storageManager.persisted()) || (await storageManager.persist());
    } catch {
      isGranted = false;
    }
    this.isRefused = !isGranted;
    try {
      this.#memory?.setItem(storagePersistenceKey, isGranted ? "granted" : "refused");
    } catch {
      // Storage can be blocked (private windows); the answer then lasts for this visit only.
    }
  }
}
