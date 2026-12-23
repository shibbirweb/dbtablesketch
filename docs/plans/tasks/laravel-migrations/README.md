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
- [x] Part 5 Run in Laravel (2026-12-23)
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
- D25 (2026-12-23, part 5): MySQL and MariaDB get no `SET NULL` action on a foreign key whose column is never null, and the table's file says so. Reason: they refuse such a key (the online shop's `products.category_id`), which stops every migration after it; without the action the other row cannot be deleted, which is what the action comes to elsewhere.
- D26 (2026-12-23, part 5): an enum or set without values is a `varchar(255)` on MySQL and MariaDB, and the table's file says so. Reason: they refuse `enum()` (the online shop's `coupons.kind`); a varchar may have a key and a default.
- D27 (2026-12-23, part 5): an index with a `?` is a `DB::unprepared` of its own, not a reason to write the whole table as SQL, which only a default or a SQLite check with one is. Reason: as D18, the rest of the table stays readable.

## Handoff

- Done: part 5. The `sql` job of CI runs the nine golden files with `php artisan migrate` in a
  Laravel 13.49.0 app (`apps/web/tests/laravel/`, see its README) on MySQL 8.4, MariaDB 12.3,
  PostgreSQL 15 and 19 and SQLite, imports the dump, compares it with the diagram and rolls back.
  They all pass here too, on containers of each.
- **Faults the databases found**, fixed in both cores with the golden files written again:
  - MySQL and MariaDB refuse `ON DELETE SET NULL` on a column that is never null (D25).
  - MySQL and MariaDB refuse an enum without values (D26).
  - D20 and D21 are built. The PostgreSQL hard cases have a `jsonb` column with a `?` in a check and
    in an index.
- How the comparison works: `schemaOutline` (`laravel/schema-outline.ts`) writes a diagram by names
  and in one spelling; `asLaravelMakesIt` (`laravel/as-laravel-makes-it.ts`) holds every difference
  that is on purpose, each with its reason. A dropped action and a lost `nullable()` in a golden
  file made the test fail (tried).
- What the comparison cannot see: the name of a unique key of one column, and a second unique key of
  the same column, since the importer keeps a flag; the exact types on SQLite, compared by affinity;
  comments on indexes other than MySQL's and MariaDB's.
- **Not solved, seen in MySQL's dump:** a table written as SQL gets the database's own collation,
  Blueprint's tables get the one of Laravel's settings (`utf8mb4_unicode_ci`). A foreign key of a
  text column between two such tables should fail on MySQL; no golden file has one (not run).
- **The SQL export has the faults of D25 and D26 too** (`enum()`, `SET NULL` on a column that is never
  null): it was not changed, since it is not this task's. For the adviser to plan.
- **Sizes** (gzip, built locally): `core.wasm` 349,562 of 360,000 (as before), `import.wasm` 740,235
  of 750,000 (738,941 before), both 1,089,797 of 1,100,000. No budget changed. **About 10,000 bytes
  are left** for Blueprint (EX-04) and AdonisJS (EX-05).
- For part 6: `export.test.ts` takes `adonis` as the format no core writes;
  `editor-export-source.test.ts` still says the editor cannot write `laravelMigrations`. In the app
  the export needs `import.wasm`, which loads when the app is idle or when the export asks for it.
  Such an export sends `progress` events (0 of 1, then 1 of 1) and can be cancelled. When the module
  cannot load, the message is "The export module could not load: <reason>".
- For EX-04 and EX-05:
  - A new framework format: its exporter in `FRAMEWORK_EXPORTERS` and its name in
    `FRAMEWORK_EXPORT_FORMATS` (`export/mod.rs`); nothing in the wasm crate or the web app changes.
  - The database of the job and its client are in `ts-core/export/database-under-test.ts`, for their
    tests too; the containers have a port now (`SQL_DATABASE_PORT`).
  - `refused-by-database.ts` (`refused_by_database.rs`) gives the diagram without what its database
    refuses; it needs only two fields of the Laravel dialect.
  - The SQL writer (`write-sql.ts`, `write_sql.rs`) can be taken by the statement (`SqlWriter`:
    `tableStatementList`, `addIndexStatement`, `foreignKeyClause` and the like).
- Left: part 6. The adviser writes its Code section just before it starts.
- Decisions: D1 to D27 (D25 to D27 are part 5's).
- Files: `apps/web/tests/laravel/`; `apps/web/src/lib/core/ts-core/export/`
  `laravel-on-databases.test.ts`, `database-under-test.ts`, `sql-on-databases.test.ts`, and in
  `laravel/` `refused-by-database.ts`, `as-laravel-makes-it.ts`, `schema-outline.ts`,
  `laravel-exporter.ts`, `laravel-keys.ts`, `migration-file.ts`;
  `crates/dbtablesketch-core/src/export/laravel/` `refused_by_database.rs`, `migration_writer.rs`,
  `migration_file.rs`, `keys.rs`; `.github/workflows/ci.yml` (`sql`).
- Local setup: this worktree has `apps/web/src/lib/core/wasm-modules/` (git-ignored), built from
  this part's Rust. When Rust changes, build it again, or the tests that run the WASM core fail or
  test old code:
  `cd apps/web && WASM_BINDGEN=~/prefetch/dbtablesketch/dbml-rs-spike/wasm-bindgen/wasm-bindgen-0.2.130-aarch64-apple-darwin/wasm-bindgen bun run build:wasm`.
  Never run cargo next to the web tests: `core-worker.test.ts` then passes its 30 seconds.
- Open questions: none.
