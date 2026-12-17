# canvas-budget-2000 The 2,000-table pan budgets at 15% zoom (#694)

#694: the `performance` job fails most first attempts on every branch and on `develop`, almost always on the two PF-01.5 scenarios at 2,000 tables at 15% zoom (the lasso then pan, and the presentation pan): main-thread tasks of 51 to 80 ms against the 50 ms budget and up to about 25% dropped frames against 20%, passing on a re-run with no code change. The canvas-speed-margin plan (`docs/plans/archive/canvas-speed-margin/`, findings M5 to M8) measured what is left (the paint and per-frame layer update of the 450 to 900 tables drawn at 15%) and found no further fix; it left three options for the owner. The owner chose on 2026-12-17: widen only the 2,000-table budgets at 15% zoom, with the measurements as the reason. Every other budget stays as it is.

PF-01.4 and PF-01.5 in `docs/plans/acceptance/07-platform.md` were reworded in this plan's first commit to name the exception; their tests keep covering them, so they stay ticked.

The work is one part. Run it in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue canvas-budget-2000 part N from docs/plans/tasks/canvas-budget-2000/README.md.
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
| Worktree | `worktrees/canvas-budget-2000` (the only feature worktree) | 2026-12-17 |
| Branch | `fix/canvas-budget-2000` from `origin/develop` at `3e44fced`; each part pulls it first | 2026-12-17 |
| Commits | `<type>:[#694] summary` | 2026-12-17 |
| Pull request | #824 (draft; part 2 marks it ready) | 2026-12-17 |
| CI | every part | 2026-12-17 |
| Issues | #694; part sub-issues #823 and #825 (label `part`) | 2026-12-18 |
| Criteria | PF-01.4, PF-01.5, PF-03.1 (reworded, still ticked; no new criterion) | 2026-12-18 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `fix/canvas-budget-2000`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-03.1, RL-09.2, WS-02.3, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and `rust (macos-latest)` waiting for a runner until it is cancelled. Stop pushing commits that change only this README to dodge a flake; say so in Handoff.
- Never close or edit the part issue; the adviser closes it once it has checked the part.
- The budget changes only for 2,000 tables at 15% zoom, and only from numbers measured on CI (D1). No canvas code changes; no other budget changes. Never run Playwright locally.
- No user-visible change: no CHANGELOG line. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/canvas-budget-2000/`.

## Shared result files

- `performance-budgets.json` and its `$comment`, `scripts/performance-budgets.test.ts`.
- `apps/web/tests/performance/canvas-speed.spec.ts` (how a scenario's budget is read).
- `docs/plans/tasks/canvas-budget-2000/measurements.md` (the CI numbers the budget comes from).

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-measure-and-set.md` | opus | #823 | The worst 2,000-table 15% and 35% numbers from recent CI runs in `measurements.md`, per-zoom budgets for 2,000 tables at 15% and 35% in `performance-budgets.json` read by `canvas-speed.spec.ts`, every other canvas budget unchanged (PF-01.4, PF-01.5) |
| 2 | `part-02-import-budget.md` | opus | #825 | The worst 1 MB import times from the same CI runs in `measurements.md`, the `import.milliseconds` budget set by D1's rule (D3), the import test's title and comments following it, and the pull request ready (PF-03.1) |

## Status

- [x] Plan drafted 2026-12-17.
- [x] Part 1 Measure and set (PF-01.4, PF-01.5), 2026-12-18: 2,000 tables at 15% 110 ms and 25%, at 35% 80 ms (D1, D2); CI green on 3cd5708b, `performance` on its first attempt.
- [ ] Part 2 Import budget (PF-03.1)

## Decisions

- D1 (2026-12-17, the owner's choice on #694, budget rule by the adviser): the new budgets for 2,000 tables at 15% are the worst longest task and the worst dropped-frame share measured on CI for those scenarios over the last 30 or more `performance` runs that measured them, passing and failing attempts alike, each plus about 10% and rounded up (tasks to the next 5 ms, shares to the next whole percent). They apply to every 2,000-table scenario at 15% (PF-01.4's pan and both PF-01.5 scenarios), so one budget holds per table count and zoom. Reason: the runners' spread is the cause (#694's runs, M5 to M8), and a budget from the worst measured case stops the re-runs while still failing on a real slowdown beyond it.
- D2 (2026-12-18, the owner's answer to part 1's question): 2,000 tables at 35% gets its own long-task budget by D1's rule too (80 ms from part 1's measurements; its dropped-frame share stays 0.2, since it never missed it). Part 1 adds it beside 15% and does not mark the pull request ready.
- D3 (2026-12-18, the owner's answer): the 1 MB import's time budget (`import.milliseconds`, PF-03.1) is set by D1's rule from the same CI runs (worst time measured, passing and failing attempts alike, plus about 10%, rounded up to the next 50 ms), in part 2. The import's long-task rule (no main-thread task over 50 ms, CR-02.2, CR-04.9) stays; if the import also misses that often, part 2 stops and asks. PF-03.1 is reworded to read the budget from the budgets file.

## Handoff

- Done: part 1, steps 1 to 6. `measurements.md` holds the numbers from 172 measured `performance` job attempts in 119 CI runs (2026-12-16 09:36 to 2026-12-17 17:09 UTC, each attempt's own log through the jobs API; `gh run view --job --log` returns the run's latest attempt for every attempt and was not used). Budgets set in `performance-budgets.json`, `canvas.budgetsByTableCountAndZoom["2000"]`: `"0.15"` 110 ms and 0.25 (D1: worst 96 ms and 22.4%), `"0.35"` 80 ms and 0.2 (D2: worst 70 ms), with the `$comment` line. `canvas-speed.spec.ts` reads them through `budgetFor(tableCount, zoom)` per zoom and names the missed zoom's budgets in the failure; `test("PF-01.4 only the 2,000-table pans at 15% and 35% zoom have their own, wider budgets (#694)")` passes, with `bun run check` and `bun test scripts`. One change outside the Code section: the `PanBudget` type and the new field are in `canvas-speed-pages.ts`, where `CanvasBudgets` lives. In the window, these budgets cut the job attempts failing on a canvas budget from 44 to 1 (a 56 ms task at 500 tables, 35%).
- CI: on 3cd5708b (15% and 35%) all 55 check runs passed on the first attempt, CodeQL included; `performance` passed on its first attempt with no task over 50 ms in any 2,000-table scenario at 15% or 35%. On 7dd942c9 (15% only) `performance` also passed first time (a 52 ms task at 15%, within the new budget); `e2e (app 3/3)` needed one re-run of the known RL-09.2 flake. This README-only commit's CI is read by the adviser.
- Left: part 2 (D3, the import budget; PF-03.1 failed 29 of the 119 first attempts in the window), which writes the pull request description and marks it ready.
- Decisions: D2 applied as written.
- Files: `measurements.md`, `performance-budgets.json`, `scripts/performance-budgets.test.ts`, `apps/web/tests/performance/canvas-speed.spec.ts`, `apps/web/tests/performance/canvas-speed-pages.ts`, this README. Scratch scripts and logs, including every job attempt's own log (part 2 can read the import lines from them), in `~/prefetch/dbtablesketch/canvas-budget-2000/` (`logs/<job id>.log`, `measured-jobs.json`, `scripts/`).
- Open questions: none.
