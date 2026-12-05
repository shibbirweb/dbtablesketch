# Part 3: Open SQL files

## Goal

The list's Open button, File > Open and a file dropped on the list page open a `.sql` file as a new diagram named after the file, and what the import skipped or warned about is shown to the user (PG-09.1). The import dialog comes in parts 4 to 6.

## Read first

- `README.md`.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 33 (PG-09.1).
- `apps/web/src/lib/features/diagrams/opened-files.ts`, `diagram-storage-controller.svelte.ts` lines 100 to 135.
- `apps/web/tests/e2e/open-and-save.spec.ts` lines 55 to 120.

## Known facts

- `checkOpenedFile` refuses every `.sql` file with `messages.fileOpening.sqlNotYet` ("SQL files open once SQL import is ready", `opened-files.ts:16` to `:20`, `en.ts:76`), checked 2026-12-06.
- `DiagramStorageController.openFile` already opens SQL bytes in the core with the file's name and never keeps an SQL file's handle (`diagram-storage-controller.svelte.ts:122` to `:129`).
- `CoreSession.open` keeps the core's `open` warnings in `session.warnings` (`core-session.svelte.ts:118` to `:128`, `:309`); no UI reads them yet.
- The diagram id of a `.dbts.json` file comes from its content (`describeDiagramFile`); an SQL file has none until the core opens it.
- `open-and-save.spec.ts:63` tests PG-09.1 for `.dbts.json` only.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Let `checkOpenedFile` accept `.sql` files and give them a new diagram id as the Code section says; remove `sqlNotYet`.
3. Show the open warnings as the Code section says.
4. Add the `.sql` cases to `open-and-save.spec.ts` (list Open, File > Open, drop on the list; the diagram opens named after the file, its tables on the canvas, the warnings shown), with a small SQL fixture file under `apps/web/tests/e2e/`.
5. Unit tests for the changed functions; `bun run check`; CHANGELOG line (SQL files open from File > Open).
6. Commit (`feat:[#248] ...`) with Status and Handoff, push, wait for CI.

## Done when

- The PG-09.1 tests pass in CI for `.dbts.json` and `.sql` on all three ways in; every other check passes.

## Review before ending

- Save to file after opening an SQL file writes a `.dbts.json`, never over the `.sql` (a unit test or the e2e test shows it).
- Tick this part in README Status and rewrite README Handoff.
