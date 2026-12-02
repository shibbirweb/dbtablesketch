# Progress: lasso speed (PF-01.5 within the long-task budget)

Worktree `worktrees/lasso-speed`, branch `fix/lasso-speed` (from `develop` at
731bed1). Issue: PF-01 #256. Criteria: PF-01.4, PF-01.5, PF-03.2
(`acceptance/07-platform.md`); nothing ticked here, the adviser ticks after the
merge.

**Last updated:** 2026-12-02

## The problem

After #404 merged, the required `performance` job failed on `develop` (run
46890980572, job 143494771428): PF-01.5 at 2,000 tables and 15% had one long
task of 69 ms, 62 ms on the retry (budget: no task over 50 ms). PF-01.4 never
had one.

## The cause

The long task was the lasso's release (`pointerup`), the one task in which the
selection of about 60 tables took effect. Profiled with Chromium traces (CPU
profile, 1x and 2x slowdown, 2,000 tables at 15%, 507 tables and 478 lines
drawn), it ran:
- the canvas build over every object in the render cache (`buildFlowElements`
  for about 1,000 tables and their lines), when only the selection changed
- every Tables list item (2,000, all mounted, the list is not virtualized)
  running its "is it selected" value and its "open the only selected table"
  effect, both reading the whole selection
- every drawn table node (507) running its lasso highlight again when the
  lasso's set was cleared, and the same on every lasso step that changed it
- every drawn line (478) reading `useInternalNode` twice, which depends on the
  whole `nodes` array, so about 950 derived values were marked and read again
  on any node change (also on every pan answer)
- the switch to the Inspector tab in the same task: hiding the 2,000-item list
  (about 12,000 elements; Blink takes 10 to 15 ms at 2x to take them out of
  layout, and the pointer events after `pointerup` force that style pass into
  the same task) and building the several-tables Inspector's 60 rows
Clicking the Pan button (outside the measured window, but just before it) also
rebuilt every node, because each node carried `draggable`.

## Done

- `IdFlags` (`apps/web/src/lib/state/id-flags.svelte.ts`): a flag per id with
  its own signal, made on first read and switched only for the ids that change.
  Built on `createSubscriber`, because Svelte does not track a `$state` made
  inside the reaction that reads it (found when the first version broke the
  lasso highlight and the Tables list's open-on-select in the e2e tests)
- `SelectionState.isSelected` and the new `isOnlySelected` read flags; the
  Tables list item's open-on-select effect reads `isOnlySelected`
- `CanvasState.isInLasso` replaces reading `lassoTableIds` in the three table
  nodes
- `flow-elements.ts`: the per-table and per-line building moved into
  `tableNodeFor` and `relationshipEdgeFor`; `buildFlowElements` returns the
  context it worked out; `updateSelection` builds only the tables whose
  selection changed and the lines touching them (or the line selected before or
  now). `canvas-view.svelte` uses it when nothing but the selection changed and
  no large view is filling in, and swaps the new elements in where they are
  shown (`withReplaced`)
- `draggable` is Svelte Flow's `nodesDraggable` (only stubs set `false`), so
  switching tools builds no node
- `relationship-edge.svelte` reads the end tables' nodes with
  `flow.getInternalNode` when the line's end points move, instead of
  `useInternalNode`
- The left panel switches to the Inspector in a task of its own
  (`setTimeout`, cancelled by a newer selection), and the several-tables
  Inspector is built only while its tab is shown
- Unit test `PF-01.5 a change of selection builds only the tables it changed and
  their lines, as a full build would` (`flow-elements.test.ts`)
- Docs: `11-ui-architecture.md` Performance rules; CHANGELOG (Fixed)

## Numbers

Local machine (Apple silicon) under heavy load from other apps (load average 4
to 15 during this work), so only before and after taken back to back count.
CI's check only sees tasks of 50 ms or more, so the task lengths below come
from Chromium traces without the CPU sampler (little overhead), 2,000 tables at
15%, 1x CPU, a lasso selecting 60 tables.

| Task | Before (develop 731bed1), 3 runs | After, 3 runs |
| --- | --- | --- |
| Lasso release | 76.6, 69.8, 47.3 ms | 47.4, 32.7, 26.6, 49.6, 31.8, 36.1, 30.1, 22.8 ms |
| Inspector tab switch frame | (inside the release) | 15 to 20 ms, its own task |
| Pan button click | 49.5, 58.0, 52.0 ms | 28.9, 26.3, 24.9 ms |
| Longest pan task | 26.6, 25.1, 70.8 ms | 32.0, 26.9, 29.9 ms |

After the fix the release is 23 to 50 ms over 8 runs, median about 32 ms;
the two near 50 ms ran the same script 2.4 times slower than the others
(39 ms against 16 to 27 ms of event handling), which is this machine's load,
not more work. With the CPU profiler on (1x): the release task went from 68 to
87 ms to 20 to 24 ms; at 2x from 116 ms to 46 to 64 ms. What is left in it,
grouped by owner (2 profiled runs): the Svelte runtime updating the
components that changed (60 tables, 70 lines, 60 list items) 9 to 12 ms,
style, layout and DOM 7 to 9 ms, Svelte Flow's visible elements 2 ms, our
selection update 1 ms, the flags under 0.5 ms; the Tables list no longer
shows. CI measured the release at 62 to 69 ms before, about this machine's 1x
before, so it should now be about 25 to 35 ms on CI.

Other scenarios, same traces:
- Select all at 2,000 tables (507 drawn, all selected): before 100 to 125 ms
  then 101 to 112 ms; after 68 to 113 ms, then 42 to 62 ms. Every drawn table
  and line changes, so the work still follows what changed; not a budgeted
  scenario
- A selected group: groups are not selectable on the real canvas yet (the
  groups slice), nothing to measure
- A lasso at 500 tables: PF-01.5 at 500 (below)

`bun run test:performance`, 3 runs in a row (1x, as CI runs it; "longest 0
ms" means no task of 50 ms or more, the only ones the check can see):
- PF-01.5 at 500 and 2,000 tables, every zoom, all 3 runs: no long task;
  dropped frames at 2,000 tables 0.5% to 2.8% (budget 20%), at 500 tables
  0% to 1.4% (budget 10%)
- PF-01.4 at 500 tables, all 3 runs: no long task. PF-01.4 at 2,000 tables:
  no long task in runs 1 and 3; in run 2 it missed at 100% (52 ms, 0 on the
  retry) and 35% (76 ms, 56 ms on the retry) while the machine's load average
  was 5 to 8: panning 20 to 120 tables with nothing selected, which this
  change does not touch (PF-01.4 never had a long task on CI)

## Left

- Commit (after the owner's approval), merge `develop` (98c8a0c), push, open
  the pull request, watch CI's `performance` job

## Decisions

- No change to `performance-budgets.json`, the scenarios, the table counts or
  the measuring code
- The Inspector tab switch is moved, not made smaller: hiding a 12,000-element
  list costs the browser in proportion to the list; virtualizing the Tables
  list (a Performance rule not built yet) would remove that cost and is left
  for its own task
- The design preview is not changed (the shared several-tables Inspector is
  used as it is)

## Checks run locally

- `bun run check`, `bun run test` (web: 194 tests), `bun scripts/acceptance.ts`
  (204 / 334), `bun scripts/ci/links.ts`: all pass
- App Playwright suite (2 workers): 278 passed, 1 failed: "Discard drops the
  recovered changes" timed out at 30 s under load; alone it passed 3 of 3
  (recovery, not touched here). The pixel comparison and the behavior tests on
  both pages pass, with the Inspector switching a task after the selection

## Branch, pull request and CI

- Branch `fix/lasso-speed`: the fix committed (owner's approval,
  2026-12-02); develop (98c8a0c) merged in next, then pushed with a pull
  request into `develop`

## Update log

- 2026-12-02: cause found (release task: full canvas build, 2,000 list items,
  507 lasso highlights, 950 line lookups, the tab switch); fixed with per-id
  flags, a selection-only canvas update, `nodesDraggable`, end-point routing
  and a deferred tab switch; e2e canvas, parity, selection and relationship
  specs pass (126)
- 2026-12-02: 3 runs of `bun run test:performance` (PF-01.5 clean in all),
  5 more release traces (median about 32 ms), the release's remaining work
  grouped by owner; profiling scripts deleted (not part of the pull request)
- 2026-12-02: full local checks pass (one recovery e2e timeout under load,
  passes alone 3 of 3); committed with the owner's approval
- 2026-12-02: develop (98c8a0c, the selection fold) merged in
