# Part 1: dialects and constraints

## Goal

`docs/plans/acceptance/01-canvas-editor.md` has numbered, testable Phase 2 criteria for SQL Server as a diagram dialect, CO-07 (identity), DB-02 (MariaDB listed), DB-09 (schemas), DB-10 (SQLite), DB-11 (MariaDB as its own dialect) and CO-20 (CHECK constraints), with `Later:` lines for later-phase pieces and their status rows in `acceptance/README.md`.

## Read first

- `README.md` (rules, D1 to D5).
- `docs/plans/acceptance/01-canvas-editor.md`: lines 1 to 12 (the header) and the criteria of `## DB-01` to `## DB-14`, `## CO-06`, `## CO-08`, `## CO-11` (grep `^## DB-` and `^## CO-`): how Phase 1 wrote dialect and attribute criteria, so the new ones read alike and point to them instead of repeating them.
- `docs/plans/acceptance/README.md` lines 95 to 110 (the status line) and the `DB-` and `CO-` rows of the status table.
- `docs/plans/02-feature-inventory.md` lines 70 to 121 (columns, databases and types) and 561 to 580 (section 30, CO-20, DB-09 to DB-14).
- `docs/plans/03-feature-scope.md` lines 13 to 37 (modes) and 116 to 139 (Phase 2).
- `docs/plans/06-data-model.md`: grep `dialect`, `schema`, `check` (what the file format already has for a dialect, a table's schema and checks).
- `crates/dbtablesketch-core/src/model/diagram.rs` lines 1 to 30 (`Dialect` already has `Mysql`, `Mariadb`, `Postgresql`, `Sqlserver`; check whether `Sqlite` exists), and the folder lists of `crates/dbtablesketch-core/src/type_catalog/` and `export/sql/` (which dialects have a type catalog and a SQL writer today).

## Known facts

- (2026-12-19, adviser) DB-01 (Phase 1, ticked) covers MySQL and PostgreSQL. SQL Server as a diagram dialect is Phase 2 (`03-feature-scope.md`: "SQL Server (DB-01, CO-07)"). Rule: no criterion goes into DB-01. Recommended: a new feature `DB-15 SQL Server as a diagram dialect` in the inventory's section 30 (the next free DB number; DB-12 and DB-13 are later features), with its type catalog, `?driver=sqlsrv`, the SQL Server import and export, detection hints already in DB-08 (point to it), and Azure SQL as its hosted variant (DB-03 is ticked; Azure SQL dumps go here). Record it in Decisions. The roadmap reads features from the inventory and their phase from `03-feature-scope.md`, so add DB-15 to both (the Phase 2 Databases line) and run `bun scripts/roadmap/plan.ts --check`; the adviser's sync at the fold creates its issue.
- (2026-12-19, adviser) DB-02 says "uses MySQL driver, verify" and DB-11 makes MariaDB its own dialect. The core's `Dialect` already has `Mariadb`. Decide how they split (recommended: DB-02 is the listing: MariaDB in the dialect picker, `?driver=mariadb`, detection from a MariaDB dump header; DB-11 is the behavior: its own type catalog entries and defaults where MariaDB differs from MySQL, such as `UUID`, `INET4`, `INET6` and sequence defaults (verify against MariaDB's docs), and its own SQL export). Record it.
- (2026-12-19, adviser) DB-10 SQLite: types by affinity, `INTEGER PRIMARY KEY` as the rowid alias, `AUTOINCREMENT`, no `ALTER TABLE ADD CONSTRAINT` (foreign keys inside `CREATE TABLE`), import and export of SQLite DDL (`.schema` output). The core may need a `Sqlite` dialect and a file format change; if so, say which `format_version` and the upgrade rule in the criterion and `06-data-model.md`.
- (2026-12-19, adviser) DB-09 schemas: PostgreSQL and SQL Server; a table belongs to a schema (default `public` or `dbo`), shown as a prefix on the table header when not the default, filtered in the Tables list, kept by import and export, and two tables of the same name in different schemas are allowed. Check whether the file format has a table schema field already.
- (2026-12-19, adviser) CO-20 CHECK constraints: column level and table level, edited in the attributes panel or the table's options, written by every SQL export that supports them (MySQL 8.0.16 and later enforce them, verify), read by the SQL import, kept by DBML (code mode reads them in part 8: `checks` in DBML, verify). Check whether the model has checks already (`06-data-model.md`).
- (2026-12-19, adviser) CO-07 identity: SQL Server only, seed and increment (default 1,1), shown as `(1,1)` and edited by a click, written as `IDENTITY(seed, increment)`, read by the import; like CO-06 for MySQL (follow its criteria's form).
- (2026-12-19, adviser) Screens the design preview lacks (a schema prefix, a CHECK editor, the identity control): the criterion says the design preview gets it first for the owner's look, as the Rules say.

## Code

Files: `docs/plans/acceptance/01-canvas-editor.md`, `docs/plans/acceptance/README.md` (status rows and the counts line), `docs/plans/02-feature-inventory.md` (DB-15 in section 30 if taken, any reworded line), `docs/plans/06-data-model.md` where a decision changes the format, this plan's README.

1. Sections in the file's existing order (CO sections with the CO block in ID order, DB sections with the DB block), each `## <ID> <name>`, `Phase 2. Plan: [02-feature-inventory.md](../02-feature-inventory.md#<anchor>).`, then criteria.
2. `DB-15 SQL Server as a diagram dialect` (if taken): picker and `?driver=sqlsrv`; its type catalog (counts a test can check: every built-in type found when typed, as DB-04 to DB-08 did for MySQL and PostgreSQL); SQL Server DDL import of a real `sqlcmd` or SSMS script fixture and an Azure SQL one; SQL export that SQL Server accepts (a CI job runs it against a SQL Server container, or say how it is proven); DB-14's conversion to and from SQL Server.
3. `CO-07 Identity`, `DB-02 MariaDB listed as supported`, `DB-09 Schemas`, `DB-10 SQLite`, `DB-11 MariaDB as its own dialect`, `CO-20 CHECK constraints`, each with the facts above as criteria, about 3 to 8 each, proven by Rust core tests on fixtures, Vitest and Playwright on both canvases.
4. Where a dialect's export must run on a real database, say so: the SQL export is executed in CI against that database (the Phase 1 dialect tasks did this for MySQL and PostgreSQL; look for the job in `.github/workflows/ci.yml`, grep `services:`).
5. Status rows (`Not started`) and the counts line; Decisions for each choice; checks from the Rules.

## Steps

1. `git pull` on `docs/phase-2-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#842] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When `01-canvas-editor.md` has the seven features with unticked, numbered criteria and their Later lines, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs and, if DB-15 was added, the roadmap files.
- Tick this part in README Status and rewrite README Handoff (criteria added, by ID, and the count).
