# more-small-fixes Small fixes after the imports and SQL Server (#926)

Faults found while building other tasks: a default that casts to an enum keeps the enum's old name when an import renames it, the server's binary tests now and then find their port in use, WS-02.3 failed once with the page not scrolled, SQLite's export writes a table without columns, and a default's cast outlives its enum's schema or database.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue more-small-fixes part N from docs/plans/tasks/more-small-fixes/README.md.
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
| Worktree | `worktrees/more-small-fixes` | 2026-12-23 |
| Branch | `fix/more-small-fixes` from `origin/develop` at `347676a6`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#926] summary` | 2026-12-23 |
| Pull request | #930 (draft; part 4 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #926; part sub-issues #927 to #929 and #931 (label `part`) | 2026-12-23 |
| Criteria | none new; IM-11.2, SV-01.1, WS-02.3 and EX-02.2 keep their tests | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `fix/more-small-fixes`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4 (dropped frames at 15% zoom, once on `e6c6de53`), an apt 403 while installing Playwright. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/laravel-blueprint` (`export/blueprint/`, `export/laravel/`, new files in `fixtures/export-files/`). Read those, do not change them. The laptop has 8 GB of memory: one `cargo` command at a time.
- Both cores change together, with the same result on the shared fixtures. Rust tests carry `// AC: <id>` directly above the test function.
- The design preview is not changed.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/more-small-fixes/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-defaults-that-name-a-renamed-enum.md` | opus | #927 | A default's cast follows its enum's new name, in both cores |
| 2 | `part-02-two-tests-that-fail-now-and-then.md` | opus | #928 | The binary tests start on another port when theirs is taken; WS-02.3's cause found and fixed |
| 3 | `part-03-tables-without-columns-on-sqlite.md` | opus | #929 | SQLite's export leaves such a table out with a line |
| 4 | `part-04-casts-without-their-enum.md` | opus | #931 | A default's cast follows a schema's change and goes when the enum does, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Defaults that name a renamed enum
- [x] Part 2 Two tests that fail now and then
- [x] Part 3 Tables without columns on SQLite
- [ ] Part 4 Casts without their enum

## Decisions

- D1 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `fix/more-small-fixes`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-23, adviser): only the cast at the end of a default is rewritten, on a column whose type is the renamed enum. Reason: that is what databases write; anything deeper in an expression is a person's text, and guessing in it could change its meaning.
- D3 (2026-12-23, adviser): part 3 starts after SQL Server (#913) is merged. Reason: that branch has the rule for the other databases and changes the same writer.
- D4 (2026-12-23, part 1): a cast without a schema takes the new schema when its enum had none and gets one, since the bare name was the whole name; when the enum had a schema, a bare cast stays bare (it was found on the search path). `public.` counts as the schema of an enum without one. A bare name is read in lower case and a quoted one as it is, as PostgreSQL does, so `'x'::Order_Status` does not name an enum called `Order_Status`. Reason: the exported SQL has to name a type that exists.
- D5 (2026-12-23, adviser): part 4 is added for the two faults part 1 found and left, and runs last. Reason: both write SQL that names a type that does not exist; the conversions it changes are also changed by SQL Server (#913, D3).

## Handoff

- Done: parts 1 to 3.
  - Part 3: SQLite's dialect answers `createsTablesWithoutColumns` (`creates_tables_without_columns`) with false, so its SQL has `-- The table archived_orders has no columns, which SQLite refuses, so it is not created` in place of the table, with or without comments. Only that statement of `fixtures/export/online-shop-sqlite.json` changed; with drop statements on, the script still has the table's `DROP TABLE IF EXISTS`, as on MySQL. The writer needed no change: a relationship or sample rows need a column, so such a table has none.
  - The online shop was not among the diagrams the `sql (SQLite 3)` job runs; `online_shop_sqlite` in `sql-on-databases.test.ts` adds it, with the default options and twice with every option. Both passed locally in `sqlite3` 3.51.0.
  - Laravel's migrations for SQLite are unchanged: they already create nothing for the table and say so in a comment, from their own fact.
- Left: part 4.
- Decisions: D1 to D5; none new.
- Files: `apps/web/src/lib/core/ts-core/export/` (`sql/sqlite-dialect.ts`, `sql/sql-dialect.ts`, `export.test.ts`, `sql-on-databases.test.ts`), `crates/dbtablesketch-core/` (`src/export/sql/sqlite_dialect.rs`, `src/export/sql/sql_dialect.rs`, `tests/export_fixtures.rs`), `packages/core-protocol/fixtures/export/` (`online-shop-sqlite.json`, `README.md`), `CHANGELOG.md`. Part 1's, which part 4 builds on: `apps/web/src/lib/core/ts-core/operations/` (`enum-casts.ts`, its test, `paste-operations.ts`, `schema-operations.ts`), `crates/dbtablesketch-core/src/operations/` (`enum_casts.rs`, `enum_casts_tests.rs`, `paste_operations.rs`, `schema_operations.rs`), `packages/core-protocol/fixtures/import-our-files/cases.json`.
- For the next part: this worktree has the WebAssembly modules the core's Vitest needs, built with part 3's change; build them again after a Rust change with `cd apps/web && WASM_BINDGEN=~/prefetch/dbtablesketch/wasm-bindgen/wasm-bindgen-0.2.130-aarch64-apple-darwin/wasm-bindgen bun run build:wasm`, then `cargo clean`. Without them 18 tests fail, some after a minute each. The pull request description also covers parts 1 to 3: part 2 changed tests only (the binary tests take another port when theirs is taken; WS-02.3 waits for the scroll to end before the next click).
- Open questions: none; part 4 takes these two: renaming or deleting a schema (`schema.update`, `schema.delete`) leaves `core.` in the casts of its enums; and an import that turns a PostgreSQL enum into MySQL or SQLite values keeps the cast in the default (`'pending'::core.order_status`, seen in the shared cases), which those databases do not read.
