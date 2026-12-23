# laravel-blueprint Laravel Blueprint's draft.yaml (#138)

File > Export downloads a `draft.yaml` for Laravel Blueprint: one model per table with its columns, keys, indexes and relationships, and comments that name what a draft cannot say. It covers EX-04.1 to EX-04.6 in `docs/plans/acceptance/03-import-export.md`.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue laravel-blueprint part N from docs/plans/tasks/laravel-blueprint/README.md.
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
| Worktree | `worktrees/laravel-blueprint` | 2026-12-23 |
| Branch | `feat/laravel-blueprint` from `origin/develop` at `503cfe98`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#138] summary` | 2026-12-23 |
| Pull request | #937 (draft; part 4 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #138 (EX-04); part sub-issues #933 to #936 (label `part`) | 2026-12-23 |
| Criteria | EX-04.1 to EX-04.6 (tests name them; the adviser ticks them at the fold) | 2026-12-23 |
| Blueprint's source | `~/prefetch/dbtablesketch/laravel-blueprint/source/`, the `v2.x` branch; the newest release is 2.13.0 (2025-11-13, MIT, `illuminate/*` 12 or newer) | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/laravel-blueprint`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, WS-02.3, an apt 403 while installing Playwright, a server test whose port is already in use. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/more-small-fixes` (enum casts, `refused-by-database`, SQLite's dialect of the SQL writer, the dialect conversions). Read those, do not change them. The laptop has 8 GB of memory: one `cargo` command at a time.
- Both cores change together: the Rust core is what the app runs, the TypeScript core (`apps/web/src/lib/core/ts-core`) is the tests' reference and writes the shared fixtures. Rewrite a fixture only with its `WRITE_..._FIXTURES=1` command.
- What a word in the draft makes is read in Blueprint's source, and what a method makes in Laravel's (`~/prefetch/dbtablesketch/laravel-migrations/laravel-source/`), never from memory.
- The exporter stands behind the `framework-exports` feature, so it is in `import.wasm` and not in `core.wasm`.
- Rust tests carry `// AC: <id>` directly above the test function, not inside its body.
- Budgets (gzip): `core.wasm` 400,000 (391,947 on `develop`), `import.wasm` 820,000 (794,284), both 1,220,000 (1,186,231). Never raise one. Stop as blocked above 812,000 for `import.wasm`, and write the sizes in Handoff after every part that changes Rust.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/laravel-blueprint/`.

## Shared result files

None: the output is the code, its fixtures and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-models-and-columns.md` | opus | #933 | `draft.yaml` with a model per table and its columns, in both cores (EX-04.1, EX-04.2) |
| 2 | `part-02-keys-relationships-and-the-comments.md` | opus | #934 | Foreign keys, relationships, indexes, scope, the comments, golden files (EX-04.3, EX-04.4, EX-04.6) |
| 3 | `part-03-built-and-migrated-in-laravel.md` | opus | #935 | CI builds each golden file with Blueprint and migrates it (EX-04.5) |
| 4 | `part-04-blueprint-in-the-dialog.md` | sonnet | #936 | The format downloads in the editor, CHANGELOG, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [ ] Part 1 Models and columns
- [ ] Part 2 Keys, relationships and the comments
- [ ] Part 3 Built and migrated in Laravel
- [ ] Part 4 Blueprint in the dialog

## Decisions

- D1 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/laravel-blueprint`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-23, adviser): "each dialect" is MySQL, MariaDB, PostgreSQL and SQLite; a SQL Server diagram cannot be exported to Blueprint yet, as it cannot to Laravel migrations. Reason: neither can be run without the server, which waits for the owner; both come in one task (EX-03.4).
- D3 (2026-12-23, adviser): `meta: table` is written whenever our own plural of the model's name is not exactly the table's name, or we are not sure of it. Reason: a needless line is harmless, a missing one makes another table.
- D4 (2026-12-23, adviser): the models stand in the order of their foreign keys, referenced tables first. Reason: Blueprint makes its migrations in the draft's order, and the databases refuse a key to a table that is not there.
- D5 (2026-12-23, adviser): a `belongsTo` entry is written only when the foreign key's column ends with `_id`; for another name Blueprint makes the relationship itself from the column's `foreign:`. Reason: Blueprint looks for `<name>_id` for each entry and adds that column when it is missing.

## Handoff

- Done: the plan. Nothing is built.
- Left: parts 1 to 4.
- Decisions: D1 to D5.
- Files: none yet.
- Open questions: none.
