# Part 1: Measure

## Goal

Measure the real canvas where D11's open point lies: panning 5,000 tables at 15%, 12% and 10% zoom, and 2,000 tables at 10%, in CI's `performance` job, with the PF-01.4 recorder. Write the numbers into `measurements.md` and propose the cut-off zoom and the table count for the rectangles drawing. Nothing is drawn differently yet.

## Read first

- `README.md` (rules, D4, D5) and Handoff (plan start).
- `docs/plans/04-decisions.md`, D11 (SPIKE-01 results and "Drawing below about 12% zoom").
- `apps/web/tests/performance/canvas-speed.spec.ts` (340 lines; read it whole, it is the pattern) and `performance-budgets.json`.

## Known facts

- Checked 2026-12-10 on `976727d`: `canvas-speed.spec.ts` holds the frame recorder (`installFrameRecorder`, `measureRefresh`), the view setup (`saveViewAt`, a 25-column grid of 360 by 220 cells), the pan (`strokeAlong`, `panInASquare`, `lassoThenPan`) and `measurePan(page, tableCount, zoom, withSelection)` (around `:249`), then `checkBudgets` and the PF-01.4 and PF-01.5 tests for 500 and 2,000 tables at the budgets file's `panZooms` (1, 0.35, 0.15).
- `performance-budgets.json` `canvas`: `longestTaskMilliseconds` 50, `droppedFrameShareByTableCount` 500: 0.1 and 2,000: 0.2, `attemptsPerScenario` 2. The performance config runs one worker, a 1600 by 1000 view, 600 s per test (`apps/web/playwright.performance.config.ts`).
- The canvas zooms no lower than 10% (`minimumZoom`, CV-01.2). Detail levels: full from 50%, keys from 25%, compact (name only) below (`apps/web/src/lib/features/canvas/canvas-geometry.ts:18` to `:26`).
- SPIKE-01 (D11): name-only boxes clean down to 15%, failing from 10%; below about 12% with 1,000 to 2,900 boxes in view, 24 to 52 fps with 130 to 310 ms tasks (a spike build, not this canvas).

## Code

- Files:
  - `apps/web/tests/performance/canvas-speed-pages.ts` (new): move out of `canvas-speed.spec.ts`, unchanged, `FrameReport`, `installFrameRecorder`, `measureRefresh`, `cpuSlowdown`, the grid constants, `saveViewAt`, `strokeAlong`, `panInASquare`, `lassoThenPan`, `measurePan` and the budgets reading (`CanvasBudgets`, `budgets`); export what the specs use. `canvas-speed.spec.ts` keeps `checkBudgets` and its tests and imports the rest; its tests and titles do not change.
  - `apps/web/tests/performance/canvas-low-zoom-measure.spec.ts` (new): four tests, one scenario each so each gets its own 600 s: `measures panning 5,000 tables at 15% (report only, D11)`, the same at 12% and 10%, and `measures panning 2,000 tables at 10% (report only, D11)`. Each opens a new context (1600 by 1000), runs `measurePan(page, tableCount, zoom)` once, prints and attaches the same summary line `checkBudgets` prints (factor the line format into a shared `describeFrameReport(report)` in `canvas-speed-pages.ts` and use it in both), and asserts only that the measurement was real (`firstStrokeMoved > 500`, `drawnTables > 10`). The titles name no criterion ID (PF-01.6 is not tested yet). Part 4 replaces this file.
  - `docs/plans/tasks/low-zoom-drawing/measurements.md` (new): a table `| Tables | Zoom | Drawn tables | Dropped | fps | Long tasks | Longest task | Within budget |` with one row per scenario from the CI log (and the PF-01.4 rows at 2,000 tables 15% from the same run, for comparison), the commit and run id, then `Proposed:` the cut-off zoom (the highest zoom that fails, rounded up to a 1% step; at least 10%, at most 15%) and the table count (the lowest count of drawn tables in a failing scenario, rounded down to a hundred), each with one line of reasoning.
- Pattern to copy: `canvas-speed.spec.ts` as it is.
- Reading CI: `gh pr checks <pr>` for the `performance` job, then `gh run view --job <job id> --log | grep "tables at"`; if the job fails on PF-01.4 or PF-01.5 (a known flake at 2,000 tables, D11), re-run it once with `gh run rerun --job <job id>` before treating it as this part's failure.
- Local checks: `bun run check` (types and format of the specs). No Playwright locally.

## Steps

1. `git pull` on `feat/low-zoom-drawing`.
2. Move the helpers and add the measuring spec; `bun run check`; commit (`test:[#256] measure panning 5,000 tables at 15%, 12% and 10%`), push.
3. Wait for the `performance` job on that commit; read its lines; write `measurements.md`.
4. If every 5,000-table scenario is within the budgets (no task over 50 ms and at most 20% dropped frames), write that into `measurements.md`, tick nothing, rewrite Handoff and end with `Part 1 blocked: the canvas is within budgets at 10% with 5,000 tables` (D5).
5. Otherwise tick this part in Status, rewrite Handoff (the proposed cut-off and table count, the budgets keys part 3 adds), commit (`docs:[#256] low zoom measurements`), push.

## Done when

- `measurements.md` holds the four scenarios from one CI run with the run id, and a proposed cut-off zoom and table count (or the D5 stop).
- PF-01.4 and PF-01.5 still pass; CI passes on the head commit.

## Review before ending

- Compare two rows of `measurements.md` with the job log lines.
- Tick this part in README Status and rewrite README Handoff.
