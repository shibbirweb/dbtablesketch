# Keep panning groups and notes after a lasso within the speed budgets

Issue: #256 (PF-01). Criteria: PF-01.5 (and PF-01.4 must stay green).
Worktree: worktrees/groups-pan-speed.
Branch: fix/groups-pan-speed-1 (one branch for every part; part 1 named it
before the one-branch rule). Pull request title: `fix:[#256] keep panning
groups and notes after a lasso within the speed budgets`, opened (or, if
part 1 opened one, marked ready) by the last part.
Commits: `fix:[#256] summary` (`docs:[#256] ...` for a part that only
changes this file). E2E_PORT: 4191.

Rules for every part: never change `apps/web/performance-budgets.json`, the
scenarios in `apps/web/tests/performance/canvas-speed.spec.ts` (table
counts, groups, notes, zooms) or the measuring code to make a check pass;
if a budget cannot be held, write the numbers in Handoff as a question.
The canvas looks and behaves exactly as now, and the design preview
(`/d/online-shop`) is not changed. Run one performance file at a time:
`cd apps/web && CANVAS_CPU_SLOWDOWN=4 bun run test:performance -g "PF-01.5" 2>&1 | grep -E "tables at|passed|failed"`
(drop the slowdown for CI-like numbers).

## Part 1: find what runs on every pan frame

Status: Open

Read: `apps/web/tests/performance/canvas-speed.spec.ts` lines 1-60 and
190-340 (how PF-01.4 and PF-01.5 drive the canvas);
`docs/plans/11-ui-architecture.md` from "## Performance rules" (about 40
lines). Then only the code the trace points at, likely in
`apps/web/src/lib/features/canvas/` (`canvas-view.svelte`,
`canvas-state.svelte.ts`, `flow-elements.ts`, `nodes/`) and
`apps/web/src/lib/features/canvas-ui/` (`group-region.svelte`,
`sticky-note.svelte`, `selection-overlays.svelte`, `lasso.ts`).
Do: run PF-01.5 with `CANVAS_CPU_SLOWDOWN=4` three times and record the
numbers at 500 and 2,000 tables (35% and 15% matter most). Find what work
runs during the pan after the lasso and grows with the drawn groups, notes
or selected tables: a Chromium performance trace of that pan (Playwright
`page.context().tracing` or CDP `Tracing`, in a throwaway script outside
the repository), or temporary `performance.mark` counters in suspected
`$effect`s and derived values (removed before committing). Candidates:
group regions recomputed per viewport change, the selected tables' group
areas or toolbars, note nodes, the palette toggle kept the same size on
screen (it depends on zoom, not on pan), the Tables list or Inspector
reacting to the viewport, Svelte Flow node updates of selected nodes.
Compare with PF-01.4 (no selection, no groups).
Tests: none beyond the measurements; `bun run check` if anything but this
file changed (nothing should).
Done when: Handoff names the cause with file and line, says how it scales
(per group, note or selected table, per frame), proposes the fix in a few
lines, and holds the before numbers of 3 runs. Commit only this file.

## Part 2: fix the per-frame work

Status: Open

Read: Handoff, then the files it names.
Do: change the code so a pan frame does work proportional to what changed
(the viewport transform and the objects entering or leaving the view),
never to every group, note or selected table. Add a unit test named
`test("PF-01.5 ...")` if the fix has testable logic (for example a pure
function that decides what to recompute). CHANGELOG.md under Unreleased,
Fixed: smoother panning of large diagrams with groups and notes.
Tests: `cd apps/web && bunx --bun vitest run --reporter=dot 2>&1 | tail -15`;
`bun run check`; the pixel and behavior tests
(`cd apps/web && E2E_PORT=4191 bunx playwright test tests/e2e/design-parity.spec.ts tests/e2e/canvas-behavior.spec.ts --workers=2 --reporter=dot 2>&1 | tail -20`);
then PF-01.4 and PF-01.5 with `CANVAS_CPU_SLOWDOWN=4`, three runs.
Done when: with the 4x slowdown, PF-01.5 at 500 and 2,000 tables has no
long task at any zoom and stays well under the dropped-frame budgets
(10% at 500, 20% at 2,000) in 3 runs in a row; PF-01.4 is no worse; the
numbers before and after are in Handoff.

## Part 3: check the related scenarios

Status: Open

Read: Handoff, then the fix from part 2.
Do: with the 4x slowdown, measure a pan at 500 and 2,000 tables, 35% and
15%, with: one group selected, one note selected, Select all at 2,000, and
a group's toolbar open, using a throwaway script outside the repository
(copy the helpers from canvas-speed.spec.ts; do not add scenarios to it).
If one breaks the budgets for the same cause, fix it the same way with its
tests as in part 2; otherwise change only this file.
Tests: as in part 2 if code changed. Then, as the last part, before the
pull request: `bun run check`, `bun run test`, `bun scripts/acceptance.ts`,
`bun scripts/ci/links.ts`, the app's whole Playwright suite
(`cd apps/web && E2E_PORT=4191 bun run test:e2e --workers=2 --reporter=dot 2>&1 | tail -30`)
and `bun run test:performance` twice (no slowdown, the CI numbers).
Done when: Handoff holds the numbers of each scenario and any fix made,
every suite above passes, and the pull request is open.

## Handoff

Not started. Background from the adviser: after #421 (groups and notes)
merged, the required `performance` job failed on develop twice while the
same code passed on the pull request's run.
- PR #421 head e6bb73e: PF-01.5 had 0 long tasks at 500 and 2,000 tables,
  at most 3.7% dropped.
- develop a1702a9 (run 46951493223): PF-01.5 at 35%: 500 tables 17.1%
  dropped, 2 long tasks up to 50 ms; 2,000 tables 20.6%, 4 up to 52 ms;
  15%: 11.9%, one 52 ms. PF-01.4 at 2,000 and 15%: one 57 ms task.
- develop a52a7d2 (run 46955302103): PF-01.5 at 35%: 500 tables 45.1%
  dropped, 17 long tasks up to 84 ms; 2,000 tables 43.2%, 16 up to 89 ms;
  15%: 44.1%, 13 up to 93 ms. The lasso frame stayed at 17 ms. PF-01.4
  passed (2,000 at 15%: 12.3% dropped, no long task; 0.5% on the PR's run).
The runners were slower on develop, but the long tasks come throughout the
pan, so something runs per pan frame and grows with groups, notes or the
selection.

## Log

- 2026-12-03 Adviser: task file written, split into 3 parts.
