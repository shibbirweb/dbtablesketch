// The storage the app uses (saved diagrams, recovery drafts and files), provided once by the root layout through Svelte context
// (10-architecture.md, Frontend patterns: no global singletons). Static mode keeps saved diagrams
// and recovery drafts in IndexedDB, over one connection; server mode keeps saved diagrams on the
// server (ServerStorage, SV-06.9) and the rest in IndexedDB as in static mode.
import { getContext, setContext } from "svelte";

import {
  browserDatabaseName,
  openBrowserDatabase,
  sharedDatabaseConnection,
} from "./browser-database.ts";
import { BrowserStorage } from "./browser-storage.ts";
import type { DiagramPlace } from "./diagram-place.ts";
import { FileLinks } from "./file-links.ts";
import { FileStorage } from "./file-storage.ts";
import { loadBrowserVersions, loadOnce, loadServerVersions } from "./load-version-storage.ts";
import { RecoveryDrafts } from "./recovery-drafts.ts";
import { ServerStorage } from "./server-storage.ts";
import type { StorageAdapter } from "./storage-adapter.ts";
import { StoragePersistence } from "./storage-persistence.svelte.ts";
import type { VersionStorage } from "./version-storage.ts";

export type AppStorage = {
  diagrams: StorageAdapter;
  recoveryDrafts: RecoveryDrafts;
  /** Linked files (PG-09.5). */
  fileLinks: FileLinks;
  /** Open files, the folder Save as writes into, and downloads (PG-09, PG-11). */
  files: FileStorage;
  /** Asks the browser to keep the app's storage on the first save (PG-08.8). */
  persistence: StoragePersistence;
  /** Tagged versions (VH-01 to VH-04); the adapter is loaded on the first call and kept. */
  versions: () => Promise<VersionStorage>;
};

const contextKey = Symbol("app-storage");
const placeContextKey = Symbol("diagram-place");

/** Storage for static mode and a server's playground: this browser's IndexedDB. */
export function createBrowserAppStorage(databaseName = browserDatabaseName): AppStorage {
  const database = sharedDatabaseConnection(() => openBrowserDatabase(undefined, databaseName));
  return {
    diagrams: new BrowserStorage({ database }),
    recoveryDrafts: new RecoveryDrafts(database),
    fileLinks: new FileLinks(database),
    files: new FileStorage(),
    persistence: new StoragePersistence(),
    versions: loadOnce(async () => {
      const { BrowserVersions } = await loadBrowserVersions();
      return new BrowserVersions({ database });
    }),
  };
}

/**
 * Storage for server mode: saved diagrams on the server; recovery drafts, file links and files in
 * this browser as in static mode, so crash recovery and Save as to a file keep working.
 */
export function createServerAppStorage(): AppStorage {
  const diagrams = new ServerStorage();
  return {
    ...createBrowserAppStorage(),
    diagrams,
    versions: loadOnce(async () => {
      const { ServerVersions } = await loadServerVersions();
      return new ServerVersions({ diagrams });
    }),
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

/** Beside the storage: where its diagrams are kept, with their addresses (diagram-place.ts). */
export function provideDiagramPlace(place: DiagramPlace): DiagramPlace {
  return setContext(placeContextKey, place);
}

export function useDiagramPlace(): DiagramPlace {
  const place = getContext<DiagramPlace | undefined>(placeContextKey);
  if (!place) {
    throw new Error("useDiagramPlace needs provideDiagramPlace in a parent component");
  }
  return place;
}
