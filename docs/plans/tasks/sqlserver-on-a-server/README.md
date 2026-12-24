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
- [ ] Part 2 Laravel migrations for SQL Server
- [ ] Part 3 Laravel Blueprint for SQL Server
- [ ] Part 4 Quoted PostgreSQL type names

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/sqlserver-on-a-server`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, owner): SQL Server's container runs in CI only, its license terms accepted there. Reason: the owner's answer to the adviser's question.
- D3 (2026-12-24, adviser): #461 goes with this task. Reason: it is the only bug that keeps SQL import (IM-05) from being accepted, and it touches the same import and export code.

- D6 (2026-12-24, adviser): Laravel reaches SQL Server through `pdo_dblib`, which the runner has, and Microsoft's ODBC driver is not installed. Reason: that driver has license terms of its own, and the owner accepted those of the container only.
- D4 (2026-12-24, part 1): a delete that sets null or the default updates the rows it reaches, so the path goes on only by the `ON UPDATE` keys to their table; this replaces D11 of `archive/sqlserver-dialect/`. Reason: SQL Server 2022 answers so in every case of `sqlserver-on-database.test.ts`, and the Issues panel listed keys it takes.
- D5 (2026-12-24, part 1): the image is `mcr.microsoft.com/mssql/server:2022-latest`, the Developer edition. Reason: the other databases follow their version's newest patch too, and this edition is free for tests.

## Handoff

- Done: part 1. CI's `sql` job runs every SQL Server fixture on SQL Server 2022, plain and twice with every option, and `sqlserver-on-database.test.ts` (new, in the same step) asks the server what it made (DB-15.7) and which cascading keys it refuses (DB-15.8).
- For the adviser: `sql (SQL Server 2022)` is a new check; once it has passed on the pull request, make it a required one (`bun scripts/ci/sync-required-checks.ts 982 --apply`).
- Faults, fixed in both cores: (1) error 8148, one CHECK in a column's definition, so when a column has more, its own checks become table lines and the check of its values stays (`takesOneColumnCheck`, `takes_one_column_check`); of the golden files only `export/sqlserver-hard-cases.json` changed. (2) The rule for cascading keys (D4), in `cascade-tree.ts` and `cascade_tree.rs`; the shared issue fixture did not change.
- What had never run, all taken by the server: the whole script in one transaction over several batches (nothing stays open after it, and a script that fails in the middle leaves no table and no schema); dropping the foreign keys with `STRING_AGG` and `sp_executesql`, also with an empty text on the first run; `SET NOEXEC` around `CREATE SCHEMA`, which passes over it on the second run and keeps the schema's comment; the filtered unique indexes; a foreign key to a nullable `UNIQUE` column; `CREATE SPATIAL INDEX` on `geography`; `sp_addextendedproperty` on a schema, a table, a column, an index and a constraint; `IDENTITY_INSERT`, after which the counter stands at the last row's 1010; `numeric(12) IDENTITY`; `DEFAULT NULL`, kept as `(NULL)`; keys with `DESC`.
- The two open questions: a `SET NULL` key above a `CASCADE` key is not a second path, so the server takes it, and `SET DEFAULT` is the same. A circle over `ON UPDATE` only is refused (error 1785), as the rule said, also when its keys set null.
- The container: `/opt/mssql-tools18/bin/sqlcmd` is right. The matrix has `options` in place of `health`, where this image alone gets its variables. Test files run at the same time, so each `sqlcmd` run has a script file of its own (`database-under-test.ts`).
- Checked by the adviser on 2026-12-24: every check on `701818c9` (part 1) passed, `sql (SQL Server 2022)` with it. The adviser makes it a required check at the merge, not before: other open pull requests do not have the job yet.
- Left: parts 2 to 4. For part 2: the five Laravel steps of the `sql` job have `matrix.database.dialect != 'sqlserver'`; take it off all but the Blueprint step, which part 3 opens. The container's password is in the matrix entry in `ci.yml`, not in a variable of the job. The runner's PHP 8.5 has `pdo_dblib` and no `pdo_sqlsrv` (part 2's facts).
- For part 4: CHANGELOG has two lines of this part at the end of Fixed under Unreleased. SQL Server was in 0.1.0-beta.1, so they must stay under Unreleased when develop with the beta's dated section is merged in.
- Local checks: without the built WebAssembly modules, `svelte-check`, the tests that load them and `bun test scripts` (the design preview builds) fail on the laptop; CI builds them.
- Decisions: D1 to D5.
- Files: `.github/workflows/ci.yml`; in `ts-core/export/` `sqlserver-on-database.test.ts` (new), `database-under-test.ts`, `sql/write-sql.ts`, `sql/sql-dialect.ts` and `sql/sqlserver-dialect.ts`; `ts-core/validation/cascade-tree.ts` and `error-rules.ts`; their twins in `crates/dbtablesketch-core/src/export/sql/` and `src/validation/`.
- Open questions: none.
- Part 2, in work: both cores write Laravel migrations for SQL Server, byte for byte the same; the run on SQL Server in CI is next.
