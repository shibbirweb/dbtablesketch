# sqlserver-dialect SQL Server as a diagram dialect (#856)

A diagram can be for SQL Server, as it can for MySQL, MariaDB, PostgreSQL and SQLite: its own types, conversions to and from the others, scripts read in, SQL written out and run on a real server, and SQL Server in every place that offers a database. It covers DB-15.1 to DB-15.9 in `docs/plans/acceptance/01-canvas-editor.md`.

Identity's seed and increment (CO-07) and the schema field (DB-09) are tasks of their own; an import keeps both in the document already.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue sqlserver-dialect part N from docs/plans/tasks/sqlserver-dialect/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/sqlserver-dialect` | 2026-12-23 |
| Branch | `feat/sqlserver-dialect` from `origin/develop` at `0958c380`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#856] summary` | 2026-12-23 |
| Pull request | #913 (draft; part 5 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #856 (DB-15); part sub-issues #914 to #918 under it (label `part`) | 2026-12-23 |
| Criteria | DB-15.1 to DB-15.9 (tests name them; the adviser ticks them at the fold) | 2026-12-23 |
| Documentation | Microsoft's Data types (Transact-SQL), last updated 2026-09-21, read 2026-12-23 | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/sqlserver-dialect`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, an apt 403 while installing Playwright, a server test whose port is already in use. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/import-into-diagram` (`import/` outside `import/sql/`, the paste, `import-dialog.svelte`, `editor-messages.ts`). Stay out of those files. The laptop has 8 GB of memory: one `cargo` command at a time.
- Both cores change together: the Rust core is what the app runs, the TypeScript core (`apps/web/src/lib/core/ts-core`) is the tests' reference and writes the shared fixtures. Rewrite a fixture only with its `WRITE_..._FIXTURES=1` command.
- What is said about SQL Server comes from Microsoft's documentation or from a run on the server, never from memory; mark the rest (verify) in Handoff.
- SQL Server is a new entry in each registry, never a new branch on the dialect's name.
- Rust tests carry `// AC: <id>` directly above the test function, not inside its body.
- Budgets (gzip): `core.wasm` 400,000, `import.wasm` 820,000, both 1,220,000, first load 210,000 with about 3,000 left. Never raise one; write the sizes in Handoff after every part.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/sqlserver-dialect/`.

## Shared result files

None: the output is the code, its fixtures and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-types.md` | opus | #914 | SQL Server's type catalog and functions in both cores (DB-15.2, DB-15.3 in the core) |
| 2 | `part-02-conversions-and-cascades.md` | opus | #915 | `dialect.change` to and from SQL Server, and the rule for two cascading paths (DB-15.9, DB-15.8) |
| 3 | `part-03-detection-and-import.md` | opus | #916 | Scripts of SQL Server and Azure SQL detected and imported (DB-15.4 to DB-15.6) |
| 4 | `part-04-sql-writer-on-sql-server.md` | opus | #917 | SQL Server's SQL writer, checked by importing it back (DB-15.7 but for the run on a server, D21); the SQL export without what MySQL and MariaDB refuse |
| 5 | `part-05-sql-server-in-the-app.md` | opus | #918 | SQL Server in every dialect choice, its column templates (DB-15.1, DB-15.3 on screen), CHANGELOG, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Types (2026-12-23)
- [x] Part 2 Conversions and cascades (2026-12-23)
- [x] Part 3 Detection and import (2026-12-23)
- [x] Part 4 SQL writer on SQL Server (2026-12-23; not run on a server, D21)
- [x] Part 5 SQL Server in the app (2026-12-23)

## Decisions

- D1 (2026-12-23, adviser): the plan follows `archive/sqlite-dialect/`. Reason: the same places change, and its split worked.
- D2 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/sqlserver-dialect`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D3 (2026-12-23, adviser): `cursor` and `table` are not in the catalog. Reason: they are types of variables, not of columns.
- D4 (2026-12-23, adviser): `json` and `vector` are in the catalog as search only types that name SQL Server 2025, and conversions to SQL Server use `nvarchar(max)` for JSON. Reason: the documentation lists them, but the server of DB-15.7 is 2022, which has neither.
- D5 (2026-12-23, adviser): the container of part 4 waits for the owner. Reason: starting it accepts Microsoft's license terms (`ACCEPT_EULA=Y`), which is the owner's to accept. Parts 1 to 3 do not need it.
- D6 (2026-12-23, adviser): part 4 also takes `enum()` without values and `SET NULL` on a column that is never null out of the MySQL and MariaDB export. Reason: both refuse them (`archive/laravel-migrations/`, D25 and D26), and it is the same writer.
- D7 (2026-12-23, adviser): text goes to SQL Server as `nvarchar`, not `varchar`. Reason: the other databases hold every language in `varchar`; SQL Server's holds one code page and counts bytes. The owner may change it.
- D8 (2026-12-23, adviser): the current time becomes `sysdatetime()`, and `sysdatetimeoffset()` on a column with a time zone. Reason: DB-15.9 names the first, and only the second keeps the zone.
- D9 (2026-12-23, adviser): the rule for two cascading paths is an error, for SQL Server only. Reason: the server refuses the table (DB-15.8); the others take it.
- D10 (2026-12-23, part 2): the cascade rule adds the foreign keys one by one in document order and refuses the one that closes a second path or a circle, instead of one pass per start table. Reason: a pass per start table lists one circle once per table of it, and the server also refuses the key that comes last; a chain of 2,000 tables stays quick because a key between two unconnected groups needs no walk.
- D11 (2026-12-23, part 2): `set_null` and `set_default` count as `cascade` does, and only no action ends a path. Reason: Microsoft's Cascading Referential Integrity Constraints (SQL Server 2008 R2) says a branch ends where NO ACTION is specified or the default, and error 1785's page speaks of all cascading actions.
- D12 (2026-12-23, part 2): a bare `decimal` of MySQL and MariaDB becomes `decimal(10,0)`, exact, and only PostgreSQL's and SQLite's become `decimal(38,10)`. Reason: MySQL's holds 10 digits and no decimals. SQL Server's own bare `decimal` becomes `decimal(18,0)`, and its bare `nvarchar` or `varchar` a `varchar(1)`, for the same reason.
- D13 (2026-12-23, part 2): the check of an enum's values quotes the words SQL Server reserves (`plan`, `user`, `file`). Reason: its list has many that SQLite's lacks, and `plan IN (...)` is refused.
- D14 (2026-12-23, adviser): an imported `IDENTITY` sets `auto_increment` and keeps seed and increment in `identity`. Reason: the editor knows the first today, and CO-07 will show the second.
- D15 (2026-12-23, adviser): a column of a type the script makes itself gets the type behind it. Reason: the model has no named types but enums, and an unknown name would be an issue on every such column.
- D16 (2026-12-23, adviser): AdventureWorks' script goes in as a fixture, unchanged, with Microsoft's license. Reason: it is a real script with every form DB-15.4 names but the output of Generate Scripts.
- D17 (2026-12-23, part 3): a computed column is imported as a plain one of the type its `CONVERT` or `CAST` names, else as `sql_variant`, with a warning. Reason: a script writes no type for it, and `sql_variant` is the one type of the server that says "not known" without being an unknown type; the owner may prefer another.
- D18 (2026-12-23, part 3): UTF-16 is read, not refused, in `textOf` (`import/parse-import.ts`) and `text_of` (`import/parse_import.rs`), outside `import/sql/`. Reason: the rule to stay out was for the import into a diagram task, which is merged and its worktree gone; the Rails import does not touch these files.
- D19 (2026-12-23, part 3): SQL Server is detected when it has more signs than MySQL and PostgreSQL, or as many and none of the signs a script of SQL Server never holds (backticks, `ENGINE=`, `AUTO_INCREMENT`, dump headers, `nextval(`). SQLite's one sign still wins first, unless the text has `IDENTITY(`, `NONCLUSTERED`, `SET ANSI_NULLS` or `sp_addextendedproperty`. Reason: `NVARCHAR`, `DATETIME` and `[names]` are shared.
- D20 (2026-12-23, part 3): `sysname` is imported as `nvarchar(128)` that is never null, without a line in the log. Reason: Microsoft's nchar and nvarchar page says it is exactly that.
- D21 (2026-12-23, adviser): the writer is built without a server, and its run in CI is a task of its own once the owner has accepted Microsoft's license terms (D5). Reason: the owner asked to keep going and has not answered that question; DB-15.7 stays open until the run.
- D22 (2026-12-23, adviser): the writer goes into `core.wasm` beside the others, up to 396,000 bytes. Reason: it is one more dialect of a writer that is there; the budget is 400,000.
- D23 (2026-12-23, adviser): a unique key over a column that may be null is a filtered unique index. Reason: SQL Server takes only one null in a unique key, the other databases any number; the owner may change it.
- D24 (2026-12-23, adviser): a filtered unique index of SQL Server that only leaves out the nulls of its own columns is imported as a unique key. Reason: it says exactly what a unique key says in the other databases, and D23 writes it; without this an export would not import back the same.
- D25 (2026-12-23, part 4): a unique key over a column that may be null stays a `UNIQUE` constraint when a foreign key names exactly its columns. Reason: Microsoft's CREATE TABLE page lets a foreign key name a primary key, a unique constraint or a unique index, and a filtered index does not hold every row.
- D26 (2026-12-23, part 4): indexes on an expression, full-text indexes and spatial indexes on anything but `geography` are left out with a `--` line. Reason: the server has no index on an expression, a full-text index needs a catalog and a key's name, and a spatial index on `geometry` needs a bounding box, none of which a diagram has. So AdventureWorks' three full-text indexes do not come back from its export.
- D27 (2026-12-23, part 4): with DROP statements on, `CREATE SCHEMA` stands between `SET NOEXEC ON` and `OFF` when the schema is there; without them it is plain. Reason: schemas are never dropped, so a second run would fail on it, and it has to be alone in its batch.
- D28 (2026-12-23, part 4): no `NOCHECK CONSTRAINT` around the sample rows. Reason: the shared writer adds the foreign keys after the rows, so none is there yet, and adding them checks every row.
- D29 (2026-12-23, part 4): every script starts with `SET ANSI_NULLS ON` and `SET QUOTED_IDENTIFIER ON`, and a column that takes null says `NULL`. Reason: a filtered index needs both options and `sqlcmd` starts with the second off (Microsoft's sqlcmd and CREATE INDEX pages); without the word, what a column takes depends on the session.
- D30 (2026-12-23, part 4): `SET NULL` on a column that is never null is left out for SQL Server too, and only the first counting column of a table is an identity, each with a `--` line. Reason: error 1761 and the IDENTITY page.
- D31 (2026-12-23, part 4): MySQL, MariaDB and SQL Server get no table without columns either, with a `--` line in its place. Reason: the online shop has one, and both databases refused it in the `sql` job (error 1064). SQLite refuses it too, but its text stays as it was, as this part's plan says.
- D32 (2026-12-23, adviser): Issues' Add an id primary key gives SQL Server the id template's `int` that counts. Reason: `uuid` is no type there, and DB-15.3 names this key; it is what the adviser recommends for MySQL too.
- D33 (2026-12-23, part 5): a precision of 0 is right for a date or time type and refused for the others. Reason: the catalog holds no lowest value; its family tells `datetime2(0)` from `float(0)`, which the server refuses.
- D34 (2026-12-23, part 5): the settings dialog has two more messages, for a length that may be `max` and for a precision from 0. Reason: the ones there say 1 or more, which is wrong for these types.

## Handoff

- Done: all five parts. SQL Server is offered last in New diagram, the launchpad, the status bar's menu, the import dialog and the SQL export, and `?driver=sqlsrv` starts one. It has its column templates, Add an id primary key gives an `int` that counts (D32), and the attributes row says Identity. The local checks pass: `cargo test`, vitest, `bun run check` and the website's landing tests. The end-to-end tests ran only in CI. No SQL Server ran anything: DB-15.7 stays open until the run (D21).
- Files: new is `apps/web/tests/e2e/dialect-sqlserver.spec.ts`; changed are the lists, templates, settings and defaults part 5's Code section names, `dbml/type_text.rs`, `website/lib/landing/product-facts.ts` and `CHANGELOG.md`.
- The merge with the Rails import (#920) did not compile: `rails_tables.rs` read `flavor_of_dialect` as an `Option`, which part 3 made plain. Fixed in a commit of its own.
- `max` is brought to lower case where the type takes it, in the type field (`parseTypeText`), the settings dialog and the DBML reader (`dbml/type_text.rs`; the TypeScript core has no DBML reader, so there is no twin). The settings dialog shows the params field for every type that takes params, which on PostgreSQL adds it for types without a default, such as `varbit`; the preview's values are as before. 1 and 0 on SQL Server's `bit` are numbers.
- Other places that ask for the dialect, and what SQL Server gets: `line-label.ts` keeps PostgreSQL's form (`orders_user_id_fkey`) for a key without a name, because the export writes such a key without a name and the server makes one up; `usesMysqlRules` is false (no unsigned); named enums in the type picker are for PostgreSQL only; `stopCountingOperations` is for SQLite only, and a second counting column is left out of the export's identities with a `--` line (D30); the design preview keeps its two databases. The Rails import leaves SQL Server out of its list and reads with PostgreSQL's types (`archive/rails-import/`, D14).
- The website's test compares `sqlExportDatabases` with the dialects of the registry's SQL formats, so `sqlServer` and `sqlserver` need no list of their own.
- Never run on a server (verify in the task of D21), all in `export/sqlserver-hard-cases.json`: the whole script in one transaction over several batches; dropping the foreign keys with `STRING_AGG` over `sys.foreign_keys` and `sp_executesql` (also with an empty text); `SET NOEXEC` around `CREATE SCHEMA`; the filtered unique indexes; a foreign key to a nullable `UNIQUE` column; `CREATE SPATIAL INDEX` on `geography`; `sp_addextendedproperty` on a schema, a column, an index and a constraint; `IDENTITY_INSERT`; `numeric(12) IDENTITY`; `DEFAULT NULL`; a key with `DESC`. Still open from part 2: that a `SET NULL` key above a `CASCADE` key counts as one path (D11), and that a circle over `ON UPDATE` only is refused.
- For that run: `database-under-test.ts` has the `sqlcmd` command (`SQL_DATABASE_DIALECT=sqlserver`, the container's `MSSQL_SA_PASSWORD`; the path `/opt/mssql-tools18/bin` is to verify), `sql-on-databases.test.ts` the three fixtures, skipped without a container. `ci.yml` is unchanged and `ACCEPT_EULA` is nowhere.
- Known and not handled, since the server would refuse them: two constraints with one name in a schema (PostgreSQL, MySQL and SQLite allow some of these), a key or index on `nvarchar(max)`, a comment above 7,500 bytes, a spatial index on a table without a primary key, a default on `rowversion`. SQLite still gets a table without columns, which it refuses.
- What a script loses on its first import, and only then: enums become `nvarchar(255)` with a check, `true` and `false` of `bit` become 1 and 0, `RESTRICT` becomes `NO ACTION`, index comments and the names of one-column unique keys and indexes without a name. The round trip test compares from there on; indexes are compared by name, since a table's keys come before its other indexes.
- Building the modules locally needs the pinned `wasm-bindgen` on `PATH` (`~/prefetch/dbtablesketch/wasm-bindgen/`), then `bun run build:wasm` in `apps/web`; without them 23 test files fail. Run prettier from the repository's root: from `apps/web` it does not see `.prettierignore` and rewrites the import fixtures' README and license files.
- Sizes (gzip): `core.wasm` 391,947 (budget 400,000), `import.wasm` 794,284 (budget 820,000; the Rails import is in it now), both 1,186,231 (budget 1,220,000), the first load 207,029 (budget 210,000).
- Left: nothing in the plan. The adviser checks, merges #913, ticks DB-15.1 to DB-15.6, DB-15.8 and DB-15.9, and makes the task for the run on a server.
- Decisions: D1 to D34 (D33 and D34 are this part's).
- Open questions: may CI run Microsoft's SQL Server container (D5)? Asked by the adviser.
