# Part 3: Import dialog and ready

## Goal

An e2e test (real page, a spec file of its own) that a hosted dump opened in the import dialog shows the detected dialect and imports; the CHANGELOG line; every check green; the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `dump-shapes.md` (its "For part 3" list) and Handoff from part 2.
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 2's fixtures: `apps/web/src/lib/core/ts-core/import/sql/fixtures/hosted-dumps/` (`supabase.sql`, `neon.sql`, `rds-postgresql.sql`, `planetscale.sql`, `rds-mysql.sql`); the expected counts per fixture are in `ts-core/import/hosted-dumps.test.ts`.
- (2026-12-11, adviser) The import dialog shows the detected dialect in a select named "SQL dialect" (`features/canvas-ui/import-dialog/import-dialog.svelte:219` to `:224`) and the counts in `[data-import-counts]`.
- (2026-12-11, adviser) Pattern to copy: `apps/web/tests/e2e/import-dialog.spec.ts:102` to `:148` (open the sample with `openSample`, Ctrl/Cmd+I, "Upload a file", the file chooser with `setFiles({ name, mimeType, buffer })`, the counts, then `getByRole("combobox", { name: /^SQL dialect/ })`); `importDialog` and `readPastedSql` helpers there.

## Code

Files: `apps/web/tests/e2e/import-hosted-dumps.spec.ts` (new), `CHANGELOG.md`, `dump-shapes.md`.

1. `import-hosted-dumps.spec.ts`, real page only (the design preview has its own import flow; check `openSample` sides and use the real one), each test on its own page:
   - `DB-03.1 a Supabase schema dump uploaded to the import dialog is read as PostgreSQL and imports`: read the fixture with `readFileSync` (path from the spec file to the fixtures folder), upload it as `supabase.sql`, the dialect select shows `postgresql`, the counts match `hosted-dumps.test.ts`'s Supabase row, click Import, the dialog closes and the status bar's table count grows by the fixture's table count (as `tests/performance/import-speed.spec.ts` reads it with `tableCount`).
   - `DB-03.1 a PlanetScale schema dump uploaded to the import dialog is read as MySQL`: the same up to the dialect select showing `mysql` and the counts (the online shop is PostgreSQL, so the log's dialect note may appear; do not import).

2. `CHANGELOG.md` under `## [Unreleased]` `### Added`, one user line, for example: "Schema dumps from Supabase, Neon and Amazon RDS (PostgreSQL) and PlanetScale and Amazon RDS (MySQL) import with the right SQL dialect; their extension, policy, grant and publication lines no longer clutter the import log, and a foreign key to a table the dump leaves out (such as `auth.users`) is named with its schema."

3. Fill the part 3 Result in `dump-shapes.md`. Push, read `gh pr checks 556`, fix what this part broke (RL-09.2 in `relationships.spec.ts` is a known flake: re-run, do not fix it here). When every check passes: tick Status, rewrite Handoff (a final summary for the fold), commit, push, `gh pr ready 556`.

Local checks: `bun run check` (never Playwright on the laptop).

## Steps

1. `git pull` on `feat/hosted-database-dumps`.
2. Follow the Code section.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`test:[#52] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 556`.

## Done when

- The e2e test names DB-03.1 and the pull request is ready.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
