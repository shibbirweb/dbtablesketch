# laravel-migrations Laravel migrations in the export dialog (#137)

EX-03: File > Export writes the schema as Laravel 13 migrations, one file per table in a zip, by the core and in the browser, proven by running them in CI. It covers EX-03.1 to EX-03.6 in `docs/plans/acceptance/03-import-export.md`. Laravel Blueprint (EX-04) and AdonisJS (EX-05) are tasks of their own; the zip, the order of the tables and the CI job are built so that they can use them.

The dialog lists the format already (`laravelMigrations`), so no screen changes.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue laravel-migrations part N from docs/plans/tasks/laravel-migrations/README.md.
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
| Worktree | `worktrees/laravel-migrations` | 2026-12-23 |
| Branch | `feat/laravel-migrations` from `origin/develop` at `052ff683`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#137] summary` | 2026-12-23 |
| Pull request | #887 (draft; part 6 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #137 (EX-03); part sub-issues #888 to #890, #899, #891 and #892 (label `part`) | 2026-12-23 |
| Criteria | EX-03.1 to EX-03.6 (tests name them; the adviser ticks them at the fold) | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/laravel-migrations`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, SE-10.1, PG-11.2, an apt 403 while installing Playwright. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it. A failure on every run of this branch is this branch's, never a flake: fix it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session may work in another worktree at the same time. The laptop has 8 GB of memory: one `cargo` command at a time, the `export` tests first, the whole crate once before the commit.
- Both cores change together: the Rust core is what the app runs, the TypeScript core (`apps/web/src/lib/core/ts-core`) is the tests' reference and writes the shared fixtures. Rewrite a fixture only with its `WRITE_..._FIXTURES=1` command.
- What a Blueprint method makes is read in Laravel's source, never from memory: `~/prefetch/dbtablesketch/laravel-migrations/laravel-source/` (Laravel 13.49.0: `Blueprint.php`, `ColumnDefinition.php` and the grammars).
- Write the size of `core.wasm` in Handoff after every part that changes Rust. Never raise a budget; when a part passes one, say so and leave the check red for the adviser.
- Rust tests carry `// AC: <id>` directly above the test function, not inside its body.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/laravel-migrations/`.

## Shared result files

None: the output is the code, its fixtures and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-exports-of-many-files.md` | opus | #888 | An exporter can give several files, which leave the core as one zip, with the export's time; tables in the order of their foreign keys |
| 2 | `part-02-columns.md` | opus | #889 | Every catalog type of each dialect as a Blueprint column with its settings (EX-03.2) |
| 3 | `part-03-migration-files.md` | opus | #890 | The files: keys, indexes, foreign keys, cycles, checks, enums, scope, golden zips (EX-03.1, EX-03.3, EX-03.4, EX-03.6) |
| 4 | `part-04-framework-exports-in-the-second-module.md` | opus | #899 | The browser writes framework exports in `import.wasm`, so `core.wasm` is under its budget again |
| 5 | `part-05-run-in-laravel.md` | opus | #891 | A CI job runs the golden files in a Laravel 13 app on each database and rolls them back (EX-03.5) |
| 6 | `part-06-laravel-in-the-dialog.md` | sonnet | #892 | The format downloads in the editor, CHANGELOG, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Exports of many files (2026-12-23)
- [x] Part 2 Columns (2026-12-23)
- [x] Part 3 The migration files (2026-12-23; `core.wasm` is over its budget, left red for the adviser, see Handoff)
- [x] Part 4 Framework exports in the second module (2026-12-23; `core.wasm` is under its budget again)
- [ ] Part 5 Run in Laravel
- [ ] Part 6 Laravel in the dialog

## Decisions

- D1 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/laravel-migrations`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-23, adviser): the zip is written by our own small writer, files stored without compression. Reason: a compression crate costs more of `core.wasm` than a zip of a few kilobytes saves, and stored bytes are the same on every platform.
- D3 (2026-12-23, adviser): "each dialect" in EX-03.4 is MySQL, MariaDB, PostgreSQL and SQLite now; SQL Server's files come with SQL Server (DB-15). Reason: it has no type catalog yet.
- D4 (2026-12-23, adviser, EX-03.2 reworded): a type without a Blueprint method is written with `$table->rawColumn('name', 'definition')` and a comment naming the type, not with `DB::statement` after the create. Reason: Laravel 13 has it, the column keeps its place in the table, and SQLite cannot add every column afterwards.
- D5 (2026-12-23, adviser): on SQLite a table's checks stand in the raw definition of a column, since SQLite adds no check to a table that exists; the other dialects use `DB::statement`, as EX-03.3 says. Reason: SQLite reads a column's check over any column of the table.
- D6 (2026-12-23, adviser): times in file names are UTC. Reason: the core has no time zone, and only their order matters.
- D7 (2026-12-23, adviser): a Blueprint method is used only when Laravel makes the same type of it, on SQLite one of the same affinity; anything else is `rawColumn`. Reason: the migrated schema has to be the diagram's (EX-03.5), and SQLite reads a type by its affinity.
- D8 (2026-12-23, adviser): `id()` also stands for a counting `bigint` key named `id` on PostgreSQL and a counting `integer` one on SQLite. Reason: it is what Laravel makes of `id()` there, and what people expect to read; EX-03.2's "unsigned" is MySQL's.
- D9 (2026-12-23, part 2): on PostgreSQL a time without a precision is written with 6 (`timestamp('x', 6)`, `timestamps(6)`). Reason: Laravel's methods write 0 when they are given none, while PostgreSQL's plain `timestamp` keeps 6 digits; the values are the same, only the written type is `timestamp(6)`.
- D10 (2026-12-23, part 2): the comment of a raw column is `// No Blueprint method makes <type>`, not `// <type> has no Blueprint method`. Reason: PostgreSQL's plain `varchar` and SQLite's `boolean` have a method, but it makes another type (D7).
- D11 (2026-12-23, part 2): a counting PostgreSQL integer that is not the whole key is written with `->generatedAs()`, not `->autoIncrement()`. Reason: it makes the identity the SQL export writes, and never a primary key.
- D12 (2026-12-23, adviser): PostgreSQL's schemas and enum types are made in a migration of their own before the tables. Reason: several tables may use one type, and rolling back drops it only after all of them.
- D13 (2026-12-23, adviser): on SQLite the foreign keys of a cycle stay in their table's file. Reason: SQLite takes a key to a table that does not exist yet, and adding one later makes Laravel build the table again and lose its checks.
- D14 (2026-12-23, part 3): PostgreSQL's name of a primary key is given by `ALTER TABLE ... RENAME CONSTRAINT <table>_pkey TO <name>` after the table. Reason: `primary()` ignores the name, and this keeps `id()` readable.
- D15 (2026-12-23, part 3): a foreign key to its own table stands in a `Schema::table` after the table, unless it names a counting key or the database is SQLite. Reason: Laravel adds `->primary()` and `->unique()` after the foreign keys, so PostgreSQL would find no key to reference.
- D16 (2026-12-23, part 3): a MySQL or MariaDB table whose counting column has a key other than the first of the primary one is written as SQL. Reason: the database takes the column only with its key, and Laravel adds that key later.
- D17 (2026-12-23, part 3): a MySQL index with a comment is a `DB::statement`. Reason: Blueprint has no comment for an index, and the SQL export keeps it.
- D18 (2026-12-23, part 3): a single index or foreign key with a name Laravel splits is a `DB::statement`; the whole table is SQL only when its own name or a column's is split, or on SQLite a foreign key's. Reason: the rest of the table stays readable.
- D19 (2026-12-23, adviser): the browser writes framework exports in `import.wasm`, and no budget is raised. Reason: they are used now and then, `core.wasm` loads before anything shows, and the way there and back exists for imports.
- D20 (2026-12-23, adviser): the file of a table without columns creates nothing on MySQL, MariaDB and SQLite and says so in a comment; its `down()` stays. Reason: those databases refuse such a table, and one empty table would stop every migration after it.
- D21 (2026-12-23, adviser): SQL with a `?` in it runs with `DB::unprepared`. Reason: PDO takes a `?` for a value to fill in, also as PostgreSQL's operator.
- D22 (2026-12-23, part 4): an export in the import worker takes one turn of its own, so parses and exports start in the order they come and an export goes between the slices of a parse that is running. Reason: waiting for the whole parse could take seconds, and it needs no queue.
- D23 (2026-12-23, part 4): when the page stops the import worker for the time limit, it says whether a parse or an export ran; only that kind fails, the other is sent again. Reason: an export never ends a parse.
- D24 (2026-12-23, adviser): the migrations run in the `sql` job, not in a job of their own. Reason: it has the one list of database versions and starts them already.

## Handoff

- Done: part 4. In the browser `core.wasm` lists and checks `export` with `laravel`, then hands the
  request and the open document to the import worker, where `WasmExportWriter` in `import.wasm`
  writes it. Through both built modules all nine golden exports are the golden files' zip byte for
  byte, and in real workers the zips equal the TypeScript core's. The native core (harness, tests)
  still writes them itself; the server is built without the exporters, as without the parsers.
- **Sizes** (gzip, built locally): `core.wasm` 349,562 of 360,000 (381,607 before; 343,929 after
  part 2), `import.wasm` 738,941 of 750,000, both 1,088,503 of 1,100,000. No budget changed.
  **`import.wasm` and the total have about 11,000 bytes left**, which Blueprint (EX-04) and
  AdonisJS (EX-05) may pass. `import.wasm` reads the document through a JSON value
  (`read_written_document`): reading it straight from the bytes cost 30,000 more.
- A new framework format: its exporter in `FRAMEWORK_EXPORTERS` and its name in
  `FRAMEWORK_EXPORT_FORMATS` (`export/mod.rs`); nothing in the wasm crate or the web app changes.
- What the page can notice: such an export now sends `progress` events (0 of 1, then 1 of 1) and
  can be cancelled. When the module cannot load, the message is "The export module could not load:
  <reason>".
- For part 5 (running the files). **MySQL, MariaDB and PostgreSQL files have not run on a
  database**: part 5 is their first run. SQLite's hard cases ran in Laravel 13.49.0 with `migrate`
  and `migrate:rollback`, which left only `migrations`; `php -l` reads every golden file.
  - D20 and D21 are not built yet. `archived_orders` of the online shop has no columns, so its file
    has an empty `Schema::create`: SQLite refuses it (seen: `near ")": syntax error`), MySQL and
    MariaDB should too, PostgreSQL should take it (not run). A `?` outside quotes in a check, an
    index expression or a default is a placeholder to PDO, so that statement fails.
  - The golden files are lists of `{ path, text }` in
    `packages/core-protocol/fixtures/export-files/laravel-*.json`; the hard cases' diagrams are in
    `diagrams/` next to them. All are exported at 2026-12-23 23:59:58 UTC, so the names pass midnight.
  - Rolling back leaves PostgreSQL's schema `library`, on purpose (D12).
  - What differs from the diagram: PostgreSQL `timestamp(6)` for `timestamp` (D9), on SQLite types
    by affinity and no lengths (D7); a unique column's key is `<table>_<column>_unique`; unnamed
    foreign keys have Laravel's names; on PostgreSQL `unique()` makes a constraint, not only an
    index; on SQLite unique keys are separate indexes, primary and foreign keys have no names, and
    the table's checks stand on its last column.
  - A Laravel 13.49.0 app is in `~/prefetch/dbtablesketch/laravel-migrations/app`.
    `bun ~/prefetch/dbtablesketch/laravel-migrations/scripts/unpack.ts <golden.json> <folder>` writes
    the files, then in the app `php artisan migrate --realpath --path=<folder>/database/migrations`.
- For part 6: `export.test.ts` takes `adonis` as the format no core writes;
  `editor-export-source.test.ts` still says the editor cannot write `laravelMigrations`. In the app
  the export needs `import.wasm`, which loads when the app is idle or when the export asks for it.
- For EX-05: the SQL writer (`write-sql.ts`, `write_sql.rs`) can be taken by the statement
  (`SqlWriter`: `tableStatementList`, `addIndexStatement`, `foreignKeyClause` and the like).
- Left: parts 5 and 6. The adviser writes their Code sections just before each starts.
- Decisions: D1 to D24 (D22 and D23 are part 4's, D24 is for part 5).
- Files: `crates/dbtablesketch-core/src/export/` `outside_export.rs`, `outside_export_tests.rs`,
  `export_requests.rs` (`write_export`), `mod.rs`; `src/core.rs` (`take_export_request`,
  `deliver_export_*`), `src/jobs.rs`; `crates/dbtablesketch-wasm/src/export_writer.rs`, `lib.rs`;
  `apps/web/src/lib/core/` `import-module-host.ts` (was `import-parser-host.ts`), `wasm-core.ts`,
  `import-worker.ts`, `import-worker-restarts.ts`. The exporter itself is in
  `ts-core/export/laravel/` and `crates/dbtablesketch-core/src/export/laravel/`.
- Local setup: this worktree has `apps/web/src/lib/core/wasm-modules/` (git-ignored), built from
  this part's Rust. When Rust changes, build it again, or the tests that run the WASM core fail or
  test old code:
  `cd apps/web && WASM_BINDGEN=~/prefetch/dbtablesketch/dbml-rs-spike/wasm-bindgen/wasm-bindgen-0.2.130-aarch64-apple-darwin/wasm-bindgen bun run build:wasm`.
  Never run cargo next to the web tests: `core-worker.test.ts` then passes its 30 seconds.
- Open questions: none.
