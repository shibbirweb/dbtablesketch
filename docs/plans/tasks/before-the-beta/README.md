# before-the-beta Repairs before the 0.3.0 beta (#1050)

Writing the user docs brought up faults that people who try the beta would meet first (#1050).

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue before-the-beta part N from docs/plans/tasks/before-the-beta/README.md.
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
| Worktree | `worktrees/before-the-beta` | 2026-12-25 |
| Branch | `feat/before-the-beta` from `origin/develop` at `fb5fbfce`; each part pulls it first | 2026-12-25 |
| Commits | `<type>:[#1050] summary` | 2026-12-25 |
| Pull request | #1078 (draft; part 4 marks it ready) | 2026-12-25 |
| CI | every part | 2026-12-25 |
| Issues | #1050; part sub-issues #1074 to #1077 (label `part`) | 2026-12-25 |
| Criteria | none new: each fault gets a test under the criterion of its feature (IM-07, IM-13, SV-07, PG-11), and EX-11.2 and EX-11.4 get the tests they lack (tests name them; the adviser ticks them at the fold) | 2026-12-25 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/before-the-beta`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1050] merge develop into feat/before-the-beta"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/before-the-beta/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Each repair starts with a test that fails for the reason the issue names. When it does not fail, write that in Handoff and leave the code alone.
- The page in `docs/wiki/` that describes a fault changes in the same part.
- `core.wasm`, `import.wasm` and the server's size are measured and written in Handoff.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-import.md` | opus | #1074 | Partitioned tables, INCLUDE columns and DBML groups |
| 2 | `part-02-postgresql-over-tls.md` | opus | #1075 | The server connects to a database that requires TLS |
| 3 | `part-03-typing-in-large-code.md` | opus | #1076 | The first typing in a text of 2,000 tables without a freeze (CM-03.6) |
| 4 | `part-04-files-and-shortcuts.md` | opus | #1077 | The notices about linked files, New window over plain HTTP, the list of shortcuts, EX-11.2, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-25.
- [x] Part 1 Import
- [ ] Part 2 PostgreSQL over TLS
- [ ] Part 3 Typing in large code
- [ ] Part 4 Files and shortcuts

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/before-the-beta`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): partitions are not kept in the model: the table comes in and the log says that its partitions were left out. Reason: a diagram has no place for them, and losing the table is the fault.
- D3 (2026-12-25, part 1): the groups of a DBML text clash, its enums do not: they go on joining the ones with their names. Keep both therefore renames the groups before the paste (`with_renamed_groups`) and does not set `renames_clashes`, which would rename the enums too. Reason: the plan names groups only.
- D4 (2026-12-25, part 1): the log names the first ten partitions of a table and counts the rest. Reason: a table can have thousands.

## Handoff

- Done: part 1.
  - MySQL and MariaDB tables with `PARTITION BY` come in; `partition_pre_pass.rs` cuts the partitions off for sqlparser only, and the reader names them: `Table readings: its partitions p2024, p2025, p_later are not kept`.
  - `INCLUDE (...)` of PostgreSQL and SQL Server, on an index and on a key: `Index orders_pkey: INCLUDE (number) is not kept`.
  - DBML groups are in `conflicting_groups`; Keep both and Override work on them (D3).
  - The TypeScript core reads the same, since the shared fixtures hold both cores to one result.
- Fixtures: `partitioned-tables/mysql.sql` and `mariadb.sql`, real dumps of `mysqldump` 8.4.13 and `mariadb-dump` 12.3.4 made in local containers, so CI's `sql` job has no new step. There are now 28 SQL fixtures. Every new test failed before the change for the reason the issue names. The only logs of older fixtures that changed are the two SQL Server scripts that have an `INCLUDE`, one new line each.
- Tests are under IM-07.1, and the ones for groups under IM-11.2, the criterion on clashing groups (IM-13 is about foreign keys).
- Sizes, gzip, of the budget: `core.wasm` 450,114 of 452,000 bytes, `import.wasm` 757,209 of 820,000, `dbml.wasm` 399,537 of 406,600, `export.wasm` 256,945 of 269,700. `core.wasm` has 1,886 bytes left. The server's image size was not measured here: CI's Docker job checks it against its budget (`scripts/ci/docker-image-size.ts`), so part 2 reads it there.
- CI: open on this part's commit. Part 2 reads its check runs first and fixes what failed there in a commit of its own.
- Checked by the adviser on 2026-12-25: the diff of part 1 was read: partitions cut on tokens, INCLUDE and groups named, SQL enums as before.
- Left: parts 2 to 4.
- For part 2: start from this README and the part's Code section.
- Local machine: `cargo` beside `bun run check` runs out of memory (`tsc` was killed), so run them one after the other.
- Decisions: D1 to D4.
- Files: `crates/dbtablesketch-core/src/import/sql/partition_pre_pass.rs` (new), `sql_parse.rs`, `statement_kinds.rs`, `table_constraint.rs` and `import_requests.rs`; `statement-kinds.ts`, `table-constraint.ts` and `import-requests.ts` in the TypeScript core; `docs/wiki/editor/import.md`, `docs/plans/09-core-interface.md`, `CHANGELOG.md`.
- Open questions: none.
