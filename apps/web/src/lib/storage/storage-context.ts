// The storage the app uses (saved diagrams, recovery drafts and files), provided once by the root layout through Svelte context
// (10-architecture.md, Frontend patterns: no global singletons). Static mode is the only mode
// so far: saved diagrams and recovery drafts both live in IndexedDB, over one connection.
// Server mode (Phase 1b) provides ServerStorage here instead.
import { getContext, setContext } from "svelte";

import { sharedDatabaseConnection } from "./browser-database.ts";
import { BrowserStorage } from "./browser-storage.ts";
import { FileLinks } from "./file-links.ts";
import { FileStorage } from "./file-storage.ts";
import { RecoveryDrafts } from "./recovery-drafts.ts";
import type { StorageAdapter } from "./storage-adapter.ts";
import { StoragePersistence } from "./storage-persistence.svelte.ts";

export type AppStorage = {
  diagrams: StorageAdapter;
  recoveryDrafts: RecoveryDrafts;
  /** Linked files (PG-09.5). */
  fileLinks: FileLinks;
  /** Open files, the folder Save as writes into, and downloads (PG-09, PG-11). */
  files: FileStorage;
  /** Asks the browser to keep the app's storage on the first save (PG-08.8). */
  persistence: StoragePersistence;
};

const contextKey = Symbol("app-storage");

/** Storage for static mode: this browser's IndexedDB. */
export function createBrowserAppStorage(): AppStorage {
  const database = sharedDatabaseConnection();
  return {
    diagrams: new BrowserStorage({ database }),
    recoveryDrafts: new RecoveryDrafts(database),
    fileLinks: new FileLinks(database),
    files: new FileStorage(),
    persistence: new StoragePersistence(),
  };
}

export function provideAppStorage(storage: AppStorage): AppStorage {
  return setContext(contextKey, storage);
}

export function useAppStorage(): AppStorage {
  const storage = getContext<AppStorage | undefined>(contextKey);
  if (!storage) {
    throw new Error("useAppStorage needs provideAppStorage in a parent component");
  }
  return storage;
}
