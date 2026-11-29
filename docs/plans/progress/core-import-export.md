# Core import and export (IM-02 to IM-07, EX-02, EX-06, CR-02, #251)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/core-import-export` |
| **Branch** | `feat/core-import-export` |
| **Owned folders** | `apps/web/src/lib/core/`, `packages/core-protocol/`, the open path in `apps/web/src/lib/state/` and `apps/web/src/lib/features/diagrams/` |
| **Pull request** | #359 into `develop` |
| **Status** | in review: steps 1 to 5 done; CI running on #359 |

## Done

- Import requests wired into the request registry: `import.parse` (now
  also returns the `dialect` it read), `import.apply` (refused while
  read-only), `import.discard`. Request handlers may return a promise;
  long ones run as a job (`core-job.ts`): `progress` events with a
  `job_id` (the first before any parsing), `cancel` fails the request with
  `cancelled`, and so does `new`, `open` or `close` while it runs.
- `open` reads SQL into a new diagram (detected or `format: "sql"`), named
  by the new optional `name` field; the import log comes back as warnings.
  The app passes the file's name and never keeps an SQL file's handle, so
  Save to file cannot write JSON over it.
- SQL DDL importer (`import/sql/`) for MySQL, MariaDB and PostgreSQL:
  statement splitter (comments, versioned comments, `DELIMITER`, dollar
  quotes, psql meta commands, `COPY` data), statement kinds registry
  (`CREATE TABLE`, `CREATE INDEX`, `ALTER TABLE`, `CREATE TYPE AS ENUM`,
  `CREATE SCHEMA`, `COMMENT ON`, `DROP TABLE`, session setup passed over,
  everything else skipped and listed), dialect detection, the import
  layout grid, foreign keys and comments resolved after every statement.
- Exporter registry (`export/`): `sql` per dialect (dialect registry with
  MySQL/MariaDB and PostgreSQL entries; `include_records` option), `json`
  (refused for a read-only newer file), `dbml`. Scope cut like a copy.
- Conformance checks (`import-export-checks.ts`, 10 checks) including the
  read-only refusal, cancel and too_large; Vitest tests named after IM-02.1,
  IM-03.1 to IM-03.3, IM-04.1, IM-05.1 to IM-05.4, IM-05.6, IM-06.1,
  IM-06.2, IM-07.1, EX-01.2, EX-02.1, EX-02.3, EX-06.1 and PG-09.1.
- Docs: `09-core-interface.md` (Import and Export details, `open` name),
  `docs/wiki/editor/saving.md` (Open an SQL file), CHANGELOG line.

## Left (for the adviser)

1. IM-05.5: real `mysqldump --no-data` and `pg_dump --schema-only`
   fixtures of three open source schemas each, licenses recorded.
2. EX-02.2: run the exported SQL on MySQL 8.4 and PostgreSQL 15 and 18 in
   CI service containers.
3. Ticks: the criteria above have named tests; PG-09.1 may be tickable
   now that `.sql` opens (the picker already accepted it).
4. Out of scope here as agreed: CR-05.1 coverage test and ticks, CR-02.4,
   CR-02.2, `layout.auto`, the import dialog UI (IM-01) and showing the
   open warnings in the app; laravel, laravel_blueprint, adonis and
   markdown_ai exports are Phase 2.

## Decisions

- Session setup statements (`SET`, `LOCK`, `GRANT`, ownership, sequences)
  are passed over without a log entry; everything else not read is listed
  as skipped.
- A one-column unique key (also `USING btree`) becomes the column's unique
  flag, following the canonical key rule (06-data-model.md).
- MySQL quoted numeric defaults (`DEFAULT '0'`) on number columns import
  as numbers; `nextval(...)` defaults and identity columns become
  `auto_increment`.
- JSON export of a read-only (newer `format_version`) diagram fails with
  `unsupported` instead of dropping its unknown fields.

## Update log

- 2026-11-30: import wired with progress and cancel, `open` of SQL, the
  SQL DDL importer, the exporter registry (sql, json, dbml), conformance
  checks and tests, docs; PROGRESS.md taken back to develop's version and
  these notes moved here.
- 2026-11-30: opened #359 (`feat:[#251] import and export in the TypeScript core`).
