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
- [x] Part 2 Import budget (PF-03.1), 2026-12-18: worst 1224 ms over 191 import attempts, `import.milliseconds` 1350 (D3); CI green on a6314758, `performance` on its first attempt (import 1044 ms); pull request ready.

## Decisions

- D1 (2026-12-17, the owner's choice on #694, budget rule by the adviser): the new budgets for 2,000 tables at 15% are the worst longest task and the worst dropped-frame share measured on CI for those scenarios over the last 30 or more `performance` runs that measured them, passing and failing attempts alike, each plus about 10% and rounded up (tasks to the next 5 ms, shares to the next whole percent). They apply to every 2,000-table scenario at 15% (PF-01.4's pan and both PF-01.5 scenarios), so one budget holds per table count and zoom. Reason: the runners' spread is the cause (#694's runs, M5 to M8), and a budget from the worst measured case stops the re-runs while still failing on a real slowdown beyond it.
- D2 (2026-12-18, the owner's answer to part 1's question): 2,000 tables at 35% gets its own long-task budget by D1's rule too (80 ms from part 1's measurements; its dropped-frame share stays 0.2, since it never missed it). Part 1 adds it beside 15% and does not mark the pull request ready.
- D3 (2026-12-18, the owner's answer): the 1 MB import's time budget (`import.milliseconds`, PF-03.1) is set by D1's rule from the same CI runs (worst time measured, passing and failing attempts alike, plus about 10%, rounded up to the next 50 ms), in part 2. The import's long-task rule (no main-thread task over 50 ms, CR-02.2, CR-04.9) stays; if the import also misses that often, part 2 stops and asks. PF-03.1 is reworded to read the budget from the budgets file.

## Handoff

- Done: part 2, steps 1 to 3 and Code 1 to 4. `measurements.md` has `## Import (PF-03.1)`: 122 runs (2026-12-16 09:36 to 2026-12-17 18:42 UTC, part 1's window plus the 4 job attempts measured since), 149 distinct job attempts, 191 import attempts. Total worst 1224 ms, 95th percentile 1168, median 940; counts 685, 655, 511; apply 553, 531, 428. 79 of 191 attempts over 1000 ms; PF-03.1 failed 37 job attempts, 29 of 122 first attempts. The import's long-task check missed once (77 ms, run 49963040512, passed on its retry), so D3 holds. `import.milliseconds` 1000 to 1350 (1224 plus 10% is 1346.4, up to the next 50 ms), with its `$comment` part. `scripts/performance-budgets.test.ts` has `test("PF-03.1 only the 1 MB import's time budget is wider, set from CI measurements (#694)")` (import at least 1000, its long-task budget 50, `autoLayout.milliseconds` 500, the `$comment` names the measurements file); it passes with the other four, and `bun run check` passes. `import-speed.spec.ts`: only its header comment changed ("takes under a second" now reads the budget); its title already read `budget.milliseconds`.
- Finding: 27 of the job attempts in the window are copies (a job that passed is carried into the run's re-run attempt with a new job id and the same log). Part 2 counts them once; part 1's counts include 26 of them (its 172 attempts are 146 distinct), but its worst numbers, and so the 15% and 35% budgets, are the same either way. Noted in `measurements.md`; part 1's tables were left as they are.
- CI: on a6314758 all 55 check runs passed on the first attempt, CodeQL included; `performance` passed on its first attempt (the import in 1044 ms, which the old 1000 ms budget would have failed, and no task over 50 ms). Pull request #824 retitled, its description written (the owner's three choices, the four budgets and where they come from, a plain bullet test plan, no closing keyword) and marked ready. This README-only commit's CI is read by the adviser.
- Left: nothing in the plan; the adviser checks, merges and folds.
- Decisions: D3 applied as written.
- Files: `measurements.md`, `performance-budgets.json`, `scripts/performance-budgets.test.ts`, `apps/web/tests/performance/import-speed.spec.ts`, this README. Scratch: `~/prefetch/dbtablesketch/canvas-budget-2000/scripts/import-times.ts`, `import/` (the newer jobs and `import-times.json`).
- Open questions: none.
