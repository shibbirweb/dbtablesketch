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
