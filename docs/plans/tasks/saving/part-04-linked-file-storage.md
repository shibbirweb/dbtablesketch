# Part 4: Linked file storage

## Goal

A diagram's link to a file survives a reload, a closed tab and an app update (PG-09.5, the storage half): the browser database moves to version 2 with a `fileLinks` store, and a `FileLinks` class reads, writes and removes each diagram's file handle, the folder's handle and name when Save as chose a folder (D9; null for an opened file, D10), the file name and the file's last known stamp (last modified time and size). No UI change; part 5 uses it.

## Read first

- `README.md` and Handoff from part 3 (the owner's review).
- `apps/web/src/lib/storage/browser-database.ts` (whole, 91 lines).
- `apps/web/src/lib/storage/recovery-drafts.ts` and `recovery-drafts.test.ts` (the pattern to copy).

## Known facts

- The database is `dbtablesketch` version 1 with stores `diagramSummaries`, `diagramDocuments` and `recoveryDrafts`, created in `upgradeBrowserDatabase` (`browser-database.ts:8` to `:25`). Checked 2026-12-06 on `acba9b1`.
- IndexedDB can store a `FileSystemFileHandle` (structured clone) in Chromium; tests use `fake-indexeddb` (see `browser-storage.test.ts` imports).

## Code

To be written just before this part starts.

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
