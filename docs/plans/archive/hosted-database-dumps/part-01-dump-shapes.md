# Part 1: Dump shapes

## Goal

`dump-shapes.md`: for each of Supabase, Neon and RDS (PostgreSQL) and PlanetScale and RDS (MySQL), how its schema dump is made, the statements it adds to a plain `pg_dump --schema-only` or `mysqldump --no-data` of the same schema, what the importer does with each today, and the list of changes for part 2. No code changes.

## Read first

- `README.md` (rules, the `dump-shapes.md` format, D3) and Handoff.
- `docs/plans/acceptance/01-canvas-editor.md` lines 426 to 431 (DB-03).
- `apps/web/src/lib/core/ts-core/import/sql/fixtures/real-dumps/README.md` (how the plain tool dumps were made and kept).
- `apps/web/src/lib/core/ts-core/import/sql/statement-kinds.ts` (the statement kinds the importer parses or skips), by `grep -n` and line ranges.

## Known facts

- (2026-12-11, adviser) The importer parses tables, columns, keys, indexes, enums and relationships and lists every other statement as skipped with its line (`sql-schema-builder.ts:67` to `:88`, `statement-kinds.ts`); `real-dumps.test.ts` checks plain tool dumps of five open source schemas by counts and skipped kinds.
- (2026-12-11, adviser) Dialect detection (DB-08, `detectSqlDialect` in `import/sql/sql-importer.ts`) uses `SERIAL`, `JSONB`, `::` casts for PostgreSQL and backticks, `AUTO_INCREMENT`, `ENGINE=` for MySQL; unit tests in `import/sql/dialect-detection.test.ts`.
- (2026-12-11, adviser) The project has no accounts on these hosts (D3): the shapes come from each provider's own documentation of its dump or migration commands.

## Code

No code. For each provider, from its documentation (fetch pages with `curl` into `~/prefetch/dbtablesketch/hosted-database-dumps/`, extract text with grep or sed; WebSearch to find them):

- Supabase: the schema dump command its CLI documents (for example `supabase db dump`), which schemas it includes or excludes, and what it adds: extension schemas and `CREATE EXTENSION ... WITH SCHEMA`, row level security (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`, `CREATE POLICY`), grants to its roles, publications, event triggers, `ALTER DEFAULT PRIVILEGES`, `SET` lines, `COMMENT ON`.
- Neon: how it documents a schema dump (`pg_dump` against a Neon connection string) and anything Neon-specific in the output (roles, `neon` schemas or extensions).
- RDS PostgreSQL: `pg_dump` output with RDS roles (`rds_superuser`, `rdsadmin`) in `OWNER TO` and grants.
- PlanetScale: its dump command (for example `pscale database dump`, one file per table) and what Vitess adds (comments, collations, `utf8mb4` defaults, foreign keys present or not).
- RDS MySQL: `mysqldump` output with `DEFINER` clauses, `SET @@GLOBAL.GTID_PURGED`, `SET @@SESSION.SQL_LOG_BIN`.
- For every extra statement: what the importer does with it today. Read `statement-kinds.ts`; where reading is not enough, run a two-line sample through the core in a throwaway Vitest file under `~/prefetch/` (never committed) or note "check in part 2".
- Under the sections: a "For part 2" list (the five fixture files to write, each with the statements it must hold, and the importer changes, smallest first) and "For part 3" (which fixture the e2e opens).
- Pattern to copy: the row style of `docs/plans/archive/dialect-criteria/coverage.md`, sources at the end with dates, unverified facts marked (verify).
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/hosted-database-dumps`.
2. Write `dump-shapes.md`, one provider section at a time (clean stop point: after any section).
3. Add the "For part 2" and "For part 3" lists and any question for the adviser as Q1, Q2.
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#52] the hosted database dump shapes`), push, wait for CI.

## Done when

- `dump-shapes.md` has the five sections with documentation links and the two lists.
- CI passes on the head commit.

## Review before ending

- Re-open two documentation links and two `path:line` references and confirm them.
- Tick this part in README Status and rewrite README Handoff.
