# Part 4: Linked file storage

## Goal

A diagram's link to a file survives a reload, a closed tab and an app update (PG-09.5, the storage half): the browser database moves to version 2 with a `fileLinks` store, and a `FileLinks` class reads, writes and removes each diagram's file handle, the folder's handle and name when Save as chose a folder (D9; null for an opened file, D10), the file name and the file's last known stamp (last modified time and size). No UI change; part 5 uses it.

## Read first

- `README.md` and Handoff from part 3 (the owner's review).
- `apps/web/src/lib/storage/browser-database.ts` (whole, 91 lines).
- `apps/web/src/lib/storage/recovery-drafts.ts` and `recovery-drafts.test.ts` (the pattern to copy).

## Known facts

- The database is `dbtablesketch` version 1 (checked 2026-12-06 on `0317828`) with stores `diagramSummaries`, `diagramDocuments` and `recoveryDrafts`, created in `upgradeBrowserDatabase` (`browser-database.ts:8` to `:25`).
- IndexedDB can store a `FileSystemFileHandle` (structured clone) in Chromium; tests use `fake-indexeddb` (see `browser-storage.test.ts` imports).

## Code

- Approach: a new object store next to the others and a class in the shape of `RecoveryDrafts`, sharing the one connection. Nothing uses it yet; part 5 wires it into the controller.
- Files:
  - `apps/web/src/lib/storage/browser-database.ts`: `browserDatabaseVersion = 2`; `storeNames.fileLinks: "fileLinks"` with the comment `/** FileLink records, keyed by \`diagramId\` (PG-09.5). */`; in `upgradeBrowserDatabase` add after the version 1 block:
    ```ts
    if (oldVersion < 2) {
      database.createObjectStore(storeNames.fileLinks, { keyPath: "diagramId" });
    }
    ```
  - `apps/web/src/lib/storage/file-links.ts` (new), header comment: `// Linked files (PG-09.5, D9 and D10 of the saving plan): the file a diagram is saved to, kept in\n// browser storage so the link survives a reload, a closed tab and an app update. Only browsers with\n// the File System Access API (Chrome, Edge) make links. Not part of the StorageAdapter port: server\n// mode keeps links in the browser too.`
    ```ts
    import { requestResult, sharedDatabaseConnection, storeNames, transactionDone } from "./browser-database.ts";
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
      constructor(database: () => Promise<IDBDatabase> = sharedDatabaseConnection())
      /** The diagram's link, or null when it has none. */
      async read(diagramId: string): Promise<FileLink | null>
      /** Every link, for the diagram list's file names (PG-09.8). */
      async list(): Promise<FileLink[]>          // objectStore.getAll()
      /** Writes the link, replacing the diagram's earlier one. */
      async write(link: FileLink): Promise<void>
      /** Keeps a new stamp after the file was read or written; does nothing when there is no link. */
      async updateStamp(diagramId: string, stamp: FileStamp): Promise<void>
      // one readwrite transaction: get, then put { ...link, stamp } when found
      async remove(diagramId: string): Promise<void>
    }

    /** The stamp of a file as the browser reports it now. */
    export function stampOf(file: { lastModified: number; size: number }): FileStamp
    /** Whether two stamps describe the same file contents as far as the browser can tell. */
    export function isSameStamp(first: FileStamp, second: FileStamp): boolean
    ```
    Each method body copies `RecoveryDrafts.write`, `.read` and `.remove` (`recovery-drafts.ts:29` to `:65`): the same try, `transaction`, `transactionDone` or `requestResult`, and `toStorageError` with the messages "The file link could not be read.", "The file links could not be read.", "The file link could not be written.", "The file link could not be removed.".
  - `apps/web/src/lib/storage/browser-storage.ts`: `remove()` (`:125` to `:139`) also deletes from `storeNames.fileLinks` in the same transaction (add it to the store list and one more `delete(diagramId)` line); update its doc comment in `storage-adapter.ts:29` to "Deletes a saved diagram, its recovery draft and its file link."
  - `apps/web/src/lib/storage/storage-context.ts`: `AppStorage` gains `/** Linked files (PG-09.5). */ fileLinks: FileLinks;` and `createBrowserAppStorage` makes `new FileLinks(database)`. Check `grep -rn "AppStorage = \|recoveryDrafts:" apps/web/src apps/web/tests` for other places that build an `AppStorage` (test helpers) and add `fileLinks` there too.
  - `apps/web/src/lib/storage/file-links.test.ts` (new), copying `recovery-drafts.test.ts:1` to `:35` (a fresh `IDBFactory` from `fake-indexeddb`, `sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory))`). A handle stand-in: `fake-indexeddb` clones plain objects, so use `{ kind: "file", name: "orders.dbts.json" } as unknown as FileSystemFileHandle` and `{ kind: "directory", name: "Projects" } as unknown as FileSystemDirectoryHandle`.
  - `apps/web/src/lib/storage/browser-storage.test.ts`: one new test.
- Test titles:
  - `file-links.test.ts`: `PG-09.5 a link is read back after the page is opened again, until it is removed`; `PG-09.5 a file opened from the computer is linked without a folder`; `PG-09.7 updateStamp keeps the file's last stamp and ignores a diagram with no link`; `list returns every link`; `isSameStamp compares the last modified time and the size`.
  - `browser-database` upgrade, in `file-links.test.ts`: `PG-09.5 opening a version 1 database upgrades it and keeps every saved diagram and draft`: open the raw factory at version 1 with only the three version 1 stores (create them in an `onupgradeneeded` written in the test), put one summary, one document and one draft, close; then `openBrowserDatabase(databaseFactory)` and check `database.version === 2`, `objectStoreNames.contains("fileLinks")`, and the three records are still there (read through `BrowserStorage.list()`, `.load()` and `RecoveryDrafts.read()`).
  - `browser-storage.test.ts`: `PG-09.5 deleting a diagram removes its file link`.
- The e2e helper `tests/e2e/browser-storage.ts` opens the database at `browserDatabaseVersion` without an upgrade handler after the app made it, so it follows the new version by itself; do not change it.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section: the version 2 upgrade, `FileLinks` and its tests; `BrowserStorage.remove` also removes the diagram's link.
3. Run `cd apps/web && bunx --bun vitest run src/lib/storage` and `bun run check`.
4. Commit (`feat:[#248] keep each diagram's linked file handle in browser storage`) with Status and Handoff, push, wait for CI.

## Done when

- The unit tests named in the Code section pass (an upgrade from version 1 keeps every saved diagram and draft), CI passes.

## Review before ending

- Handoff names the `FileLinks` API as built, for part 5.
- Tick this part in README Status and rewrite README Handoff.
