# Real dumps as SQL import fixtures (IM-05.5, #125)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/import-fixtures` |
| **Branch** | `feat/import-fixtures` (from `develop` at `7b2a038`) |
| **Owned folders** | `apps/web/src/lib/core/ts-core/import/`, the Open an SQL file section of `docs/wiki/editor/saving.md` |
| **Pull request** | #361 into `develop` |
| **Status** | in review: #361 open, CI running |

## Schemas and licenses

Each license was read from its source; every one is AGPL-3.0 compatible.

| Schema | Dialects | License | Source |
| --- | --- | --- | --- |
| Sakila 1.5 | MySQL | New BSD (Oracle), notice in the source script | https://downloads.mysql.com/docs/sakila-db.tar.gz |
| Chinook 1.4.5 | MySQL, PostgreSQL | MIT (Luis Rocha) | https://github.com/lerocha/chinook-database |
| MediaWiki | MySQL | GPL-2.0-or-later (usable under GPL-3.0, so combinable with AGPL-3.0) | https://github.com/wikimedia/mediawiki `sql/mysql/tables-generated.sql` |
| Pagila | PostgreSQL | PostgreSQL License (Devrim Gündüz) | https://github.com/devrimgunduz/pagila |
| AdventureWorks for Postgres | PostgreSQL | MIT (Polangeles LTD) over Microsoft's sample (MIT, `microsoft/sql-server-samples` `license.txt`) | https://github.com/lorint/AdventureWorks-for-Postgres |

Considered and left out:

- Northwind ports: `pthom/northwind_psql` is Ms-PL, which is not GPL
  compatible; `dalers/mywind` is BSD-2-Clause but ports Microsoft's Access
  sample with no license for the original (unclear).
- MySQL `employees` (`datacharmer/test_db`): CC BY-SA 3.0, not GPL
  compatible.
- `postgres_air`: BSD-3-Clause code, but the schema ships with ODbL data
  in a dump file; not needed.

## Done

- Fixtures in `apps/web/src/lib/core/ts-core/import/sql/fixtures/real-dumps/`,
  one folder per schema with the dumps, the license and a README (source,
  commit or version, how it was dumped). Chosen because `import.test.ts`
  already reads its SQL fixtures from `sql/fixtures/` with `?raw`, so the
  importer, its tests and their inputs stay in one folder.
- MySQL dumps from `mysql:8.4` (8.4.13): `mysqldump --no-data --routines
  --skip-dump-date --databases <name>`. PostgreSQL dumps from `postgres:18`
  (18.7): `pg_dump --schema-only <name>`. Containers removed afterwards.
- Counts cross-checked against `information_schema` and `pg_catalog`; all
  six fixtures now match exactly (tables, columns, foreign keys, indexes as
  the model keeps them).
- `real-dumps.test.ts`: six `IM-05.5 ...` tests check the detected
  dialect, the counts, the skipped statements by kind (views, materialized
  views and statements on them, triggers, functions, procedures,
  aggregates, domains; nothing else), only the expected warnings, and that
  the import applies.
- Importer fixes found by the fixtures, each with its own test in
  `import.test.ts`:
  - `KEY`, `INDEX`, `FULLTEXT` and `SPATIAL` started a table constraint in
    PostgreSQL too, so Pagila's `fulltext tsvector` column (and its index)
    was lost. The constraint words are now per dialect, and PostgreSQL's
    unreserved `EXCLUDE` only counts before `USING` or `(` (test
    `IM-05.1 PostgreSQL columns named key, index, fulltext or spatial stay
    columns`).
  - An index on a materialized view and its `ALTER TABLE ... CLUSTER ON`
    warned "refers to table ..., which is not defined". A new `CREATE VIEW`
    statement kind remembers skipped view names, and statements on them
    are listed as skipped instead (test `IM-06.1 an index on a
    materialized view ...`).
  - pg_dump's `ALTER INDEX ... ATTACH PARTITION` (110 lines in Pagila) is
    passed over without a log entry, like `ALTER TABLE ... ATTACH
    PARTITION` already was (test `IM-05.5 pg_dump's ALTER INDEX ...`).
- Docs: `docs/wiki/editor/saving.md` (materialized views left out,
  partitions come in as tables) and the existing Unreleased SQL line in
  `CHANGELOG.md` (adds materialized views). No new changelog line: the
  fixes are to SQL import, which is not released yet.

## Left

- CI on #361 green, then the adviser merges.
- For the adviser after merge: tick IM-05.5.

## Decisions

- Expected counts come from the source database's catalog, not from the
  importer, so a count mismatch is an importer bug.
- Dumps are kept exactly as the tools wrote them (no trimming), with
  `--routines` so the MySQL dumps also carry `DELIMITER` blocks.
- Sakila's 15 `ON UPDATE CURRENT_TIMESTAMP` warnings and Pagila's
  generated column `length_hours` warning are expected (the model keeps
  neither); the test allows exactly those.
- Partitions stay tables of their own (Pagila: 55); folding them into the
  partitioned table is not done here.
- A view's name is kept without adding its schema, so view-only schemas
  come only from their `CREATE SCHEMA` lines.
- Skipped on purpose: MySQL views written as `CREATE ALGORITHM=...
  DEFINER=... VIEW` still go through the generic skip (MySQL has no
  indexes on views, so their names are not needed).

## Update log

- 2026-11-30: schemas chosen, MySQL fixtures and tests added.
- 2026-11-30: PostgreSQL fixtures, three importer fixes with tests, docs.
- 2026-11-30: committed as `fix:[#125]` (importer) and `test:[#125]` (fixtures); check and test pass locally.
- 2026-11-30: pushed; pull request #361 opened, CI running.
