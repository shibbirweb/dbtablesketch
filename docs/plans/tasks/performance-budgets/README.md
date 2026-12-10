# performance-budgets Performance budgets in CI: import time and bundle size (PF-03)

Delivers PF-03.1 and PF-03.2, Phase 1 criteria with no full test: CI measures the import time of a 1 MB SQL file (under 1 s), the auto layout of 200 tables (under 500 ms) and the app's JavaScript bundle size, and fails when a budget is exceeded; every budget lives in one config file. Auto layout is already measured (`apps/web/tests/performance/auto-layout-speed.spec.ts`, a test named PF-03.1) and `performance-budgets.json` already holds the canvas, auto layout and import budgets; the import test (`import-speed.spec.ts`, CR-02.2) measures long tasks, not the total time, and no bundle size is measured. Independent of the `schema-issues` and `hosted-database-dumps` tasks running beside it (owner, 2026-12-11). Not in this plan: WASM size budgets (Phase 1b), the canvas budgets (PF-01, done).

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue performance-budgets part N from docs/plans/tasks/performance-budgets/README.md.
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
| Worktree | `worktrees/performance-budgets` (runs beside `schema-issues` and `hosted-database-dumps`; independent, owner 2026-12-11) | 2026-12-11 |
| Branch | `feat/performance-budgets` from `origin/develop` at `525debd`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#258] summary` (PF-03 is #258) | 2026-12-11 |
| Pull request | #557 (draft; part 3 marks it ready) | 2026-12-11 |
| CI | every part (the performance job runs on changes to the canvas, the core and the performance tests, `scripts/ci/changes.ts` `canvasPatterns`) | 2026-12-11 |
| Issues | #258; part sub-issues #553 to #555 (label `part`) under #258, in the Parts table | 2026-12-11 |
| Criteria | PF-03.1 and PF-03.2 in `docs/plans/acceptance/07-platform.md` | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/performance-budgets`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Every budget number lives in `performance-budgets.json` and is read from there (PF-03.2); a part never raises a budget to make a test pass: it records the measured numbers in Handoff and stops for the adviser (`Part N blocked`).
- Every CI job still reports on every change (no job-level `if`; no-ops are step conditions) and `bun test scripts/ci/workflow-gates.test.ts` passes. A part that adds or renames a job runs `bun scripts/ci/sync-required-checks.ts <pull request>` (dry run) and writes in Handoff what the adviser must apply; it never runs `--apply`.
- Do not touch `ts-core/validation/`, the Issues panel or `ts-core/import/` (the `schema-issues` and `hosted-database-dumps` tasks change them now); measuring the importer from the performance test is fine.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- Never run Playwright or the performance suite locally; CI runs them (AGENTS.md, Keep the laptop responsive).
- No em-dash characters in any file.

## Shared result files

None: the output is the tests, the script and the budgets file. Handoff carries the measured numbers each part saw on CI.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-import-time.md` | opus | #553 | `import.milliseconds` (1000) in `performance-budgets.json` and a performance test named PF-03.1 that times a 1 MB SQL import from choosing the file to the imported tables in the status bar, measured on CI |
| 2 | `part-02-bundle-size.md` | opus | #554 | A script that measures the built app's JavaScript (the start page's first load and the total, gzip), its budgets in `performance-budgets.json`, a CI step that fails over budget, and tests naming PF-03.1 |
| 3 | `part-03-one-file-and-ready.md` | sonnet | #555 | A test naming PF-03.2 that every performance test and the bundle script read their budgets from `performance-budgets.json`, its `$comment` up to date, every check green, the pull request ready |

The parts run one at a time, in order (all change `performance-budgets.json`).

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Import time (2026-12-11: 826 ms on CI, budget 1000 ms)
- [ ] Part 2 Bundle size
- [ ] Part 3 One file and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/performance-budgets`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): parts 1 and 2 run on Opus, part 3 on Sonnet. Reason: timing an import in the browser and deciding what the bundle size counts need judgment; part 3 is a test from listed steps and the release steps.

## Handoff

Each part replaces this section when it ends.

- Done: part 1. `performance-budgets.json` has `import.milliseconds` 1000 and its `$comment` says what it times. `apps/web/tests/performance/import-speed.spec.ts` has a second test, `PF-03.1 importing a 1 MB SQL file takes under 1000 ms` (its own attempts loop, a fresh context per attempt, stops at the first within budget, prints and attaches every attempt). `importOnce` now returns `ImportMeasurement` (`longTasks`, `countsMilliseconds`, `applyMilliseconds`, `importMilliseconds`); the CR-02.2 test is unchanged apart from reading `.longTasks`. Timing is in the page clock: `recordEventTime` puts a once listener on the file input (`[data-import-file-input]`, change) and the Import button (click) and keeps the time on `window.eventTimes` (read by `readEventTime`), and `timeWhenTextShows` is a `waitForFunction` polled every frame that returns `performance.now()` when the counts, then the status bar, show the expected text. Two names were added beside the Code section's `importMilliseconds`: `countsMilliseconds` and `applyMilliseconds`, so the log shows where the time goes.
- Measured on CI (commit `cf4a947`, run 48631473501, `ubuntu` runner): 1049883 bytes, 673 tables, imported in 826 ms on the first attempt (counts 187 ms, apply 639 ms); CR-02.2 still 0 long tasks. The `performance` job took 2 min 56 s (8 tests, 1.9 min in Playwright), well under 4 minutes. The margin is about 170 ms, mostly in apply (the editor taking in 673 tables); if it turns flaky, the second attempt is there, and the apply span is where to look.
- Fixed on the way: the first push (`6d79e3e`) kept the event times on the elements; the dialog had closed by the time the Import button's time was read, so `locator.evaluate` waited until the test timeout. `cf4a947` keeps them on the window.
- Left: part 2 (bundle size), then part 3.
- Decisions: D1 to D2; none new.
- Files: `performance-budgets.json`, `apps/web/tests/performance/import-speed.spec.ts`, this README.
- Open questions: none.
