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
- [ ] Part 4 SQL writer on SQL Server
- [ ] Part 5 SQL Server in the app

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

## Handoff

- Done: parts 1 to 3. Scripts of SQL Server and Azure SQL are detected and imported in both cores, and any dialect may be chosen for an SQL import now. Tests named DB-15.4 to DB-15.6 are in both cores. Passed locally: all of vitest, `bun test ./scripts`, `bun run check`, `cargo test` of the core, clippy in the three builds CI has.
- AdventureWorks (71 tables, 486 columns, 90 foreign keys, 530 comments) and Chinook import without a skipped table; the counts were taken from the scripts with regular expressions, and both cores give the same payload. No column of them has an unknown type.
- Files: new are `sqlserver-columns.ts`, `sqlserver-statements.ts` and their Rust twins in `import/sql/`; `fixtures/sqlserver-scripts/` (its README has the sources). The shared SQL fixtures are 19 now. The files `generate-scripts.sql` and `azure-sql.sql` were written by us from the forms the plan names, not by a server (verify against a real one).
- Read past without a word, since a diagram has no place for it: clustered or not, `INCLUDE` (as in the other dialects), `NOT FOR REPLICATION`, `SPARSE`, data masks, storage options, system versioning's history table. With a warning: a filtered index's condition, computed columns, `PERIOD FOR SYSTEM_TIME`, the schema collection of an `xml` column, `ALTER COLUMN`. Listed as skipped: temporary tables, `EXEC` of anything but `sp_addextendedproperty`, a comment whose value is a variable, XML and columnstore indexes.
- For part 4: the export fixture tests leave SQL Server's 4 import fixtures out until it can write SQL. Remove the filter on `sqlserver` in `export-fixtures.test.ts` and `crates/dbtablesketch-core/tests/export_fixtures.rs` (the counts there become 19 and 38), and change `fixtures/export/README.md`. A name may hold `]`, which is written `]]`. Imported default constraints lose their names, as the model has none for them. An imported script keeps a filtered unique index as a plain one, so export and import again do not give the same.
- For part 4, to run on the server (verify): that a `SET NULL` key above a `CASCADE` key counts as one path (D11 follows the documentation), and that a circle over `ON UPDATE` only is refused. `sqlserverReservedWords` (`sqlserver_reserved_words.rs`) is there for the writer. A check may name a column in double quotes. Boolean defaults stay `true` and `false` in the document, which `bit` does not take. `localtime` is not rewritten, since it is a date and time in MySQL and a time in PostgreSQL. The online shop fixtures (`online-shop-fixtures.test.ts`) have no SQL Server file yet.
- For part 5, on screen: `columnTypeParamsProblem` (`canvas-ui/diagram-settings.ts`) refuses `max` as a length and `0` as a precision, which `datetime2(0)`, `time(0)` and `datetimeoffset(0)` need; `settingsColumnTypesOf` (`diagrams/diagram-settings-values.ts`) passes only the parameter names, not `words`; the settings dialog hides the params field for a type without default params (`float`, `time`, `datetime2`, `datetimeoffset`). `inferDefault` (`tables-panel/default-values.ts`) reads `1` on a `bit` column as text, since its family is boolean. `max` is still not brought to lower case by `parseTypeText` (`tables-panel/column-type-text.ts`) or the DBML reader (`dbml/type_text.rs`). No CHANGELOG line yet: part 5 writes it, and it should name the import too.
- The landing page's facts (`website/lib/landing/product-facts.ts`) count SQL Server among the databases and the SQL imports, since its test compares them with the importer, and `landing-page.spec.ts` no longer refuses the name; part 5 adds it to `designDatabases` and part 4 to `sqlExportDatabases`.
- Still true from parts 1 and 2: `bit` has the family boolean, `rowversion` binary (`timestamp` is its alias, a counter), `xml` other; `nvarchar(max)` is `nvarchar` with the param `"max"`. Conversions are lists in `dialect-conversions.ts` and `conversions.rs`, with the shared `fixtures/dialect-conversion/sqlserver.json`. They read `cast(getdate() as date)` but not the `CONVERT([date],getdate())` that Generate Scripts writes, which stays as it is.
- Sizes (gzip): `core.wasm` 385,272 (budget 400,000; detection added 167), `import.wasm` 753,109 (budget 820,000; 11,613 more), both 1,138,381 (budget 1,220,000). **Only 14,728 are left in `core.wasm`**, and part 4's writer goes there: the adviser plans for that in part 4's Code section. The first load was not measured locally; CI checks its budget.
- Building the modules locally needs the pinned `wasm-bindgen` on `PATH` (`~/prefetch/dbtablesketch/wasm-bindgen/`), then `bun run build:wasm` in `apps/web`; without them 23 test files fail.
- Left: parts 4 and 5. The adviser writes the Code section of each just before it starts.
- Decisions: D1 to D20 (D17 to D20 are this part's).
- Open questions: may CI run Microsoft's SQL Server container (D5)? Asked by the adviser.
