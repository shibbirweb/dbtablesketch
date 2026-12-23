# Part 2: How to get your schema

## Goal

Source explains how to get a schema out of each database and tool, and what those commands write imports (IM-08).

## Read first

1. This plan's README and part 1's Handoff.
2. IM-08 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. `packages/core-protocol/fixtures/sql-import/README.md`, for how a fixture and its source are recorded.
4. The files the Code section names.

## Known facts

- IM-08.1 has the list of commands with their exact text; each is a claim about another tool: check it in that tool's own documentation, and write the address beside it in the test.
- SQL fixtures and their payloads are in `packages/core-protocol/fixtures/sql-import/`, their sources named in its README; Rails' `structure.sql` is SQL.
- The laptop runs no database for this. CI's `sql` job has MySQL and PostgreSQL, and the Laravel project the migrations are tested with (`apps/web/tests/laravel/`).
- Part 1 split the dialog: the help goes into `import-source-step.svelte`, below the input. The text field takes the free height (at least 10rem) and the step scrolls; the help must leave both true at 360 px.
- `develop` gets a fix for a slow test (`CR-02.1` in `core-worker.test.ts`, which times out at 30 s on slow runners) with #957. Before the first push run `git fetch && git merge origin/develop -m "chore:[#134] merge develop into feat/import-dialog-steps"`.
- The Rust core and `import.wasm` have almost no room (about 1,600 bytes): a fault a fixture shows is fixed only when the fix is a few lines, and is otherwise written down in Handoff with the statement that fails.

## Code

Files: `apps/web/src/lib/features/canvas-ui/import-dialog/schema-help.svelte` and `schema-commands.ts` (new), `import-source-step.svelte`, `editor-messages.ts`, new fixtures in `packages/core-protocol/fixtures/sql-import/`, the import tests of both cores.

1. **`schema-commands.ts`**: one list, each entry with its source, its dialects and its command; SQL Server Management Studio's entry is steps, not a command, and has no Copy.
2. **The help** (IM-08.1): "How to get your schema" on Source, closed at first, open or closed kept while the dialog is open; the open diagram's dialect's entries first. It never pushes Next out of the dialog.
3. **Copy** (IM-08.2) puts the exact command on the clipboard and shows Copied, said to screen readers too; when the browser refuses, the command is selected to copy by hand.
4. **Fixtures** (IM-08.3): `SHOW CREATE TABLE` (MySQL), `php artisan schema:dump` for MySQL and PostgreSQL, `prisma migrate diff --script` for MySQL and PostgreSQL, Rails' `structure.sql`. Real output, of a tool run in CI or of a published project whose license lets us keep it (its license, address and commit beside it); when neither can be had for one, write it from the tool's documented form, say so in the README and in Handoff. Table counts taken from the text by other means; the `migrations` and `schema_migrations` rows are in the log as skipped (IM-06.1).
5. **Faults** a fixture shows are fixed in both cores, small, with the sizes watched; what does not fit goes to Handoff.
6. **Tests**: Vitest for the exact text of every command; `import-schema-help.spec.ts` on both pages with the clipboard read back; every fixture through both cores; the open help in `axe-every-screen.spec.ts`.

## Steps

1. `git pull` on `feat/import-dialog-steps`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The three criteria of IM-08 have tests, and every command has been checked in its tool's documentation.
- Each new fixture names where it comes from.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no product is named but the databases and tools a command belongs to.
- Tick this part in README Status and rewrite README Handoff.
