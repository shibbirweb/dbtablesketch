# mariadb-sql-export A MariaDB diagram exports SQL (#638)

Fixes a bug the landing page plan found (Q2 of `docs/plans/archive/landing-page/findings.md`): a diagram in the MariaDB dialect (for example a JSON diagram file with `"dialect": "mariadb"`) offers no SQL export in the real editor. `sqlFormatDialects` in `apps/web/src/lib/features/import-export/editor-written-formats.ts` lists only `mysql` diagrams for the MySQL and MariaDB formats, though the core's MySQL writer (`apps/web/src/lib/core/ts-core/export/sql/mysql-dialect.ts`, `dialects: ["mysql", "mariadb"]`) writes both.

The work is one short part. Run it in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue mariadb-sql-export part N from docs/plans/tasks/mariadb-sql-export/README.md.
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
| Worktree | `worktrees/mariadb-sql-export` (the only feature worktree) | 2026-12-12 |
| Branch | `fix/mariadb-sql-export` from `origin/develop` at `f39deb1`; the part pulls it first | 2026-12-12 |
| Commits | `<type>:[#638] summary` | 2026-12-12 |
| Pull request | #640 (draft; part 1 marks it ready) | 2026-12-12 |
| CI | every part | 2026-12-12 |
| Issues | #638 (the bug); part sub-issue #639 (label `part`) | 2026-12-12 |
| Criteria | EX-01.1 and EX-02.1 in `docs/plans/acceptance/03-import-export.md` (already ticked; the new tests name them) | 2026-12-12 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `fix/mariadb-sql-export`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke; read the commit's own checks (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs`, 29 runs) before writing that CI is green. RL-09.2 and PF-01.5 are known near-flakes: re-run them once (`gh run rerun <run> --failed`).
- Never close or edit the part issue; the adviser closes it once it has checked the part.
- Change only which diagrams may write which SQL format; the SQL the core writes stays as it is. Never run Playwright or the performance suite locally.
- No em-dash characters in any file.

## Shared result files

None: the output is the code and its tests. Handoff carries what the adviser needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-mariadb-diagram-exports-sql.md` | sonnet | #639 | A MariaDB diagram can write the MySQL and MariaDB SQL formats, a test naming EX-01.1, the CHANGELOG line, the pull request ready |

## Status

- [x] Plan drafted 2026-12-12.
- [ ] Part 1 A MariaDB diagram exports SQL

## Decisions

- D1 (2026-12-12): one part on Sonnet. Reason: a two-line data change with exact steps and a unit test, as the `pr-check-dependabot` plan was (#531).
- D2 (2026-12-12, adviser): MySQL and MariaDB diagrams can each write both the MySQL and the MariaDB format (`mysql: ["mysql", "mariadb"]`, `mariadb: ["mysql", "mariadb"]`). Reason: the core writes both from one writer, and today a MySQL diagram already writes MariaDB SQL, so the reverse is the same rule.

## Handoff

- Done: code pushed (not yet checked in CI): `sqlFormatDialects` lets mysql and mariadb diagrams write both SQL formats, EX-01.1 MariaDB test, CHANGELOG line.
- Left: wait for CI on the head commit, tick part 1, write the pull request body, `gh pr ready 640`, then the adviser's checks and merge.
- Decisions: D1, D2.
- Files: `apps/web/src/lib/features/import-export/editor-written-formats.ts`, `editor-export-source.test.ts`, `CHANGELOG.md`.
- Open questions: none.
