# Part 3: Versions in the web app

## Goal

The storage port tags, lists, loads and deletes versions, in the browser's storage and against the server (the storage half of VH-01.4, VH-01.5 in the browser). The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/09-core-interface.md`, Persistence.
3. The files the Code section names.

## Known facts

- `storage/browser-database.ts` opens the IndexedDB database, version 2, and adds stores by version; `RecoveryDrafts` and `FileLinks` are classes of their own over the shared connection, and `BrowserStorage.remove` deletes a diagram's records in every store in one transaction.
- `ServerStorage` keeps the revision of each diagram this tab loaded or saved (`revisionOf`); its private `#request` turns every answer into JSON or a `StorageError`.
- The wire is in Handoff. The document comes as JSON; `load` writes it as text in the file format's layout.
- Tests: `browser-storage.test.ts` over `fake-indexeddb`, `server-storage.test.ts` over a fake `fetch`.
- The first load is 206,851 of its 210,000 bytes: nothing may push it over.
- This worktree has no WebAssembly modules yet: `cd apps/web && WASM_BINDGEN=~/prefetch/dbtablesketch/dbml-rs-spike/wasm-bindgen/wasm-bindgen-0.2.130-aarch64-apple-darwin/wasm-bindgen bun run build:wasm`, then `cargo clean`.

## Code

Files, in `apps/web/src/lib/storage/`: new `version-storage.ts` (the port), `browser-versions.ts`, `server-versions.ts`, `server-request.ts`, with their tests; `browser-database.ts`, `browser-storage.ts`, `server-storage.ts`; `docs/plans/09-core-interface.md` (Persistence); this README.

1. **The port** `VersionStorage` (D8):
   ```ts
   type VersionSummary = { id: string; name: string; note: string; taggedAt: string; revision: number | null; author: string | null };
   interface VersionStorage {
     tag(diagramId: string, version: { name: string; note: string }): Promise<VersionSummary>;
     list(diagramId: string): Promise<VersionSummary[]>; // newest first
     load(diagramId: string, versionId: string): Promise<{ summary: VersionSummary; bytes: ArrayBuffer }>;
     remove(diagramId: string, versionId: string): Promise<void>;
   }
   ```
   The name and note rules (trimmed name of 1 to 100, note of at most 2,000 code points) are one function beside the port, `versionProblems`, which the dialog will use too; the browser's `tag` refuses what it refuses.
2. **In the browser**, `BrowserVersions` over the shared connection. Database version 3 adds `diagramVersions` (summaries with `diagramId`, keyed by `id`, an index on `diagramId`) and `versionDocuments` (bytes by version id), so a list never reads a document. `tag` copies the saved bytes in one transaction (D4); a diagram that is not saved is `not_found`. Ids are UUIDv7 from the function the app has for diagram ids, if it has one. `BrowserStorage.remove` deletes the diagram's versions and their documents in its transaction; `save` and `rename` never touch them.
3. **On the server**, `ServerVersions` with the `ServerStorage` it asks for `revisionOf`. `#request` and its error reading move to `server-request.ts`, used by both, with nothing changed for `ServerStorage`. `tag` for a diagram this tab holds no revision of fails with `not_found` and sends nothing; a 409 is `conflict` with the stored revision. `load` writes the bytes as `ServerStorage.load` does, by one shared function.
4. **Nothing uses them yet**, so neither may be in the first load (D9): no import from `storage-context.ts` or a page. A comment at the port says the History panel (VH-02) loads them when it opens.
5. **Tests**, titles by criterion:
   - one list of tests run on both, the server as a small fake that keeps diagrams and versions behind `fetch`: tag, list newest first, load, remove; names twice; the rules; an unknown diagram and version; a version of another diagram;
   - VH-01.5: 20 versions and 50 saves, every one's bytes as tagged (in the browser byte for byte); removing the diagram leaves no record in either version store;
   - VH-01.4: listed again after a reload; a file downloaded or saved from the diagram holds no versions;
   - a version 2 database with a diagram, a draft and a link opens as version 3 with all of them;
   - full and blocked storage give `full` and `blocked`, and a failed `tag` leaves neither record;
   - the existing `server-storage.test.ts` passes unchanged.
6. `09-core-interface.md`: the port as it is now, in place of the three methods it announces.
7. No CHANGELOG line: nothing in the app shows versions yet. Write the first load's size from CI in Handoff.

## Steps

1. `git pull` on `feat/version-storage`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Both adapters pass the same version tests.
- The pull request is ready.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; diagrams save, list and delete as before.
- Tick this part in README Status and rewrite README Handoff.
