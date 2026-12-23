# Part 4: DBML in the app

## Goal

DBML is a format of the import dialog, and `.dbml` and `.rb` files open as `.sql` files do. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 3's Handoff.
2. IM-09 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. PG-09.1 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
4. The files the Code section names.

## Known facts

- `import-dialog.svelte` has the list `formats`, `accept` and the words; `formatsWithDialect` (`import-source.ts`) the formats with a database choice. The dialog is on the design preview and the real page.
- `.sql` is tested by name in `opened-files.ts`, `sql-file.ts`, `diagram-storage-controller.svelte.ts`, `launchpad-dialog.svelte` and `routes/+page.svelte`; `openableExtensions` and the picker's `accept` are in `storage/file-storage.ts`. In server mode a dropped SQL file goes to the launchpad's Import SQL.
- `open` takes the formats of `IMPORTED_OPEN_FORMATS` (`open_imported.rs`).
- The first load has about 3,000 bytes left; `editor-messages.ts` is not in it, `en.ts` is.
- A refused text's message is "Line 6, column 3: ..." with `line` and `column` in the details (D10).
- `import.wasm` has about 1,700 bytes left and `core.wasm` about 2,400: this part changes no Rust but for a fault, and nothing goes into either.
- This branch changes `release.yml`, so CI builds the releases, and both `release build (...-apple-darwin)` jobs are required for the merge. When GitHub had no Mac for them, re-run them once (`gh run rerun <run> --failed`); if there is still none, say so in Handoff and end the part: the adviser sees to them. They do not keep `gh pr ready` from running.
- Another branch (`feat/version-history`) changes `CHANGELOG.md`, `diagram-editor.svelte`, `app-prefetch.ts` and `diagram-storage-controller.svelte.ts`: keep changes there small.

## Code

Files: the import dialog and its messages; the files above; new `apps/web/src/lib/storage/imported-files.ts`; new `apps/web/tests/e2e/import-dbml.spec.ts`; the website's facts and landing texts; `CHANGELOG.md`; this README.

1. **The dialog:** DBML in `formats`, `.dbml` in `accept`, with the database choice, and the words name it as short as Rails' part 4 kept them.
2. **One list of files the core reads** (D5): `imported-files.ts` with the extensions `.sql`, `.dbml` and `.rb` and what a new diagram is named after (`schema.rb` gives `schema`). Every place that tests for `.sql` asks it. A `.rb` that is no `schema.rb` is refused by the core with its message, not by its name. Saving never writes over such a file, as for SQL.
3. **Server mode:** the launchpad's Import takes the same files; its words say more than SQL only where they are read.
4. **Loading:** while `dbml.wasm` is fetched the dialog shows Reading, and a fetch that fails (offline) shows a message a person understands, with nothing changed; reading again after that works.
5. **End to end, CI only**, both pages where the preview has the dialog, titles by criterion: IM-09.7 a pasted text shows DBML and its counts, one with an error its line and column; IM-09.6 the skipped blocks with their lines; IM-09.5 a group and a note on the canvas after Import, one Undo; IM-09.7 and PG-09.1 a `.dbml` file by upload, File > Open and drop; a `schema.rb` by File > Open.
6. **Website:** DBML among the import formats, its texts and tests. Nothing in `docs/wiki/`.
7. **CHANGELOG**, Added: one line for DBML import, one for opening `.dbml` and `schema.rb` files.

## Steps

1. `git pull` on `feat/dbml-import`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The end-to-end tests pass in CI and the pull request is ready.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the first load is under its budget, which is unchanged.
- Tick this part in README Status and rewrite README Handoff.
