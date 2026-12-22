# sqlite-dialect SQLite as a diagram dialect (#236)

DB-10: a diagram can be a SQLite diagram (new diagram, `?driver=sqlite`, the status bar's menu, a detected `.schema` output), with SQLite's types and affinity rules, its own SQL writer proven in `sqlite3` in CI, and conversion to and from MySQL, MariaDB and PostgreSQL. It covers DB-10.1 to DB-10.8 in `docs/plans/acceptance/01-canvas-editor.md`. CHECK constraint editing (CO-20), schemas (DB-09) and SQL Server (DB-15) are tasks of their own.

The file format already has the `sqlite` dialect, so nothing changes there. The pattern to copy is `docs/plans/archive/mariadb-dialect/`.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue sqlite-dialect part N from docs/plans/tasks/sqlite-dialect/README.md.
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
| Worktree | `worktrees/sqlite-dialect` | 2026-12-22 |
| Branch | `feat/sqlite-dialect` from `origin/develop` at `35b75b79`; each part pulls it first | 2026-12-22 |
| Commits | `<type>:[#236] summary` | 2026-12-22 |
| Pull request | #873 (draft; part 5 marks it ready) | 2026-12-22 |
| CI | every part | 2026-12-22 |
| Issues | #236 (DB-10); part sub-issues #868 to #872 (label `part`) | 2026-12-22 |
| Criteria | DB-10.1 to DB-10.8 (tests name them; the adviser ticks them at the fold) | 2026-12-22 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/sqlite-dialect`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, SE-10.1, PG-11.2, an apt 403 while installing Playwright. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it. A failure on every run of this branch is this branch's, never a flake: fix it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Both cores change together: the Rust core (`crates/dbtablesketch-core`) is what the app runs, the TypeScript core (`apps/web/src/lib/core/ts-core`) is the tests' reference and writes the shared fixtures in `packages/core-protocol/fixtures/`. Rewrite a fixture only with its `WRITE_..._FIXTURES=1` command, then make the Rust test pass against it.
- MySQL, MariaDB and PostgreSQL behavior stays exactly as it is: no existing fixture of theirs changes.
- A new dialect is a new entry or type in a registry, never a growing `match` (AGENTS.md, Architecture).
- Rust tests carry `// AC: <id>` directly above the test function, not inside its body (`scripts/acceptance.ts` reads it only there).
- Rust changed: `cargo fmt`, `cargo clippy --all-targets`, `cargo test`, then `cargo clean` as a command of its own. App: the changed files' Vitest and `bun run check`. Never run Playwright locally.
- The design preview is not changed by this plan (D3).
- Check what SQLite does with `sqlite3 :memory:` on this machine (3.51.0) before relying on it.
- Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/sqlite-dialect/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-types-and-affinity.md` | opus | #868 | SQLite's type catalog and affinity rules in both cores, and the validation rules that use them (DB-10.2, DB-10.3 in the core) |
| 2 | `part-02-conversions.md` | opus | #869 | `dialect.change` to and from SQLite in both cores (DB-10.8) |
| 3 | `part-03-detection-and-import.md` | opus | #870 | `.schema` output detected as SQLite and imported (DB-10.6, DB-10.7, DB-10.4's import) |
| 4 | `part-04-sql-writer-on-sqlite.md` | opus | #871 | SQLite's SQL writer in both cores and its run in `sqlite3` in the CI `sql` job (DB-10.5, DB-10.4's export) |
| 5 | `part-05-sqlite-in-the-app.md` | opus | #872 | Room in the first load, SQLite in every dialect choice, affinity in the picker and tooltip, auto increment only where SQLite takes it (DB-10.1 to DB-10.4 on screen), CHANGELOG, the pull request ready |

## Status

- [x] Plan drafted 2026-12-22.
- [x] Part 1 SQLite's types and affinity (2026-12-22)
- [x] Part 2 Conversions to and from SQLite (2026-12-23)
- [x] Part 3 Detection and import (2026-12-23)
- [x] Part 4 The SQL writer, run on SQLite (2026-12-23)
- [ ] Part 5 SQLite in the app

## Decisions

- D1 (2026-12-22, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/sqlite-dialect`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-22, adviser): all five parts on Opus. Reason: two cores must agree byte for byte, and SQLite's rules differ in every part.
- D3 (2026-12-22, adviser, the owner may change): the real editor's dialect menu gains SQLite; the design preview keeps its two dialects, as for MariaDB. Reason: the preview is not changed without the owner's approval.
- D4 (2026-12-22, adviser): in a SQLite diagram a foreign key and its target match when their affinities match. Reason: `int` and `integer` are the same to SQLite, and an auto increment key must be written `integer`, so comparing names would flag most diagrams.
- D5 (2026-12-22, adviser): a type is converted to SQLite when the affinity its name gives does not suit its family, also by accident: `point` and `interval` contain `INT`, and `json` and `uuid` give numeric. Reason: DB-10.8 keeps only names SQLite reads by affinity. Date and time names stay, numeric affinity being what SQLite documents for `DATE` and `DATETIME`.
- D6 (2026-12-22, adviser): a column that counts by itself becomes `integer` when it is the table's whole primary key, unlisted unless it loses `unsigned`; auto increment on any other column is switched off and the column listed. Reason: SQLite refuses `AUTOINCREMENT` on anything but `INTEGER PRIMARY KEY` (3.51.0: also on `INT` and `BIGINT`).
- D7 (2026-12-22, adviser): from SQLite, `integer` becomes `bigint`. Reason: SQLite's integers hold 8 bytes.
- D8 (2026-12-22, adviser, the owner may change): `uuid()` and `gen_random_uuid()` defaults become `lower(hex(randomblob(16)))`, and back. Reason: SQLite has no UUID function and an unknown one fails at the first insert; the value is 32 hex digits without hyphens.
- D9 (2026-12-22, adviser): a script with sample rows or DROP statements starts with `PRAGMA foreign_keys = OFF;` and ends with `PRAGMA foreign_keys = ON;`, both outside the transaction. Reason: with foreign keys on, SQLite checks each row at once, so rows that point to a later table fail, and the pragma does nothing inside a transaction. MySQL's drop lines set the pattern.
- D10 (2026-12-22, adviser): an index name used twice in the diagram is numbered (`_2`) in SQLite SQL. Reason: SQLite index names are unique in the whole database and may not equal a table's name; one refused line stops the script.
- D11 (2026-12-22, adviser): the `passed` gate reads from the run's jobs whether a Mac took `rust (macos-latest)`, whatever word `needs` gives. Reason: GitHub calls such a job `abandoned` there, not `cancelled`, so the owner's rule of 2026-12-22 did not work on part 1's commit. Done on this branch, since it unblocks it.
- D12 (2026-12-23, part 2): from SQLite to MySQL and MariaDB display widths are kept. Reason: `tinyint(1)` stays in a SQLite diagram, and without its width it would come back as a plain `tinyint`, no longer MySQL's boolean.
- D13 (2026-12-23, adviser): from SQLite, every plain integer name (`int`, `smallint`, `mediumint`, `tinyint` and the like) becomes `bigint`, as `integer` does; `tinyint(1)` stays a boolean. Done first in part 3. Reason: all of them hold 8 bytes in SQLite, and a key that counts becomes `integer` there and comes back `bigint`, so a foreign key left `int` or `smallint` would no longer match and MySQL refuses it.
- D14 (2026-12-23, adviser): SQLite's statements are read by our own reader without asking sqlparser to parse them first. Reason: sqlparser 0.64.0 refuses valid SQLite (types of several words, `ON CONFLICT` on a table's key), which would drop whole tables; the TypeScript core has no such check either, so both cores read alike.
- D15 (2026-12-23, adviser): a column without a type is imported as `blob`, with a warning. Reason: SQLite gives it blob affinity, and the file format needs a type name.
- D16 (2026-12-23, adviser): `PRAGMA` is a fifth sign of SQLite beside DB-10.7's four. Reason: every `.dump` starts with `PRAGMA foreign_keys=OFF;`, and no other dialect we read has the word.
- D17 (2026-12-23, adviser): a counting key of any integer type is exported as `INTEGER PRIMARY KEY AUTOINCREMENT`. Reason: SQLite refuses `AUTOINCREMENT` on any other type name, and the alternative would drop the counter the diagram shows.
- D18 (2026-12-23, part 4): in SQLite SQL an array of an enum, and an enum without values, get no values check. Reason: an array's text holds several values, and `IN ()` refuses every row; the conversion (DB-10.8) leaves arrays unchecked too.
- D19 (2026-12-23, adviser): when a SQLite column stops being the whole integer key, its auto increment is cleared in the same step. Reason: the setting is no longer offered then, so it could not be switched off by hand.
- D20 (2026-12-23, adviser, the owner may change): the id template on SQLite is an `integer` key that counts up, its times are `datetime` with `CURRENT_TIMESTAMP`. Reason: SQLite has no UUID function, no `now()` and no time zones.
- D21 (2026-12-23, adviser): room in the first load comes from moving messages only the editor uses to a file of their own. Reason: the budget is not raised, and nothing a person sees changes.

## Handoff

- Done: parts 1 to 4. SQLite's SQL is detected (DB-10.7), imported (DB-10.6, DB-10.4) and exported (DB-10.5, DB-10.4) alike in both cores, and `dialect.change` converts to and from SQLite (DB-10.8), with every plain integer name of SQLite becoming `bigint` (D13). SQL Server is now the only dialect without import, export or conversion.
- SQL export (part 4): `sqliteDialect` (`export/sql/sqlite-dialect.ts`) and `SqliteDialect` (`sqlite_dialect.rs`); the shared writer asks the new `SqlDialect` fields (`foreignKeysInTable`, `keyInColumn`, `uniqueKeysInTable`, `valuesBecomeChecks`, `commentLines`, `indexNamesAreGlobal`, `foreignKeySwitch`), which are default trait methods in Rust. `wrap_in_transaction` works for SQLite as for PostgreSQL, so part 5 offers it. `include_comments: false` leaves out index comments too.
- The hard cases, `sqliteHardCases()` (`export/sqlite-hard-cases.ts`), run in `sqlite3` in CI's new job `sql (SQLite 3)`. The adviser still adds that job to the required checks (`sync-required-checks.ts`).
- The reserved words moved to `sqlite-reserved-words.ts` (Rust `sqlite_reserved_words.rs`). Type names need eight more than the values check: `sqlite3` 3.51.0 refuses `cross`, `full`, `indexed`, `inner`, `left`, `natural`, `outer` and `right` there.
- Known limits of the SQLite export: a table without columns is written as `CREATE TABLE a ()`, which SQLite refuses (as MySQL does); two tables of one name in different schemas collide, as in MySQL (DB-09); the name of a one-column `INTEGER PRIMARY KEY` is not written; an index or table name starting with `sqlite_` is refused by SQLite.
- Names to use from part 3: the flavor `"sqlite"` / `SqlFlavor::Sqlite`; `isDefaultSchema(flavor, name)` and `readsDoubleQuotedStrings(flavor)` (`sql-statements.ts`; Rust methods on `SqlFlavor` in `sql_parse.rs`, beside `needs_parsed_statements`); `acceptConflictClause` (Rust `accept_conflict_clause`) for `ON CONFLICT`.
- How an import holds things: type names are lower case with every word kept (`double precision`, `unsigned big int`), a column without a type is `blob`, defaults and index expressions lose their outer parentheses, a partial index covers every row, and a one-column unique index is the column's flag, so its name is lost, as in the other dialects.
- For part 5: `product-facts.ts` lists SQLite in `sqlImportDatabases` and `supportedDatabases` only; `designDatabases`, `sqlExportDatabases` and the comment above `supportedDatabases` still wait. The landing page's end-to-end tests (`website/tests/e2e/landing-page.spec.ts`) no longer refuse the word SQLite; until part 5 the page's Works with text says it "imports and exports" SQLite, which holds once part 5 is in. SQL with no signs reads as SQLite in a SQLite diagram.
- Names to use from part 2: `valuesCheckExpression(columnName, values)` (`dialect-conversion/values-check.ts`; Rust `values_check_expression`, private to `dialect_conversion`) writes `status IN ('draft', 'it''s')`. Its word list, checked in `sqlite3` 3.51.0, holds the words that must be quoted as a column name in an expression; `current_date`, `current_time` and `current_timestamp` are in it since bare they mean the function. The writer quotes every name, so it needs the list only for types. The facts on `DialectConversion` are `dropsUnsigned`, `countsOnlyIntegerPrimaryKey` and `valuesBecomeChecks`.
- What a converted diagram holds: an enum is `text` with one more unnamed check in `column.checks`; a counting column is always the whole primary key and named `integer`; a UUID default is the expression `lower(hex(randomblob(16)))`, which the writer puts in parentheses.
- Names to use from part 1: `sqliteAffinity(typeName)` (`type-catalog/sqlite-affinity.ts`) and `takesAnyTypeName(dialect)` (`type-catalog/index.ts`); in Rust `sqlite_affinity(type_name)` with `SqliteAffinity::name()`, `takes_any_type_name(dialect)` and `is_known_type_name(dialect, type_name)`, all from `type_catalog`. `isKnownType` is true for every SQLite name.
- The catalog: only `integer` supports `auto_increment`; `varchar` has an optional length (255), `numeric` and `decimal` have 10 and 2; the aliases are `bool` and `double precision`. Every description ends with `, <affinity> affinity`. `packages/core-protocol/fixtures/catalog/sqlite-affinity.json` maps type names to affinities, for part 5's app test.
- Checked in `sqlite3` 3.51.0: all 11 functions work as `DEFAULT (...)`; `randomblob`, `hex` and `lower` need an argument. The app only uses the list to tell an expression from text (`default-values.ts`) and never writes a name from it, so they stay. The shell has a `uuid()` of its own, so a script that runs there does not prove the function exists in SQLite (D8). `CURRENT_TIMESTAMP()` with parentheses is a syntax error.
- Local setup: the app's type check and the WebAssembly tests need `apps/web/src/lib/core/wasm-modules/`, built after part 4's Rust; rebuild it when Rust changes: `cd apps/web && WASM_BINDGEN=~/prefetch/dbtablesketch/dbml-rs-spike/wasm-bindgen/wasm-bindgen-0.2.130-aarch64-apple-darwin/wasm-bindgen bun run build:wasm`.
- Not read: table constraints written without a comma between them, which SQLite allows; everything after the first is passed over.
- Sizes after part 4, built locally: `core.wasm` 333,878 of 360,000 bytes, `import.wasm` 676,685 of 750,000, together 1,010,563 of 1,100,000; the app's first load was 209,689 of 210,000 on develop. Never raise a budget; report it instead.
- Part 5, steps 1 to 10 of its Code section are written: SQLite in every dialect choice, the affinity in the picker and the type field's tooltip, auto increment only where SQLite takes it, the templates, the website's facts, the tests and the CHANGELOG line. Waiting for CI.
- First load: 209,684 bytes before part 5, 206,800 after its messages moved to `i18n/editor-messages.ts` (D21; none of the five groups is left in it) and 206,828 with SQLite in the app (budget 210,000). Do not run `bun test scripts` beside `vite build`: that build came out 360,008 bytes, and alone it was right again.
- App names: `features/tables-panel/sqlite-rules.ts` (`sqliteAffinity`, `canCountInSqlite`, `stopCountingOperations` for D19), `templateRulesOf(dialect)` in `column-templates.ts`, `editorMessages.sqliteTypes`. Only `ColumnActions` needs D19: the core refuses a composite key while a column is the key, so `id` always loses its key flag first.
- Left as it was: the Issues panel's "Add an id primary key" adds a `uuid` on every dialect, SQLite too (D6 of its own plan), while the id template adds an `integer` there (D20).
- Left: CI on part 5, the pull request's description and `gh pr ready`.
- Decisions: D1 to D21 (D12 is part 2's, D18 part 4's; D19 to D21 are for part 5).
- Files: `export/sql/` in both cores, with `sqlite-sql.test.ts`, `sql-on-databases.test.ts` and `sqlite_tests.rs`, and `packages/core-protocol/fixtures/export/sql-import/sqlite-schema-library.sql.json`; `import/sql/` in both cores, with `sqlite-schema.test.ts`, the fixture `fixtures/sqlite-schema/` and its payload `packages/core-protocol/fixtures/sql-import/sqlite-schema-library.sql.json`; `dialect-conversion/` (tests in `change-dialect-sqlite.test.ts`, shared helpers in `dialect-change-session.ts`) and `dialect_conversion/` (tests in `sqlite_tests.rs`); from part 1 `type-catalog/` and `validation/warning-rules.ts` in the TypeScript core, `type_catalog/` and `validation/warning_rules.rs` in the Rust core, `packages/core-protocol/fixtures/catalog/`.
- Open questions: none.
