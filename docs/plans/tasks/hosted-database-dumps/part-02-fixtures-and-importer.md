# Part 2: Fixtures and importer

## Goal

Five fixtures in `apps/web/src/lib/core/ts-core/import/sql/fixtures/hosted-dumps/` (one per provider, written by us, D3) with a README; the importer accepts or skips every extra statement `dump-shapes.md` lists; `hosted-dumps.test.ts` with one test per provider naming DB-03.1: the dialect is detected without a choice, the counts match, the skipped kinds are the expected ones, no import error.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `dump-shapes.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1 ran every sample statement through `sqlImporter.parse`: all five providers detect the right dialect and import with no error; only `ALTER DEFAULT PRIVILEGES` and `ALTER PUBLICATION ... ADD TABLE` are listed as skipped noise, and the foreign key to `auth.users` warns naming only `users` (`dump-shapes.md`, Handoff).
- (2026-12-11, adviser) `sessionSetup` (`ts-core/import/sql/statement-kinds.ts:372` on) is the kind for quiet statements: `reader.isAnyWord([...])` plus other checks; `createsObject(reader, [...])` is the helper other kinds use for `CREATE <kind>`.
- (2026-12-11, adviser) `requireTable` (`ts-core/import/sql/sql-schema-builder.ts:190` to `:199`) warns `${what} refers to table ${name.name}, which is not defined; it was not imported`; `QualifiedName` has the schema when the statement wrote one.
- (2026-12-11, adviser) Pattern for the test: `ts-core/import/real-dumps.test.ts` (fixtures imported with `?raw`, one row per dump with expected counts, skipped kinds and expected warnings); the fixtures README pattern: `import/sql/fixtures/real-dumps/README.md`.

## Code

Files: `ts-core/import/sql/fixtures/hosted-dumps/` (five `.sql` files and `README.md`, new), `ts-core/import/sql/statement-kinds.ts`, `ts-core/import/sql/sql-schema-builder.ts`, `ts-core/import/hosted-dumps.test.ts` (new), and the importer's existing unit tests for the two changes (`ts-core/import/import.test.ts`).

1. The five fixtures exactly as `dump-shapes.md` "For part 2" items 1 to 5 describe, written by us (D3): made-up table names (a small shop or a notes app, different per fixture), hosts, roles beyond the provider's own, and no data rows. The README: one row per file with the provider, the dialect, the documentation it follows (links from `dump-shapes.md` Sources) and "written for this test suite, not a real dump"; no license file needed.

2. D4: in `sessionSetup`, add `ALTER DEFAULT PRIVILEGES`, `CREATE PUBLICATION` and `ALTER PUBLICATION` as quiet, and name them in its doc comment. `CREATE POLICY` stays listed. A unit test in `import.test.ts` titled `IM-06.1 default privileges and publications are neither listed nor warned about` (IM-06.1 is the skipped statements criterion; check its wording in `docs/plans/acceptance/03-import-export.md` and pick the closest import criterion if it does not fit).

3. D5: in `requireTable`, write the table as `schema.name` when `name.schema` is set. The existing test at `import.test.ts:546` keeps passing; add one with a schema-qualified missing table.

4. `hosted-dumps.test.ts` as `dump-shapes.md` describes: one row per fixture, `describe.each`, titles `DB-03.1 a <provider> schema dump imports as <dialect>` (Supabase, Neon, RDS PostgreSQL as PostgreSQL; PlanetScale, RDS MySQL as MySQL), `import.parse` with no dialect chosen, counts counted by hand from the fixture (write the count beside each `CREATE TABLE` in your head, not from the importer's output), skipped kinds and expected warnings, and no other warnings.

5. Fill Result per provider in `dump-shapes.md`.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/core/ts-core/import` and `bun run check`.

## Steps

1. `git pull` on `feat/hosted-database-dumps`.
2. Follow the Code section.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#52] ...` or `test:[#52] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- Each provider has a fixture and a test naming DB-03.1, and `dump-shapes.md` Result is filled.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
