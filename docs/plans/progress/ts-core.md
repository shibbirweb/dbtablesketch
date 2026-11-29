# Temporary TypeScript core and conformance suite (CR-02 #251, CR-05 #254)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/ts-core` |
| **Branch** | `feat/ts-core` |
| **Owned folders** | `apps/web/src/lib/core/`, the conformance tests in `packages/core-protocol/`, `docs/plans/09-core-interface.md`; small edits to `eslint.config.js` (CR-02.3 rule) and `apps/web/package.json` |
| **Pull request** | #341, #343 and #349 merged; third core pull request (the remaining operations) being opened |
| **Status** | last pull request from this worktree (owner decision 2026-11-30: work returns to the main folder); handoff below |

## Next up

This worktree closes after its last pull request (the remaining operations). Handoff for the main folder:

**Where things stand**

- The temporary TypeScript core lives in `apps/web/src/lib/core/ts-core/` and runs in a Web Worker (`lib/core/core-worker.ts`, started by `startCoreWorker()` in `lib/core/start-core-worker.ts`). The UI reaches it only through `CoreClient` from `#lib/core` (`lib/core/core-client.ts`); the CR-02.3 ESLint rule in `eslint.config.js` and `lib/core/import-boundary.test.ts` enforce that.
- Implemented requests: `hello`, `new`, `open` (our JSON only), `close`, `serialize` (with `mark_saved`), `stats`, `diagram.summary`, `cancel` (always `not_found`: no jobs yet), `apply`, `undo`, `redo`, `index.get`, `viewport.set`, `object.get`, `render.get`, `search`, `validate`, `clipboard.copy`.
- Implemented operations: every operation in `packages/core-protocol/src/operations.ts` except `dialect.change` (Phase 2, DB-14; refused with `unsupported`).
- Not implemented yet (they fail with `unsupported` and are missing from `hello` capabilities): `import.parse`, `import.apply`, `import.discard`, `export`, `layout.auto`, `diff` (VH-05, Phase 2), `dbml.get` and `dbml.edit` (Phase 2).
- How it is built: requests and operations are registries (`ts-core/requests/*.ts`, `ts-core/operations/*.ts`, wired in each folder's `index.ts`). Operations change the document only through `ChangeRecorder` (`ts-core/change-recorder.ts`), which records undo steps; `run-operations.ts` runs a batch atomically; `history.ts` keeps undo and redo (redo replays operations, and ids the core made are replayed through `newId`). `core-state.ts` holds the document, revision, saved revision, viewport and issues, and sends `changed`, `history`, `dirty` and `issues`. Validation rules are a registry in `ts-core/validation/`. `ts-core/dbml/write-dbml.ts` writes DBML (used by `clipboard.copy`; the start of DBML export).
- Conformance suite: `packages/core-protocol/conformance/` (`checks/*.ts`, one file per area, listed in `checks/index.ts`). Each check names the capabilities it needs (skipped otherwise) and what it covers (`conformanceCoverage()`). 82 checks, all passing against the TypeScript core in `apps/web/src/lib/core/ts-core/ts-core.test.ts` (in-process) and `apps/web/src/lib/core/core-worker.test.ts` (real worker).
- Protocol details settled while building are in `docs/plans/09-core-interface.md` (capabilities, session details, apply rules and defaults, operation rules, viewing details, issue codes, clipboard payload).
- No criterion of CR-02 or CR-05 is ticked yet. Tests already name CR-02.1 (`core-worker.test.ts`) and CR-02.3 (`import-boundary.test.ts`).

**What is left, in order**

1. Import (CR-02.1, IM-01, `docs/plans/acceptance/03-import-export.md`): `import.parse` (`{ bytes, format?, dialect? }` to `{ import_id, format, stats, warnings, skipped, conflicts }`, nothing changed yet), `import.apply` (`{ import_id, on_conflict: "keep_both" | "override", position? }` to `{ revision, created_ids }`, one undo step; refused with `unsupported` while read-only, like `apply`), `import.discard`. Phase 1 formats: our JSON and SQL DDL (DBML import is Phase 2, IM-09). Add an importer registry under `ts-core/import/` (one importer per format), keep parsed imports in `CoreState` by `import_id` and clear them on `new`, `open` and `close`. `import.apply` should go through `runOperations` (for example as `table.add` and `relationship.add` operations with core-made ids via `newId`), so undo, redo and `changed` work unchanged. Large imports report `progress` events and honour `cancel` (then `cancel` stops returning `not_found` for running jobs). Let `open` accept SQL by delegating to the importer (09: `open` reads our JSON, SQL, DBML and Rails), and add `open:sql` and `import:sql` capabilities.
2. Export (CR-02.1, EX-01 and EX-11): `export` (`{ format, scope, options }` to `{ filename, mime, bytes }`). Phase 1 formats from the core: `sql` per dialect (optional `INSERT`s from records), `json` (our format via `writeDiagramFile`, scope-filtered), `dbml` (extend `write-dbml.ts`), `markdown_ai`, `laravel`, `laravel_blueprint`, `adonis`; check `11-ui-architecture.md` (Export) and `03-import-export.md` for which are Phase 1. An exporter registry under `ts-core/export/`, `export:<format>` capabilities, bytes transferred back (`core-worker.ts` already transfers result ArrayBuffers).
3. Conformance checks for import and export (`checks/import-checks.ts`, `checks/export-checks.ts`), including undo of `import.apply`, `parse_error` for broken SQL, and the read-only refusal of `import.apply` (add it to `checks/read-only-checks.ts` and to the read-only test in `core-worker.test.ts`).
4. CR-05.1: add a test in `apps/web/src/lib/core/core-worker.test.ts` named `CR-05.1 ...` that compares `conformanceCoverage()` with the Phase 1 requests, operations (all but `dialect.change`) and error codes; tick CR-05.1 and CR-05.2 when it and the worker conformance test pass in CI (the acceptance job reads `apps/web` reports since #342). Decide whether `layout.auto` is Phase 1 (CV-06) before that.
5. CR-02.4 crash recovery: when the worker fails (`workerTransport(...).onFailure`, `lib/core/worker-transport.ts`), restart it, reopen the recovery draft (storage writes drafts with `serialize` and `mark_saved: false`, PG-08.3; read them through the storage worktree's code in `apps/web/src/lib/storage/recovery-drafts.ts`), fail pending requests (`CoreClient.failPending`), and tell the user the work is restored and the undo history was lost (a toast; the message belongs in `lib/i18n/en.ts`). Test with a worker that throws on purpose. The UI part touches app folders outside `lib/core`.
6. CR-02.2: the main thread never blocks over 50 ms while the core imports a 1 MB SQL file. Needs import first; measure with a long-task observer or timestamps in a Playwright test against the built app, through `bun scripts/run-exclusive.ts`.
7. CR-02.1 can be ticked once import, export and the above are in and the worker test covers them.

## Update log

- 2026-11-30: feat:[#251] temporary TypeScript core in a Web Worker with CoreClient, session requests, apply, undo and redo for the first operations, read-only refusals; CR-05 conformance suite with capability-based skipping, per-operation undo and redo checks; CR-02.3 import rule. Work in progress, no pull request yet.
- 2026-11-30: docs:[#251] 09-core-interface.md records what building the core settled: capability names, session details (revision 0 on open, serialize clears dirty, no_document, open error codes, meta stamping, transferred bytes), apply rules (events before the response, empty ops, op_index, defaults), where the TypeScript core lives and how the conformance suite skips and counts coverage.
- 2026-11-30: chore:[#251] #341 (Vitest and workspace packages in apps/web) merged by the adviser with every check green; merged `develop` into `feat/ts-core`.
- 2026-11-30: docs:[#251] opened #343 into `develop`.
- 2026-11-30: chore:[#251] merged `develop` again for #342 (the acceptance job now runs the apps/web Vitest suite), so the CR-02 tests count in CI.
- 2026-11-30: #343 merged by the adviser as `012a7bc`; branch restored at `29e1273` and fast-forwarded to `develop`.
- 2026-11-30: feat:[#251] viewing (`index.get`, `viewport.set` with stubs and `changed.upserted`, `object.get`, `render.get`), fuzzy `search`, validation rules registry with `validate` and the `issues` event, `clipboard.copy` (our JSON plus DBML) and `objects.paste` (ids replayed on redo); `diagram.summary` and `serialize`'s `mark_saved` for the storage worktree; 09-core-interface.md records them and the Persistence block now matches storage's port (rename; version methods with VH-01). Conformance suite: 55 checks.
- 2026-11-30: #349 merged by the adviser as `f4f312b`; branch restored at `3bd8ec9`; merged `develop` (with storage's #346).
- 2026-11-30: feat:[#251] the remaining Phase 1 operations: schema and enum add, update and delete; `table.duplicate`; index add, update, delete and move; check add, update and delete; group add, update, delete (keep or delete members) and set members; note add, update and delete; `records.set` and `records.update_cells`; `objects.delete` and `objects.recolor`. Deletes share one module. 09-core-interface.md records the operation rules. Conformance suite: one more check per operation (apply, undo exact, redo exact) and an enum conflict check, 82 checks in all, all passing in-process and in a real worker.
- 2026-11-30: docs:[#251] handoff written in Next up: the worktree closes after this pull request (owner decision); import, export, CR-05.1, CR-02.4 and CR-02.2 continue in the main folder.
