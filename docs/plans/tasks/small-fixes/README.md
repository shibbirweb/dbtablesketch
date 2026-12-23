# small-fixes Small fixes after SQLite and Markdown for AI (#894)

Four faults found while building other tasks: a partial unique index imports as a full unique key, the Issues panel's id key is a `uuid` on SQLite, SE-10.1 times out now and then on the real canvas, and the end-to-end jobs take 6 to 8 minutes.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue small-fixes part N from docs/plans/tasks/small-fixes/README.md.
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
| Worktree | `worktrees/small-fixes` | 2026-12-23 |
| Branch | `fix/small-fixes` from `origin/develop` at `59fd8d4f`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#894] summary` | 2026-12-23 |
| Pull request | #895 (draft; part 3 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #894; part sub-issues #896 to #898 (label `part`) | 2026-12-23 |
| Criteria | none new; IM-05.1, EX-12.5 and SE-10.1 keep their tests | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `fix/small-fixes`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, PG-11.2 (until part 3), an apt 403 while installing Playwright. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/laravel-migrations` (`export/` in both cores). Stay out of it. The laptop has 8 GB of memory: one `cargo` command at a time.
- The design preview is not changed.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/small-fixes/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-partial-unique-indexes.md` | opus | #896 | A unique index with a `WHERE` imports as a plain index, in both cores |
| 2 | `part-02-id-key-on-sqlite.md` | sonnet | #897 | Add an id primary key adds a counting `integer` on SQLite |
| 3 | `part-03-end-to-end-jobs.md` | opus | #898 | SE-10.1 no longer waits for a table that is not drawn, PG-11.2 no longer races the closing dialog, more end-to-end shards, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Partial unique indexes (2026-12-23)
- [x] Part 2 The id key on SQLite (2026-12-23)
- [x] Part 3 The end-to-end jobs (2026-12-23)

## Decisions

- D1 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `fix/small-fixes`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-23, adviser, the owner may change): a partial unique index is imported as a plain index, with a warning. Reason: the diagram has no place for the condition; a full unique key would refuse rows the database takes and draw its link as one to one, while a plain index only promises less.
- D3 (2026-12-23, adviser): only SQLite's id key changes. Reason: the design preview adds a `uuid` on PostgreSQL and MySQL, and it wins until the owner says otherwise (preview-warnings D6); it has no SQLite.

## Handoff

- Done: all three parts. Part 1: a partial unique index imports as a plain index with a warning, in both cores (IM-05.1). Part 2: on SQLite, Add an id primary key adds a counting `integer` (EX-12.5). Part 3: SE-10.1, PG-11.2 and the end-to-end shards.
- The cause of SE-10.1 was not the one the part file expected. The traces of `f9f53804` show both runs spent 26 and 28 seconds on the Shift-click on `products`, and every `boundingBox()` answered at once: Align tops and Equal gaps across keep the three tables in view. The real page opens with the Issues panel, so its canvas is narrower than the preview's, and at 100% the minimap lies over `products`' header (the panel over `reviews` and `payments`). The click went through only when Playwright's scrolling happened to free the header.
- The fix: `uncoverLowerRightTables` in `canvas-behavior-pages.ts` hides the minimap and closes the Issues panel, on both canvases, in the tests that press those tables' headers (also in `selection*.spec.ts` and `screen-reader-names.spec.ts`). Zooming out to fit was not used: the tests stay at 100%. `clickHeader` gives up after 10 seconds and `boxOf` after 5, each naming its locator. On the real canvas SE-10.1 now takes 2 seconds, and SE-06.2 went from 17.2 to 2.6.
- PG-11.2 waits for the dialog to close after the second Save.
- Shards: `app` 5 and `parity` 3 (`ci.yml`, `AGENTS.md`). Three runs of `ffe63193`: SE-10.1 and PG-11.2 passed in each with no retry. The jobs took 4 to 5.8 minutes. The longest is `app 1/5` (5.8, 5.9 and 5.1): `canvas-behavior.spec.ts` gives it 171 of its 193 tests, and `axe-every-screen.spec.ts` most of the rest.
- Left: for the adviser, `bun scripts/ci/sync-required-checks.ts 895 --apply` before the merge (the shard names changed), and `docs/plans/12-phase-0.md` still says five shards (lines 176 and 347), outside this part's files. In the re-runs no runner took `rust (macos-latest)`; it passed in the first run.
- Files: part 3 changed `apps/web/tests/e2e/` (the two helper files `canvas-behavior-pages.ts` and `design-parity-pages.ts`, and five spec files), `.github/workflows/ci.yml` and `AGENTS.md`.
- Decisions: D1 to D3, none new.
- Open questions: for the owner, not blocking: on MySQL the id key is a `uuid` too, a type MySQL does not have, on both canvases.
