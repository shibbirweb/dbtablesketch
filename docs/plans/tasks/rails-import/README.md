# rails-import Rails schema.rb import (#130)

A Rails application's `db/schema.rb` imports as SQL does: pasted, uploaded or dropped, detected, with its tables, columns, keys, indexes and enums, and a log of what was left out. It covers IM-10.1 to IM-10.7 in `docs/plans/acceptance/03-import-export.md` and the Rails half of IM-13.1.

The file is Ruby, but a small and regular part of it that Rails writes itself. We read that part and never run it.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue rails-import part N from docs/plans/tasks/rails-import/README.md.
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
| Worktree | `worktrees/rails-import` | 2026-12-23 |
| Branch | `feat/rails-import` from `origin/develop` at `c9b9fdbc`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#130] summary` | 2026-12-23 |
| Pull request | #920 (draft; part 4 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #130 (IM-10); part sub-issues #921 to #924 under it (label `part`) | 2026-12-23 |
| Criteria | IM-10.1 to IM-10.7 (tests name them; the adviser ticks them at the fold) | 2026-12-23 |
| Mastodon's file | `~/prefetch/dbtablesketch/rails-import/mastodon/schema.rb`, commit `e9fcf910c2acfef92ed55cce72b38c8d82854561` (2026-12-16), Rails 8.1, 88,797 bytes, its `LICENSE` (AGPL-3.0) beside it | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/rails-import`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, WS-02.3, an apt 403 while installing Playwright, a server test whose port is already in use. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/sqlserver-dialect` (type catalogs, `dialect-conversion/`, validation, later `import/sql/` and `export/sql/`). Stay out of those files. The laptop has 8 GB of memory: one `cargo` command at a time.
- Both cores change together: the Rust core is what the app runs, the TypeScript core (`apps/web/src/lib/core/ts-core`) is the tests' reference and writes the shared fixtures. Rewrite a fixture only with its `WRITE_..._FIXTURES=1` command.
- The importer is a new entry of the importer registry, with its reading behind the `import` cargo feature, so it is in `import.wasm`; only its detection is in `core.wasm`.
- Ruby is never evaluated: text we do not know goes to the log or is refused, with its line.
- What Rails means by a word comes from its guides, its API documentation or its source (MIT, 8.1), never from memory; name the page in a comment where it is not plain.
- Rust tests carry `// AC: <id>` directly above the test function, not inside its body.
- Budgets (gzip): `core.wasm` 400,000, `import.wasm` 820,000 (740,703 on `develop`), both 1,220,000, first load 210,000 with about 3,000 left. Never raise one; write the sizes in Handoff after every part.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/rails-import/`.

## Shared result files

None: the output is the code, its fixtures and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-reading-the-ruby.md` | opus | #921 | The file as a list of calls with their arguments, blocks and lines, in both cores (IM-10.7's refusals) |
| 2 | `part-02-tables-and-columns.md` | opus | #922 | Tables, keys and columns in every dialect's types (IM-10.2 to IM-10.4) |
| 3 | `part-03-keys-indexes-and-the-log.md` | opus | #923 | Foreign keys, indexes, enums, the log, detection, Mastodon's file (IM-10.1, IM-10.5 to IM-10.7, IM-13.1's Rails half) |
| 4 | `part-04-rails-in-the-dialog.md` | opus | #924 | Rails in the import dialog, end to end, website facts, CHANGELOG, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Reading the Ruby (2026-12-23)
- [x] Part 2 Tables and columns (2026-12-23)
- [ ] Part 3 Keys, indexes and the log
- [ ] Part 4 Rails in the dialog

## Decisions

- D1 (2026-12-23, adviser): our own small reader, no Ruby parser from elsewhere. Reason: the file is calls with literals, and a whole parser costs far more of `import.wasm` than it gives.
- D2 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/rails-import`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D3 (2026-12-23, adviser): Mastodon's `schema.rb` goes in unchanged as a test fixture, with its license, commit and address beside it. Reason: IM-10.1 asks for it; AGPL-3.0 is our own license.
- D4 (2026-12-23, adviser): a call we do not know is skipped with its whole block; Ruby whose shape cannot be read refuses the file. Reason: the first loses one thing and says so (IM-10.6), after the second nothing read can be trusted (IM-10.7).
- D5 (2026-12-23, part 1): when a `do` lacks its `end`, the one named is the first whose `end` stands further left than its own line, otherwise the innermost one open. Reason: a table without its `end` takes the schema's, and naming the schema's `do` on line 1 would send people to the wrong place.
- D6 (2026-12-23, part 1): a call with a condition after it (`t.string "a" if x`) is given as the call, its condition left out. Reason: the plan's call has no place for it, and Rails never writes one.
- D7 (2026-12-23, adviser): the types are what Rails itself makes on each database, read from its source. Reason: the diagram should show the schema the application has.
- D8 (2026-12-23, adviser): `string` has no length on PostgreSQL and 255 on MySQL, as Rails has it. Reason: D7; the owner may prefer a length everywhere.
- D9 (2026-12-23, adviser): only regular nouns, Rails' irregular words and its uncountable ones are made plural. Reason: an application's own inflections are not in the file; `schema.rb` itself writes `add_foreign_key` with table names, so this matters only for hand-written files.

- D10 (2026-12-23, part 2): on SQLite the key of `create_table` and the column of `t.references` are `integer`, not `bigint` as IM-10.2 and IM-10.4 word it. Reason: D7; Rails makes them so (`sqlite3_adapter.rb`, `sqlite3/schema_definitions.rb`), and SQLite counts only an `integer` key. The adviser may add "(`integer` on SQLite)" to both criteria at the fold.
- D11 (2026-12-23, part 2): a `float` is the type the database reports for it: `double precision` or, up to `limit: 24`, `real` on PostgreSQL; `float` or, above 24, `double` on MySQL. Reason: both databases turn `float(n)` into these, and `schema.rb` writes their limits back.
- D12 (2026-12-23, part 2): an `array: true` column is `json` where there are no arrays, with a line in the log. Reason: it holds the same values, and its default is written as JSON.
- D13 (2026-12-23, part 2): an index without `name:` gets the name Rails makes (`index_orders_on_user_id`); above 62 bytes Rails puts a hash in it, and we leave the name out. Reason: D7, and a hash function only for that is not worth its size.
- D14 (2026-12-23, part 2): a SQL Server diagram reads the file as PostgreSQL, and the general "column types are kept as written" warning says so. Reason: IM-10 leaves SQL Server out, and there is no conversion to it on this branch.
- D15 (2026-12-23, adviser): a unique index with `where:` comes in as a plain index with a line in the log. Reason: the SQL import does so (`archive/small-fixes/`, D2); a unique key would promise what the database does not.
- D16 (2026-12-23, adviser): check constraints, `t.unique_constraint` and `create_schema` are read, though IM-10 does not name them. Reason: Rails writes them itself and the diagram has a place for each.
- D17 (2026-12-23, adviser): IM-10.1's count of indexes is of the `t.index` lines; a composite primary key is a key, whatever the log's number counts. Reason: the criterion compares lines of the file.
- D18 (2026-12-23, adviser): a unique index over one column stays a named index in a Rails import. Reason: Rails makes a unique index there, never a constraint, its name is in the file, and IM-10.1 counts it.

## Handoff

- Done: part 2. `readRailsSchema(text, dialect)` (TypeScript, `rails-tables.ts`) and `import::rails::read_rails_schema(&text, dialect)` (Rust) give a `ParsedImport` with the tables, keys and columns, the indexes and foreign keys of `t.references`, the log and `outside_foreign_keys`. Nothing calls it yet: the registry is as it was.
- For part 3, one reader per call: `schemaReaders` / `SCHEMA_READERS` (now only `create_table`) and `tableReaders` / `TABLE_READERS` (`rails-tables.ts`, `rails_tables.rs`). A reader gives `false` when it cannot take the call's arguments; then, as without a reader, the call goes into `skipped` with its line, such as `t.index ["name"] in users`.
- For part 3, shared already (`rails-keys.ts`, `rails_keys.rs`): `addRailsIndex` takes column names and the options `name`, `unique`, `using` and `comment`; `order:`, `length:`, `where:`, `opclass:`, `type:` and expressions are to be added (now a line "the option where was not understood and is left out"). `addRailsForeignKey` takes the columns, the table and `name`, `primary_key`, `on_delete`, `on_update`; `add_foreign_key` only has to find its table, and its default column needs the singular of the table's name (`foreign_key_column_for`), which `rails-plurals.ts` does not have.
- For part 3, the builder is the SQL one: a unique index on one column becomes the column's `unique` flag and loses its name, so it is not in `stats.indexes`; IM-10.1 compares that count with the `t.index` lines. `t.enum` has no reader yet; `t.column "x", "my_enum"` already looks its enum up by name (`enumNames`), so `create_enum` only has to call `builder.addEnum`.
- Options are read with `RailsOptions` (`rails-options.ts`): each read marks its key, and `warnAboutRest` lists what nobody asked for.
- Tests: `packages/core-protocol/fixtures/rails-import/` (its README says how to add a case): 13 schemas and 95 calls, every row of the type table and every size option in all four dialects, the same in both cores. The table was read once by hand against Rails' 8.1 source.
- Mastodon's file, by hand in both cores with equal results in every dialect: 123 tables, 1,079 columns (its 959 and 120 `id` keys; 3 tables have a composite key), no column skipped, no warning on PostgreSQL, 34 on the others (arrays, `jsonb`, `inet`). Skipped until part 3: 230 `t.index`, 166 `add_foreign_key`, 2 `add_index`, 2 `create_view`, 1 `enable_extension`.
- Sizes (gzip, built on the laptop): `core.wasm` 363,994, `import.wasm` 741,179, both 1,105,173. The linker still leaves the reader out; part 3 will show what it adds.
- Left: parts 3 and 4. The adviser writes their Code sections just before each starts.
- Decisions: D10 to D14 are new.
- Files: `apps/web/src/lib/core/ts-core/import/rails/rails-*.ts`, `crates/dbtablesketch-core/src/import/rails/rails_*.rs`, `crates/dbtablesketch-core/tests/rails_import.rs`. In `import/sql/` only visibility changed (`numericTypes`, `is_plain_decimal`, four modules).
- Local checks: `bun run check` needs the wasm modules, built in this worktree with the CLI in `~/prefetch/dbtablesketch/wasm-bindgen/` (`WASM_BINDGEN=... bun scripts/build-wasm.ts --out apps/web/src/lib/core/wasm-modules`).
- Open questions: none.
