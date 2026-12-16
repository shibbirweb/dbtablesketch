// The storage the app uses (saved diagrams, recovery drafts and files), provided once by the root layout through Svelte context
// (10-architecture.md, Frontend patterns: no global singletons). Static mode keeps saved diagrams
// and recovery drafts in IndexedDB, over one connection; server mode keeps saved diagrams on the
// server (ServerStorage, SV-06.9) and the rest in IndexedDB as in static mode.
import { getContext, setContext } from "svelte";

import { sharedDatabaseConnection } from "./browser-database.ts";
import { BrowserStorage } from "./browser-storage.ts";
import { FileLinks } from "./file-links.ts";
import { FileStorage } from "./file-storage.ts";
import { RecoveryDrafts } from "./recovery-drafts.ts";
import { ServerStorage } from "./server-storage.ts";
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

/**
 * Storage for server mode: saved diagrams on the server; recovery drafts, file links and files in
 * this browser as in static mode, so crash recovery and Save as to a file keep working.
 */
export function createServerAppStorage(): AppStorage {
  return { ...createBrowserAppStorage(), diagrams: new ServerStorage() };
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
