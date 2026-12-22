# laravel-migrations Laravel migrations in the export dialog (#137)

EX-03: File > Export writes the schema as Laravel 13 migrations, one file per table in a zip, by the core and in the browser, proven by running them in CI. It covers EX-03.1 to EX-03.6 in `docs/plans/acceptance/03-import-export.md`. Laravel Blueprint (EX-04) and AdonisJS (EX-05) are tasks of their own; the zip, the order of the tables and the CI job are built so that they can use them.

The dialog lists the format already (`laravelMigrations`), so no screen changes.

The work is five parts. Run each one in its own new session so the context stays small.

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
| Pull request | #887 (draft; part 5 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #137 (EX-03); part sub-issues #888 to #892 (label `part`) | 2026-12-23 |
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
| 4 | `part-04-run-in-laravel.md` | opus | #891 | A CI job runs the golden files in a Laravel 13 app on each database and rolls them back (EX-03.5) |
| 5 | `part-05-laravel-in-the-dialog.md` | sonnet | #892 | The format downloads in the editor, CHANGELOG, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Exports of many files (2026-12-23)
- [ ] Part 2 Columns
- [ ] Part 3 The migration files
- [ ] Part 4 Run in Laravel
- [ ] Part 5 Laravel in the dialog

## Decisions

- D1 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/laravel-migrations`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-23, adviser): the zip is written by our own small writer, files stored without compression. Reason: a compression crate costs more of `core.wasm` than a zip of a few kilobytes saves, and stored bytes are the same on every platform.
- D3 (2026-12-23, adviser): "each dialect" in EX-03.4 is MySQL, MariaDB, PostgreSQL and SQLite now; SQL Server's files come with SQL Server (DB-15). Reason: it has no type catalog yet.
- D4 (2026-12-23, adviser, EX-03.2 reworded): a type without a Blueprint method is written with `$table->rawColumn('name', 'definition')` and a comment naming the type, not with `DB::statement` after the create. Reason: Laravel 13 has it, the column keeps its place in the table, and SQLite cannot add every column afterwards.
- D5 (2026-12-23, adviser): on SQLite a table's checks stand in the raw definition of a column, since SQLite adds no check to a table that exists; the other dialects use `DB::statement`, as EX-03.3 says. Reason: SQLite reads a column's check over any column of the table.
- D6 (2026-12-23, adviser): times in file names are UTC. Reason: the core has no time zone, and only their order matters.
- D7 (2026-12-23, adviser): a Blueprint method is used only when Laravel makes the same type of it, on SQLite one of the same affinity; anything else is `rawColumn`. Reason: the migrated schema has to be the diagram's (EX-03.5), and SQLite reads a type by its affinity.
- D8 (2026-12-23, adviser): `id()` also stands for a counting `bigint` key named `id` on PostgreSQL and a counting `integer` one on SQLite. Reason: it is what Laravel makes of `id()` there, and what people expect to read; EX-03.2's "unsigned" is MySQL's.

## Handoff

- Done: part 1. An exporter gives `content`: a text, or a list of `{ path, text }`
  (Rust: `ExportContent::Text` or `ExportContent::Files(Vec<ExportedFile>)`). The
  `export` request turns a list into one zip, `application/zip`, whatever `mime` the
  exporter named; the file name is the exporter's. `ExportInput` has `exportedAt`
  (`exported_at`), milliseconds since 1970 from the core's clock. No exporter gives
  files yet, and every export that existed gives the same bytes.
- For part 3: `tablesByDependency(document)` (`tables_by_dependency`) gives `tables` and
  `lateForeignKeys` (`late_foreign_keys`, in the document's order). A key to its own table
  is never in the late list, and relationships to missing tables are ignored. The parts of
  a UTC date are in Rust's `timestamps::civil_date_from_days`, now `pub(crate)`.
- Left: parts 2 to 5. The adviser writes the Code section of each just before it starts.
- Decisions: D1 to D8 (D7 and D8 are for part 2).
- Files: `ts-core/export/` `exporter.ts`, `zip-file.ts`, `table-order.ts`,
  `export-files-fixtures.ts` (writes and checks a fixture), `requests/export-requests.ts`;
  `crates/dbtablesketch-core/src/export/` `mod.rs`, `zip_file.rs`, `table_order.rs`,
  `export_requests.rs`; `crates/dbtablesketch-core/tests/export_files_fixtures.rs`;
  `packages/core-protocol/fixtures/export-files/` (6 zips, 11 orders, README).
- Size: `core.wasm` 343,905 of 360,000 bytes gzip (342,778 before this task), both modules
  1,020,680 of 1,100,000, built locally.
- Local setup: this worktree has `apps/web/src/lib/core/wasm-modules/` (git-ignored). When
  Rust changes, build it again, or 13 tests that run the WASM core fail or test old code:
  `cd apps/web && WASM_BINDGEN=~/prefetch/dbtablesketch/dbml-rs-spike/wasm-bindgen/wasm-bindgen-0.2.130-aarch64-apple-darwin/wasm-bindgen bun run build:wasm`.
- Open questions: none.
