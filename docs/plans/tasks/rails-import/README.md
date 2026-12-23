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
- [ ] Part 2 Tables and columns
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

## Handoff

- Done: part 1. `readRubyCalls(text)` (TypeScript) and `import::rails::read_ruby_calls(&text)` (Rust) give the calls of a `schema.rb` or fail with `parse_error` (`line` and `column` in the details and the message). 48 shared cases, the same in both cores, and tests with 10 MB inputs.
- The calls: `receiver`, `name`, `arguments`, `options` (`key`, `value`), `block` (`parameter`, `calls`), `line`, `column`, and `last_line`, added for the lines a call covers. Values by `kind`: `text`, `symbol`, `number`, `boolean`, `nil`, `list`, `pairs`, `lambda` (`text`), `unknown` (`source`).
- For part 2: a number's `value` is as written, underscores included (`1_000`); `%w[a b]` is a `list`; the whole schema is one call, receiver `ActiveRecord::Schema`, name `define`, with the tables in its block; a missing value (`a:,`) is `unknown` with an empty source. Ruby that is no plain call has no receiver, arguments or block, and its first word as name (`t.string("a").foo` is named `t`).
- Mastodon's file, read by hand in both cores with equal results: 123 `create_table`, 166 `add_foreign_key`, 230 `t.index`, 2 `add_index`, 2 `create_view`, 1 `enable_extension`, 959 columns (283 datetime, 210 bigint, 210 string, 95 integer, 93 boolean, 42 text, 7 jsonb, 5 inet, 5 float, 4 json, 3 date, 1 decimal, 1 binary), no `unknown` value.
- Sizes (gzip, built on the laptop): `core.wasm` 363,994, `import.wasm` 740,650, both 1,104,644. Nothing calls the reader yet, so the linker leaves it out; part 3 will show what it adds.
- Left: parts 2 to 4. The adviser writes the Code sections of parts 2 to 4 just before each starts.
- Decisions: D1 to D9 (D7 to D9 are for part 2).
- Files: `apps/web/src/lib/core/ts-core/import/rails/`, `crates/dbtablesketch-core/src/import/rails/`, `crates/dbtablesketch-core/tests/rails_calls.rs`, `packages/core-protocol/fixtures/rails-calls/` (its README says how to add a case).
- Local checks: `bun run check` needs the wasm modules, now built in this worktree with the CLI in `~/prefetch/dbtablesketch/wasm-bindgen/` (`WASM_BINDGEN=... bun scripts/build-wasm.ts --out apps/web/src/lib/core/wasm-modules`).
- Open questions: none.
