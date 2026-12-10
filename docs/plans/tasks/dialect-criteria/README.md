# dialect-criteria The dialect criteria DB-04 to DB-08 checked, finished and tested

Delivers a Phase 1 gap found on 2026-12-10: DB-04 (dialect drives types and parsing), DB-05 (dialect from the URL or the SQL), DB-06 (type catalog), DB-07 (explicit types) and DB-08 (detection hints) have no ticked criterion, although much of them exists: the SQL importer detects the dialect (`detectSqlDialect`, `apps/web/src/lib/core/ts-core/import/sql/sql-importer.ts:50`), the TypeScript core has a type catalog per dialect (`apps/web/src/lib/core/ts-core/type-catalog/`), and the dialect switch (DB-14) is done. This plan checks each criterion against the code first, then fills what is missing and adds tests that name the criteria. Independent of the canvas and CI tasks running beside it (owner, 2026-12-10). Not in this plan: `#ddl=` links (PG-04, Phase 2), the Rust core's catalog.

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue dialect-criteria part N from docs/plans/tasks/dialect-criteria/README.md.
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
| Worktree | `worktrees/dialect-criteria` (runs beside the CI tasks; independent, owner 2026-12-10) | 2026-12-10 |
| Branch | `feat/dialect-criteria` from `origin/develop` at `e11e18a`; every part pulls it first | 2026-12-10 |
| Commits | `<type>:[#N] summary`, `#N` the feature issue of the criterion the commit serves: DB-04 #53, DB-05 #54, DB-06 #55, DB-08 #56, DB-07 #57 | 2026-12-10 |
| Pull request | #540 (draft; part 3 marks it ready) | 2026-12-10 |
| CI | every part | 2026-12-10 |
| Issues | #53 to #57; part sub-issues (label `part`) under #53, in the Parts table | 2026-12-10 |
| Criteria | DB-04.1, DB-05.1, DB-05.2, DB-06.1, DB-06.2, DB-07.1, DB-08.1 in `docs/plans/acceptance/01-canvas-editor.md` (lines 432 to 463) | 2026-12-10 |

The design preview's dialect switch (`preview-dialects.ts`, `mysql-types.ts` under `features/design-preview/`) is the reference for how the real editor shows dialect types; no part changes the preview.

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/dialect-criteria`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- UI code reaches the core only through `CoreClient` and `CoreSession`; a new dialect rule is a new entry in a registry or table, never a growing `if` chain (AGENTS.md, Architecture).
- Where a criterion and the design preview disagree, the preview wins: write it in `coverage.md` for the adviser, do not change the preview.
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `coverage.md` | part 1 writes, parts 2 and 3 fill Result | One row per criterion: `| Criterion | What it asks | What exists (path:line) | Gap | Planned in | Result |`; Gap `none` when the code already meets it and only a test is missing |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-audit.md` | opus | #537 | `coverage.md`: every DB-04 to DB-08 criterion against the code, with the gaps and which part closes each |
| 2 | `part-02-core-gaps.md` | opus | #538 | The core's gaps closed (catalog, explicit types, detection hints, dialect-driven parsing) with unit tests naming DB-04, DB-06, DB-07, DB-08, DB-05.2 |
| 3 | `part-03-driver-link-and-ready.md` | sonnet | #539 | `/app/?driver=pgsql` and `driver=mysql` start a new diagram of that dialect (unknown: MySQL with a notice), e2e tests for the criteria the UI shows, the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order: 2 and 3 follow part 1's `coverage.md`.

## Status

- [x] Plan drafted 2026-12-10.
- [x] Part 1 Audit (2026-12-10: `coverage.md` with the seven rows, Q1 open for the adviser)
- [x] Part 2 Core gaps (2026-12-10: unit tests for DB-04.1, DB-05.2, DB-06.1, DB-06.2, DB-07.1, DB-08.1; search only catalog types per D4)
- [x] Part 3 Driver link and ready (2026-12-11: `?driver=`, `is_listed` rename, e2e spec, CHANGELOG line)

## Decisions

- D1 (2026-12-10): every part commits and pushes to `feat/dialect-criteria`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-10): parts 1 and 2 run on Opus, part 3 on Sonnet. Reason: the audit and the core's type rules need judgment; part 3 is a URL parameter and tests from listed steps.
- D3 (2026-12-10): the plan starts with an audit, not with code. Reason: much of DB-04 to DB-08 seems built under other features (IM-02, DB-14, CO-03); tests for what exists are cheaper than rebuilding it.
- D4 (2026-12-10, adviser, Q1 of `coverage.md`): catalog types beyond the design preview's PostgreSQL list (and any new MySQL ones) are marked search only (`isListed: false` on `CatalogType`, optional, default listed): the picker shows them only when the typed text matches them, so its unfiltered list, and `design-parity-postgresql-enums.spec.ts`, stay the preview's, while the core knows every built-in type (DB-06.2) and `geometry` and `geography` are found when typed without `unknown_type` (DB-07.1). The preview is not changed. Reason: the preview wins and is never changed without the owner (AGENTS.md); this keeps it as it is. The owner may later ask for the types in the preview's list too.
- D5 (2026-12-10, adviser, part 3's Code section): `?driver=` takes `pgsql` and `postgresql` for PostgreSQL and `mysql` for MySQL, without case; any other value makes a MySQL diagram with a notice. The link wins over reopening the last diagram (PG-08.9), is removed from the address before the diagram is made, and uses "later" instead of "This device" (the folder window needs a click). Part 3 also renames part 2's `isListed` to `is_listed`, since every other multi-word protocol field is snake case. Reason: the criterion names `pgsql` and `mysql`; `postgresql` is the dialect's own name; the owner may change the list.

## Handoff

Each part replaces this section when it ends.

- Done: part 3. `?driver=` (`features/diagrams/driver-link.ts`, handled in `routes/+page.svelte` before reopen-last, parameter removed with `replaceState`, `goto` with `replaceState`, unknown value gives a MySQL diagram and the `driverLink.unknownDriver` toast), `isListed` renamed `is_listed` everywhere (protocol, core, picker, tests, `09-core-interface.md`), `apps/web/tests/e2e/dialect-criteria.spec.ts` (DB-05.1 x4, DB-04.1, DB-07.1 x2), the CHANGELOG line, `coverage.md` Result for every row.
- Left: nothing in the plan; the adviser checks CI on the head commit, marks the pull request ready if it is not (`gh pr ready 540`), merges, ticks DB-04.1, DB-05.1, DB-05.2, DB-06.1, DB-06.2, DB-07.1, DB-08.1 and folds the plan.
- Decisions: D1 to D5.
- Files: `apps/web/src/lib/features/diagrams/driver-link.ts`, `driver-link.test.ts`, `apps/web/src/routes/+page.svelte`, `apps/web/src/lib/i18n/en.ts`, `apps/web/tests/e2e/dialect-criteria.spec.ts`, `CHANGELOG.md`, `coverage.md`.
- Local checks: `bun run check` passes; core and features vitest pass with fewer workers. `core-worker.test.ts` (CR-02.1, CR-05.2) times out at 30 s on this laptop even alone, not run before the change, so unknown if it is pre-existing. The e2e spec ran in CI only; it passes on `f8f68eb` after two test fixes (a race on adding the first table, the picker keeping `integer[]` for `int[]`). CI on the head commit: every check passed.
- Open questions: none.
