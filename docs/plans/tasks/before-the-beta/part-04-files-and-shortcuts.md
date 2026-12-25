# Part 4: Files and shortcuts

## Goal

The app says what it does with a file.

## Read first

1. This plan's README and part 3's Handoff.
2. Issue #1050.
3. PG-11 in `docs/plans/acceptance/02-diagrams-and-storage.md` and NV-11.1 in `01-canvas-editor.md`.
4. The files the Code section names.

## Known facts

- `openFileInNewWindow` in `features/diagrams/file-transfer.ts` uses `crypto.randomUUID`, which needs HTTPS or localhost; `newObjectId` of `#lib/core` does not.
- NV-11.1 fixes the app's list of shortcuts to the preview's: the eight that are missing go into both.
- A test compares `docs/wiki/editor/keyboard-shortcuts.md` with the app's list.
- **Do this first, in a commit of its own (a fault of part 3).** `ViewportState.centerOn` goes to a table more than two screens away at once in every diagram. The design preview glides at any distance (`centerOn` in `design-preview/canvas/preview-canvas.svelte`, `behavior: "smooth"`), and the canvas has to match it. Go at once only in a diagram with more than `mostTablesOfSmallView` (100) tables, counted in the whole diagram and not in the core's last answer; in a smaller one glide at any distance, at one zoom as now. Keep the state class free of the canvas's imports: hand it the answer (the driver it is attached to, or a parameter). Unit tests for both sizes in `viewport-state.svelte.test.ts`; `code-mode-far-jump.spec.ts` (400 tables) stays as it is. Correct D7, `docs/plans/11-ui-architecture.md` where it tells of the jump, and Handoff.
- That commit must leave CM-03.6 passing in `performance` (2,000 tables, so nothing should change there).
- This is the last part: it waits for every check on its head commit, then writes the description and runs `gh pr ready`. The adviser merges.
- To read an older attempt's log use `gh api --allow-escape-sequences repos/shibbirweb/dbtablesketch/actions/jobs/<id>/logs`: `gh run view --job` answers with the newest attempt for any of them.
- `core.wasm` has about 1,900 bytes left; nothing in this part should touch it.
- `docs/wiki/` changes only where this part's own work makes a page wrong (the shortcuts page, the Prisma command).
- Begin with the check runs of the branch's newest commit (the handover after `892065ac`; its push cancels the run of the one before).

## Code

Files: `features/diagrams/file-transfer.ts`, `diagram-storage-controller.svelte.ts`, the list of shortcuts, `features/design-preview/`, `i18n/en.ts`, `docs/wiki/editor/`, `CHANGELOG.md`.

1. **New window** without `crypto.randomUUID`, with a test where it is missing.
2. **Autosave met a changed file**: one notice, once for each change of the file, with the way to decide (what Save asks). No notice again and again.
3. **Opened from the list while the file is newer**: say so, with Open the file's version, when the browser may read the file without asking; else nothing.
4. **The eight shortcuts** in the list on both pages, and the docs page follows.
5. **EX-11.2**: `tests/e2e/export-every-format-pages.ts` downloads every format but checks neither the file's name against the one the dialog shows nor its media type. Check both, for the SQL formats in their own dialects too, and name the criterion in the title of `tests/server/export-every-format.spec.ts`.
   **EX-11.4** is tested in `crates/dbtablesketch-wasm/tests/wasm-core.test.ts`, which `scripts/acceptance.ts` does not read and CI writes no report of: give that `bun test` step a JUnit report, let the check read `crates/**/*.test.ts` as a suite of its own, and look at what else it then finds.
6. **The import help's Prisma command** (`features/canvas-ui/import-dialog/schema-commands.ts`): with version 7 it ended with code 0 and wrote nothing (Prisma 7.10.1, a schema without `prisma.config.ts`). Read Prisma's documentation, run the command on a small schema, and offer only one that writes the SQL.
7. **CHANGELOG** and the description of the pull request.

## Steps

1. `git pull` on `feat/before-the-beta`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Each has a test, the notices on both pages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A diagram without a linked file sees nothing new.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
