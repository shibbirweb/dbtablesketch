# sqlserver-on-a-server SQL Server on a server (#856)

SQL Server's export has never run on a SQL Server. The owner accepted Microsoft's license terms for its container, in CI only (2026-12-24), so it runs there now, Laravel's files come for SQL Server too, and the open bug in the PostgreSQL import (#461) goes with them. It covers DB-15.7 in `docs/plans/acceptance/01-canvas-editor.md`, EX-03.4 and EX-04.4 in `03-import-export.md`.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue sqlserver-on-a-server part N from docs/plans/tasks/sqlserver-on-a-server/README.md.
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
| Worktree | `worktrees/sqlserver-on-a-server` | 2026-12-24 |
| Branch | `feat/sqlserver-on-a-server` from `origin/develop` at `ac497938`; each part pulls it first | 2026-12-24 |
| Commits | `<type>:[#856] summary` | 2026-12-24 |
| Pull request | #982 (draft; part 4 marks it ready) | 2026-12-24 |
| CI | every part | 2026-12-24 |
| Issues | #856 (DB-15), with #137 (EX-03), #138 (EX-04) and #461; part sub-issues #978 to #981 (label `part`) | 2026-12-24 |
| Criteria | DB-15.7, EX-03.4, EX-04.4 (tests name them; the adviser ticks them at the fold) | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- **Microsoft's SQL Server container starts in CI only.** The owner accepted its license terms for our tests in GitHub Actions and for nothing else: never pull or start it on the laptop, and write `ACCEPT_EULA` in `.github/workflows/ci.yml` and nowhere else.
- Commit only to `feat/sqlserver-on-a-server`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#856] merge develop into feat/sqlserver-on-a-server"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works on links and tools pages (`features/diagram-links/`, `features/tools/`, later `sql_format/` in the core): change none of its files. The laptop has 8 GB of memory: one `cargo` command at a time.
- The TypeScript core and the Rust core give the same bytes: a fault is fixed in both, with the shared fixtures written again from one and checked by the other. The other databases' golden files do not change but for a fault, which Handoff names.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff: `export.wasm` 250,360 (238,438 used), `import.wasm` 820,000 (729,672), `core.wasm` 400,000 (363,713). Speed budgets stay.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/sqlserver-on-a-server/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-sql-export-runs.md` | opus | #978 | SQL Server 2022 in CI's `sql` job, every fixture run there, and the faults it shows fixed in both cores (DB-15.7) |
| 2 | `part-02-laravel-migrations.md` | opus | #979 | The Laravel export for SQL Server diagrams, its golden files and their run (EX-03.4) |
| 3 | `part-03-laravel-blueprint.md` | opus | #980 | The `draft.yaml` for SQL Server diagrams, its golden files and their run (EX-04.4) |
| 4 | `part-04-quoted-type-names.md` | opus | #981 | A quoted type name keeps its case and its quotes from import to export (#461); CHANGELOG and the pull request ready |

## Status

- [x] Plan drafted 2026-12-24.
- [x] Part 1 The SQL export runs on SQL Server (2026-12-24)
- [x] Part 2 Laravel migrations for SQL Server (2026-12-24)
- [x] Part 3 Laravel Blueprint for SQL Server (2026-12-24)
- [x] Part 4 Quoted PostgreSQL type names (2026-12-24)

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/sqlserver-on-a-server`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, owner): SQL Server's container runs in CI only, its license terms accepted there. Reason: the owner's answer to the adviser's question.
- D3 (2026-12-24, adviser): #461 goes with this task. Reason: it is the only bug that keeps SQL import (IM-05) from being accepted, and it touches the same import and export code.

- D6 (2026-12-24, adviser): Laravel reaches SQL Server through `pdo_dblib`, which the runner has, and Microsoft's ODBC driver is not installed. Reason: that driver has license terms of its own, and the owner accepted those of the container only.
- D4 (2026-12-24, part 1): a delete that sets null or the default updates the rows it reaches, so the path goes on only by the `ON UPDATE` keys to their table; this replaces D11 of `archive/sqlserver-dialect/`. Reason: SQL Server 2022 answers so in every case of `sqlserver-on-database.test.ts`, and the Issues panel listed keys it takes.
- D5 (2026-12-24, part 1): the image is `mcr.microsoft.com/mssql/server:2022-latest`, the Developer edition. Reason: the other databases follow their version's newest patch too, and this edition is free for tests.
- D7 (2026-12-24, part 2): an enum is `string(name, 255)` with a check as a statement, not Blueprint's `enum()`. Reason: Laravel does not escape the values it writes into SQL Server's check, and the SQL export writes the same type.
- D8 (2026-12-24, part 2): schemas, and their comments, are made only where they are missing. Reason: a rollback leaves the schemas, so migrating again would fail on `CREATE SCHEMA`.
- D9 (2026-12-24, part 3): a draft for SQL Server leaves out a key's actions when they would reach a table a second time, and says so. Reason: SQL Server refuses the migration (error 1785), and the key itself can stay; the check is the Issues panel's own (`cascade-tree.ts`).
- D10 (2026-12-24, part 3): a unique key over columns that may be empty stays in the draft, with a comment that it takes empty values as equal. Reason: Laravel makes no filtered index, and without the key the column would take anything twice.
- D11 (2026-12-24, adviser): a type name that PostgreSQL reads only in quotes keeps the quotes in the diagram (`"Name"`, `sales."Name"`). Reason: `Citext` typed in the app is `citext` to PostgreSQL, so capitals alone do not say that a name needs quotes, and a new field in the file format would be read-only for older apps.
- D12 (2026-12-24, part 4): `"char"`, `"position"` and the other words PostgreSQL's grammar reads its own way as a type keep their quotes too, not only names with capitals. Reason: `"char"` is another type than `char`, and `position` is none.
- D13 (2026-12-24, part 4): an imported enum that differs from one of the diagram only by case is still that one (IM-11.2), unless the import has both. Reason: the criterion stays, and `"Mood"` beside `mood` no longer become one enum.

## Handoff

- Done: parts 1 to 4. Pull request #982 has its description and is marked ready once the checks pass.
- Checks: every check on `b652da02` (part 4) passed, `sql (SQL Server 2022)` and both PostgreSQL jobs with them. Develop with links and tools (#975) is merged in after it: its test in `sql_format/tests.rs` counts the SQL fixtures, 26 now, which no conflict would have shown.
- What part 4 changed: a type name in quotes that PostgreSQL reads as another type without them keeps them from import to export (`"Name"`, `sales."Name"`, `"char"`), in both cores; `public.` is left out as before. Enums are found by their exact name. DBML reads a type with quotes of its own whole (`type_text.rs`), and so does the type field (`column-type-text.ts`).
- New: `ts-core/postgresql-names.ts` (twin of `postgresql_names.rs`), the SQL fixture `quoted-types/postgresql.sql` (26 SQL fixtures now) and `import/quoted-type-names.test.ts`, which compares every column's type after export and import, AdventureWorks' 456 with them. In CI's `sql` job the exports of that fixture and of AdventureWorks run on PostgreSQL, after their domains (and the extensions their defaults call) are made.
- Sizes (gzip, budgets not raised): `export.wasm` 243,673 of 250,360, `import.wasm` 730,940 of 820,000, `core.wasm` 366,017 of 400,000.
- Golden files that changed, for the fault #461: AdventureWorks for PostgreSQL in `sql-import/` and `export/sql-import/`, only its six domain names. `laravel-columns.json` and `blueprint-columns.json` have two new cases.
- Criteria tested, for the adviser to tick: DB-15.7 (part 1), EX-03.4 (part 2), EX-04.4 (part 3).
- For the adviser: make `sql (SQL Server 2022)` a required check at the merge, not before (`bun scripts/ci/sync-required-checks.ts 982 --apply`): other open pull requests do not have the job yet. The pull request fixes #461.
- CHANGELOG: this task has two lines at the end of Added and three at the end of Fixed, all under Unreleased. SQL Server was in 0.1.0-beta.1, so they must stay there when develop with the beta's dated section is merged in.
- Local checks: without the built WebAssembly modules, `svelte-check` and the tests that load them fail on the laptop; CI builds them.
- Decisions: D1 to D13.
- Files: `postgresql-names.ts`, `import/sql/column-definition.ts`, `sql-schema-builder.ts`, `operations/paste-operations.ts` and their twins in `crates/dbtablesketch-core/src/`; `dbml/type_text.rs`, `column-type-text.ts`, `sql-on-databases.test.ts`, `CHANGELOG.md`.
- Left: nothing after this part.
- Open questions: none.
