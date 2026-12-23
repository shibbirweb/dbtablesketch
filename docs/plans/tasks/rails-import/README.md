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
- [x] Part 3 Keys, indexes and the log (2026-12-23)
- [x] Part 4 Rails in the dialog (2026-12-23)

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
- D19 (2026-12-23, part 3): every index of a Rails file keeps its own name, also `t.unique_constraint` over one column and two indexes over the same columns. Reason: IM-10.1 counts them; Mastodon has two that differ only by their `where:`, which the import leaves out.
- D20 (2026-12-23, part 3): an `array: true` column makes the file PostgreSQL's too, and `charset:` or `ENGINE=`, `CHARSET=`, `ROW_FORMAT=` in `options:` make it MySQL's. Reason: only PostgreSQL has arrays; SQLite writes `options:` as well (`STRICT`).
- D21 (2026-12-23, part 3): `open` reads a Rails file too, as it does SQL. Reason: its list was waiting for the importer.
- D22 (2026-12-23, adviser): `schema.rb` is not opened by File > Open or the start page yet. Reason: the core can (D21), but IM-10 does not ask for it; IM-09.7 does for `.dbml`, and both should come through one list of files the core reads.

## Handoff

- Done: part 4, the last. The import dialog lists `Rails schema.rb`, takes `.rb` files and shows a `Database` choice for it (for SQL it stays `SQL dialect`); choosing another database reads the file again. `formatsWithDialect` in `import-source.ts` is the one list of formats with a dialect, shared by the dialog and `ImportFlow`. SQL Server is filtered out for Rails in the dialog, so it stays out when the SQL Server branch adds it to the editor's dialects.
- The words: the description, the paste label (`SQL, schema.rb or diagram file`) and both details name the third source; the tests that find the field by its label changed with it (also `tests/docker` and `tests/server`).
- Tests: `apps/web/tests/e2e/import-rails.spec.ts` (IM-10.7, IM-10.6 and a dropped file on both pages; IM-10.1 with Mastodon's file and one Undo on the real page), one case in `import-flow.svelte.test.ts`. `import-dialog-pages.ts` has a new `choosePastedText`, for text that may be refused.
- Website: the hero, features, how it works, quick start, two ways and the page description name Rails. CHANGELOG has its line under Added.
- Rust did not change in this part, so part 3's module sizes hold: `core.wasm` 364,299, `import.wasm` 780,027, both 1,144,326 (gzip).
- Left: for the adviser, check CI on the head commit, merge #920, tick IM-10.1 to IM-10.7 at the fold (IM-10.2 and IM-10.4 may get "(`integer` on SQLite)", D10), look at IM-13.1's Rails half, close the part issues, archive the plan.
- Known, left as it is: when a file is refused, the Format choice shows empty, as it did for our own files, since the core's error does not say which format it tried. An operator class inside an expression stays in it without a line in the log, as the SQL import reads it.
- When `feat/sqlserver-dialect` merges after this, its tests that find the paste field need the new label.
- Decisions: none new.
- Files: `canvas-ui/import-dialog/` (dialog, flow, source), `i18n/editor-messages.ts`, `tests/e2e/import-rails.spec.ts` and `import-dialog-pages.ts`, `website/components/landing/`, `website/app/layout.tsx`, `CHANGELOG.md`.
- Open questions: none.
