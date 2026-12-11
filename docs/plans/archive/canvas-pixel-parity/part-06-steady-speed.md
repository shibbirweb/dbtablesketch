# Part 6: Steady speed at 2,000 tables

## Goal

PF-01.4 and PF-01.5 at 2,000 tables and 15% pass on every CI run, with no task over 50 ms: find what makes the 53 to 100 ms tasks in the lasso and presenting scenarios and remove it in the canvas, never raising a budget; then every check green and the pull request ready.

## Read first

- `README.md` (rules, decisions D8) and the Handoff.
- `performance-budgets.json` (the `canvas` block and its `$comment`).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) The required `performance` job failed 5 times on `0d768a0`, a commit that changed only test titles and docs; `67afc5a` (the same app) passed. Attempts 4 and 5 failed only PF-01.5 at 2,000 tables at 15% (`canvas-speed.spec.ts:73` lasso then pan, `:79` presenting), each with 1 or 2 long tasks of 53 to 100 ms while the dropped frames stayed within budget (9 to 14% against 20%). On the green run the same scenarios had 0 long tasks and the same frame rates. `develop` missed PF-01.4 and PF-01.5 at 2,000 tables twice after #591 and passed on re-run. So the frame rate is fine; a rare single task over 50 ms decides the result.
- (2026-12-11, adviser) The measurement: `apps/web/tests/performance/canvas-speed.spec.ts` (each zoom measured up to `attemptsPerScenario` 2 times, fresh context each time) and `canvas-speed-pages.ts` (`installFrameRecorder` observes `longtask` entries, which carry no script attribution; `lassoThenPan`, `panInASquare`, `measurePan`, `describeFrameReport`). Budgets in `performance-budgets.json`: `longestTaskMilliseconds` 50, 2,000 tables 20% dropped. At 15% with 2,000 tables the view builds 507 to 829 tables and 478 to 777 lines; below 25% with 500 or more lines built, line ends and labels are left out (D12 of the archived `large-diagram-rendering`, `lineEndsLeftOutFromLinesDrawn`).
- (2026-12-11, adviser) The archived `docs/plans/archive/large-diagram-rendering/` (README Decisions and Handoff, `coverage.md`) records how its part 5 cut the 15% tasks (lasso 3.6% dropped, no long tasks) and which patches exist (`patches/` for `@xyflow/svelte` and `@xyflow/system`). Read its Decisions, not the whole folder.

## Code

Files: `apps/web/tests/performance/canvas-speed-pages.ts` (attribution only), then the canvas code the attribution names (likely `features/canvas/canvas-view.svelte`, `flow-elements.ts`, `state/viewport-state.svelte.ts`, the edge and node components, or a selection or presentation path), and tests for what changes; `coverage.md` (a new row P1 for the speed check).

1. Attribution first, one commit: in `installFrameRecorder` also observe `long-animation-frame` entries (Chromium's Long Animation Frames API; `buffered: false`) and keep, for each frame over 50 ms, its `duration`, `blockingDuration` and its `scripts` (`sourceURL`, `sourceFunctionName`, `invoker`, `duration`, `forcedStyleAndLayoutDuration`); add them to the `FrameReport` and to the JSON the spec attaches, and print the top 3 scripts of the longest frame in `describeFrameReport` when there is one. This changes no budget and no pass rule. Push, let CI run (the speed job runs on this branch), and read the printed lines and the attached JSON (`gh run view --job <id> --log`, `gh run download` for the attachments) on a run with a long task; re-run the job if the first run has none, up to 3 times, and write what you found in Handoff.
2. Fix the cause the attribution shows, in the canvas, the smallest change that removes it: for example work done on every pointer move that belongs in a frame callback, a store update that rebuilds every node or edge, a layout read (forced style and layout), a selection or presentation effect that runs per pan step, or garbage from per-step arrays. Keep what users see the same; the parity shards and every e2e shard stay green. A unit test for the changed logic where it has one.
3. Never raise `longestTaskMilliseconds`, the dropped frame shares or `attemptsPerScenario`, never skip or loosen a scenario, never exclude a measured stroke. A measurement change is allowed only when it measures the same pan more truly (for example, starting the recorder only after the diagram has finished its first draw, if it does not today), and goes in Decisions with its reason.
4. Push and read the `performance` job on 3 runs of the head commit (the first push and two `gh run rerun <run id> --failed` or full re-runs): PF-01.4 and PF-01.5 at 2,000 tables must pass on all 3 with no long task. Write the three runs' 2,000 tables at 15% lines in `coverage.md` P1 Result.
5. Then the end of the plan: every check on the head commit green (29 check runs), CHANGELOG line only if users notice a change (a smoother pan on very large diagrams counts: one line under Changed), `gh pr ready 614`.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/canvas src/lib/state`, `bun run check` (never the performance suite on the laptop).

## Steps

1. `git pull` on `feat/canvas-pixel-parity`.
2. Follow the Code section; write P1 in `coverage.md`.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`test:[#384] ...` for the attribution, `fix:[#384] ...` for the cause), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 614`.

## Done when

- The `performance` job passes on 3 runs of the head commit with no task over 50 ms at 2,000 tables, no budget changed, and `coverage.md` P1 holds the three runs' lines.
- Every check passes on the head commit, and the pull request is ready.

## Review before ending

- `git diff origin/develop -- performance-budgets.json` is empty.
- Tick this part in README Status and rewrite README Handoff.
