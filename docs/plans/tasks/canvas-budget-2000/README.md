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
| Pull request | opened by the adviser as a draft with the plan; part 1 marks it ready | 2026-12-17 |
| CI | every part | 2026-12-17 |
| Issues | #694; part sub-issue #823 (label `part`) | 2026-12-17 |
| Criteria | PF-01.4, PF-01.5 (reworded, still ticked; no new criterion) | 2026-12-17 |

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
| 1 | `part-01-measure-and-set.md` | opus | #823 | The worst 2,000-table 15% numbers from recent CI runs in `measurements.md`, a per-zoom budget for 2,000 tables at 15% in `performance-budgets.json` read by `canvas-speed.spec.ts`, every other budget unchanged, and the pull request ready (PF-01.4, PF-01.5) |

## Status

- [x] Plan drafted 2026-12-17.
- [ ] Part 1 Measure and set (PF-01.4, PF-01.5)

## Decisions

- D1 (2026-12-17, the owner's choice on #694, budget rule by the adviser): the new budgets for 2,000 tables at 15% are the worst longest task and the worst dropped-frame share measured on CI for those scenarios over the last 30 or more `performance` runs that measured them, passing and failing attempts alike, each plus about 10% and rounded up (tasks to the next 5 ms, shares to the next whole percent). They apply to every 2,000-table scenario at 15% (PF-01.4's pan and both PF-01.5 scenarios), so one budget holds per table count and zoom. Reason: the runners' spread is the cause (#694's runs, M5 to M8), and a budget from the worst measured case stops the re-runs while still failing on a real slowdown beyond it.

## Handoff

- Done: the plan, the part issue #823, the branch and the worktree; PF-01.4 and PF-01.5 reworded.
- Left: part 1.
- Decisions: D1 (the adviser, with the plan).
- Files: this plan folder, `docs/plans/acceptance/07-platform.md`.
- Open questions: none.
