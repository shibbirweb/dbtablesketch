# SPIKE-01 canvas spike (#305): progress

Branch `spike/svelte-flow-scale` (from `develop` at c296c25), worktree
`worktrees/canvas-spike`. Throwaway branch, never merged, no pull request.
The adviser takes the findings into D5, D11, `11-ui-architecture.md`,
PF-01.4 and PF-03.

## State

Done (2026-11-30). Every measurement in the plan ran; the results and the
recommendation are below. Nothing is left on the branch.

## Recommendation

- **Keep Svelte Flow (D5), but only behind our culling path.** Svelte Flow
  on its own fails past 500 tables (5,000 tables: 18 s load with a 12 s
  task, 5 to 21 fps when panning in real Chrome). Behind the viewport
  subscription it holds 107 to 120 fps on every pan, drag and lasso in real
  Chrome at 500, 2,000 and 5,000 tables, loads in 1 to 2.5 s and keeps
  about 10 MB of heap. React Flow on its own does better than Svelte Flow
  on its own, but worse than our path (5,000 tables: 9 s load with a 2.7 s
  task, 4 times the heap, 54 fps zoomed out against our 107), so there is
  no case for changing D5.
- **D11 targets hold** with our path in real Chrome: 60 fps at 500 tables
  (118 to 120 on pans, 101 on the full zoom sweep) and far above 30 fps at
  2,000 (111 to 120 on pans, 73 on the zoom sweep).
- **Level-of-detail cut-offs: keep 50% and 25%.** Each level is clean (no
  task over 50 ms in real Chrome, 113 fps or more) down to its cut-off and
  starts to fail one step below it (full at 40%, keys at 20%). Name-only
  boxes are clean down to 15% and fail from 10%.
- **Below about 12% zoom a fourth way of drawing is needed** for big
  diagrams: at 5,000 tables zoomed out to 7% and 5%, 2,000 to 2,900
  name-only boxes give 31 and 24 fps in real Chrome with 195 to 313 ms
  tasks. Suggest drawing tables below about 12% as plain colored
  rectangles on one `<canvas>` (from the light index, like the minimap),
  with Svelte Flow holding no table nodes there. The open D11 point.
- **Rules for the Phase 1 canvas adapter** (proven here, for
  `11-ui-architecture.md`):
  - give every node `width`, `height` and `handles` computed from our own
    geometry (header 34, row 26). Without them every new node mounts once
    to be measured before Svelte Flow can cull it: our path drops from 58
    to 17 fps (2,000 tables, pan at 15%) and to 8 fps with a 665 ms task
    (5,000 tables, zoom sweep)
  - keep `onlyRenderVisibleElements` on. Turning it off and culling only
    with our rectangle (half a screen of margin, 4 times the screen) is
    worse: 32 fps with 258 ms tasks on the 5,000-table zoom sweep
  - reuse node and edge objects when their render data has not changed
    (Svelte Flow keeps a node's measured internals when the object is the
    same); building the arrays takes at most 14 ms at 5,000 tables
  - stubs without `parentId`, groups first with members at relative
    positions, edge ends on the table handle when the column is not drawn,
    `ConnectionMode.Loose` with every handle of type `source`
  - our own lasso over the light index: 0.2 ms per hit test at 5,000
    tables, highlighted through a reactive set in context
- **Core interface:** add `group_id` to table render data (the adapter now
  reads it from the light index). The temporary TypeScript core's
  `viewport.set` grows with the square of the table count (a linear `find`
  per object): 50 to 340 ms round trips at 5,000 tables, so revealed areas
  fill in late on fast pans. The Rust core needs an id map and a spatial
  index; suggest a budget of 16 ms for `viewport.set` at 5,000 tables
  (verify once it exists). WASM does not change frame rate: frames are
  main-thread DOM work, the core runs in the worker.
- **PF-01.4 budgets** (headless Chromium, see Budgets below): scripted pans
  at 500 and 2,000 tables with a dropped-frame share of at most 10% and no
  task over 50 ms. A zoom sweep across levels does not meet "no task over
  50 ms" today (79 to 153 ms); either the fourth drawing level fixes it or
  PF-01.4 scripts pans and zooms within 100% to 25% only.

## Machine and browsers

- Apple M3, 8 GB, 8 cores, macOS 26.4 (25E246); built-in display at 120 Hz
  (measured frame interval 8.3 ms)
- Node 26.13.1 (`.nvmrc`, through the Herd nvm) for Playwright 1.65.1, Bun
  for everything else
- `headless`: Playwright's Chromium headless shell 159.0.8154.6 at 60 Hz
  (16.7 ms), 1280 by 800, device pixel ratio 1
- `headless-no-gpu`: the same with `--disable-gpu` (closest to a CI runner)
- `chrome-headed`: Google Chrome 158.0.8127.38 in a window, 1280 by 800,
  device pixel ratio 2 (the real browser)
- Production build (`vite build`, `vite preview` on port 4174), one test at
  a time, nothing else heavy running

## Setups

- `plain`: Svelte Flow 2.0.3 alone. Every table from `render.get` (full
  detail) into Svelte Flow, `onlyRenderVisibleElements` on, handles measured
  by Svelte Flow
- `culled`: our path. CoreClient and the TypeScript core in a Web Worker,
  `viewport.set` with half a screen of margin every 100 ms during a gesture
  and on move end, stubs, levels of detail at 50% and 25%, precomputed
  handles, groups as parent nodes
- `react`: React Flow 13.0.3 alone, like `plain` (its lasso run uses React
  Flow's own selection box)
- All Svelte setups have the features the plan turns off turned off
  (`deleteKey={null}`, `disableKeyboardA11y`, `selectionOnDrag={false}`,
  `selectionKey={null}`, no MiniMap)

Diagrams (seeded, `generate-spike-diagram.ts`): 500 tables (6,353 columns,
699 relationships, 10 groups, 25 collapsed), 2,000 (25,324 columns, 2,771
relationships, 46 groups, 72 collapsed), 5,000 (63,115 columns, 7,080
relationships, 118 groups, 184 collapsed); 5 to 20 columns per table,
foreign keys mostly to nearby tables, 15% to 6 hub tables, 15% to random
tables.

Gestures (Playwright mouse, about 60 events per second): pan in four
700 px strokes at 100%, 35% and 15%; wheel zoom from 100% to 6% and back;
drag a table header 400 px at 100%; drag a group header at 50%; lasso
(Shift-drag 600 by 380 px) at 20%.

## Results

Frames per second (dropped-frame share, longest task in ms). Real Chrome
runs at 120 Hz, headless at 60 Hz.

### Load (5,000 tables)

| Setup | Real Chrome | Headless | Heap after load |
| --- | --- | --- | --- |
| Svelte Flow alone | 18.4 s, longest task 12.2 s | 19.8 s, 13.0 s | 244 MB |
| React Flow alone | 9.0 s, 2.7 s | 10.3 s, 2.7 s | 40 MB |
| Our path | 2.2 s, 161 ms | 2.5 s, 155 ms | 9.7 MB |

At 500 tables: Svelte Flow alone 3.3 s (790 ms task), React Flow 1.5 s
(251 ms), our path 1.0 s (59 ms). At 2,000: 5.0 s (2.2 s), 3.6 s (888 ms),
1.2 s (79 ms).

### Real Chrome (`chrome-headed`)

| Setup, tables | Pan 100% | Pan 35% | Pan 15% | Zoom 100% to 6% and back | Drag table | Drag group | Lasso |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Svelte Flow alone, 500 | 106 (11%, 0) | 91 (24%, 72) | 38 (69%, 379) | 40 (66%, 502) | 78 (35%, 0) | 118 | 95 |
| Svelte Flow alone, 2,000 | 65 (46%, 203) | 43 (64%, 296) | 16 (86%, 663) | 12 (90%, 1,355) | 79 | 85 | 60 |
| Svelte Flow alone, 5,000 | 21 (83%, 621) | 17 (86%, 628) | 8 (93%, 2,361) | 5 (96%, 4,633) | 9 | 67 | 37 |
| React Flow alone, 500 | 120 (0%, 0) | 120 | 74 (38%, 57) | 79 (34%, 97) | 116 | 119 | 116 |
| React Flow alone, 2,000 | 120 | 118 | 59 (51%, 68) | 62 (48%, 219) | 119 | 120 | 109 |
| React Flow alone, 5,000 | 119 | 111 | 54 (55%, 75) | 62 (48%, 265) | 104 | 119 | 104 |
| Our path, 500 | 120 (0%, 0) | 119 (0%, 0) | 118 (2%, 0) | 101 (16%, 82) | 112 (6%, 0) | 120 | 119 |
| Our path, 2,000 | 120 (0%, 0) | 119 (1%, 0) | 111 (7%, 0) | 73 (39%, 101) | 119 | 120 | 120 |
| Our path, 5,000 | 120 (0%, 0) | 120 (0%, 0) | 107 (11%, 0) | 62 (48%, 140) | 110 (8%, 0) | 119 | 119 |

### Headless (`headless`, GPU on) and GPU off (`headless-no-gpu`)

| Setup, tables | Pan 100% | Pan 35% | Pan 15% | Zoom sweep | Drag table |
| --- | --- | --- | --- | --- | --- |
| Svelte Flow alone, 500 | 58 (4%, 88) / 59 (1%, 0) | 46 (23%, 136) / 52 (14%, 105) | 25 (58%, 465) / 35 (42%, 262) | 35 (42%, 391) / 37 (39%, 350) | 39 / 39 |
| Svelte Flow alone, 2,000 | 46 (23%, 256) / 46 (23%, 260) | 31 (48%, 284) / 33 (44%, 304) | 10 (83%, 865) / 11 (82%, 803) | 15 (75%, 2,011) / 15 (75%, 1,615) | 51 / 50 |
| Svelte Flow alone, 5,000 | 12 (79%, 787) / 14 (77%, 502) | 9 (85%, 1,390) / 11 (81%, 806) | 5 (92%, 3,766) / 7 (88%, 1,955) | 5 (92%, 5,222) / 5 (92%, 4,956) | 5 / 3 |
| React Flow alone, 500 | 59 (0%, 0) / 59 (1%, 50) | 60 / 60 | 52 (12%, 50) / 54 (10%, 0) | 53 (12%, 100) / 54 (10%, 93) | 58 / 59 |
| React Flow alone, 2,000 | 59 / 59 | 60 / 60 | 45 (24%, 61) / 46 (23%, 59) | 46 (24%, 190) / 45 (25%, 213) | 58 / 60 |
| React Flow alone, 5,000 | 59 / 59 | 60 / 60 | 41 (32%, 66) / 43 (27%, 64) | 45 (24%, 219) / 46 (24%, 214) | 53 / 53 |
| Our path, 500 | 59 (1%, 55) / 59 (1%, 65) | 60 (0%, 0) / 60 | 59 (0%, 0) / 60 | 58 (3%, 91) / 58 (3%, 79) | 56 / 56 |
| Our path, 2,000 | 59 (0%, 0) / 59 | 60 / 59 (1%, 0) | 58 (4%, 0) / 50 (16%, 60) | 50 (16%, 115) / 47 (21%, 151) | 59 / 60 |
| Our path, 5,000 | 59 (0%, 0) / 59 | 60 / 60 | 58 (3%, 0) / 57 (4%, 0) | 46 (23%, 153) / 46 (23%, 149) | 55 / 55 |

Turning the GPU off changes little: the cost is main-thread work (script,
style, layout), which CI runners measure too.

### Our path variants (headless)

| Variant, tables | Pan 35% | Pan 15% | Zoom sweep |
| --- | --- | --- | --- |
| As built, 2,000 | 60 (0%, 0) | 58 (4%, 0) | 50 (16%, 115) |
| Svelte Flow culling off (`visible=0`), 2,000 | 58 (3%, 0) | 47 (22%, 83) | 42 (30%, 258) |
| Handles measured (`handles=measured`), 2,000 | 29 (52%, 88) | 17 (71%, 146) | 11 (81%, 369) |
| As built, 5,000 | 60 (0%, 0) | 58 (3%, 0) | 46 (23%, 153) |
| Svelte Flow culling off, 5,000 | 59 (1%, 0) | 44 (26%, 83) | 32 (46%, 258) |
| Handles measured, 5,000 | 29 (50%, 117) | 13 (77%, 219) | 8 (87%, 665) |

### Level-of-detail cut-offs (pan at a fixed zoom, level forced)

Real Chrome (headless in brackets), 5,000 tables; 2,000 tables is the same
within a few fps except where noted.

| Level | 50% | 40% | 30% | 25% | 20% | 15% | 10% | 7% | 5% |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Full | 119, 0 ms (59, 0) | 112, 0 (58, 53) | 96, 58 (54, 90) | 69, 103 (49, 129) | | | | | |
| Keys | 119, 0 (59, 0) | 119, 0 (60, 0) | 118, 0 (58, 63) | 113, 0 (58, 0) | 95, 63 (55, 70) | 51, 159 (42, 207) | | | |
| Compact | | | | 119, 0 (59, 0) | 118, 0 (60, 0) | 100, 0 (58, 0) | 52, 129 (43, 100) | 31, 195 (27, 170) | 24, 313 (20, 305) |

Rendered nodes at those zooms (5,000 tables): 69 at 50%, 173 at 30%, 235
at 25%, 352 at 20%, 568 at 15%, 1,142 at 10%, 1,987 at 7%, 2,929 at 5%.
At 2,000 tables compact holds 65 fps at 5% in real Chrome (1,735 nodes,
134 ms tasks).

### TypeScript core (in Bun, `measure-core-requests.ts`)

| Tables | File | open | index.get | viewport.set 100% | 40% keys | 15% compact | 5% compact |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 500 | 2.0 MB | 77 ms | 1 ms | 1.4 ms | 1.3 ms | 2.3 ms | 2.3 ms |
| 2,000 | 8.1 MB | 66 ms | 13 ms | 8.2 ms | 8.7 ms | 16 ms | 28 ms (1.5 MB of render data) |
| 5,000 | 20.2 MB | 233 ms | 47 ms | 50 ms | 58 ms | 80 ms | 215 ms (3.2 MB) |

In the browser the round trips reach 340 ms at 5,000 tables during a zoom
sweep (requests wait for the one in flight).

## Budgets for PF-01.4 (headless Chromium)

Pairs of runs (same setup and gesture) map headless to real Chrome on this
laptop:
- headless 58 to 60 fps with a dropped-frame share of 4% or less is real
  Chrome 107 to 120 fps
- headless 44 to 50 fps, 16% to 27% dropped, is real Chrome 62 to 73 fps
  (about the 60 fps target)
- headless 20 to 27 fps, 55% to 66% dropped, is real Chrome 24 to 38 fps
  (about the 30 fps target)

Suggested budgets file values (scripted pans at 100%, 35% and 15%, 500 and
2,000 tables, the gesture in `canvas-scale.spec.ts`):
- no main-thread task over 50 ms (our path today: 0 to 65 ms; one 55 to
  65 ms task in a few runs, so allow one retry)
- dropped-frame share at most 10% at 500 tables and at most 20% at 2,000
  (our path today: 0% to 4%, once 16% with the GPU off). These are well
  inside the targets (20% and about 60%) to leave room for slower CI
  runners (verify on a GitHub runner: its CPU is slower than an M3)
- the full zoom sweep is not in PF-01.4 until the drawing below about 12%
  changes; today it is 46 to 58 fps with 79 to 153 ms tasks headless

## What worked

- The viewport subscription with stubs: long lines to off-screen tables
  stay visible, no missing-handle errors in any run (Svelte Flow error 008
  counted: 0)
- Groups as parent nodes with the absolute to relative conversion: 0
  position mismatches between the canvas and the core after every load,
  table drag and group drag; a group drag sends the group and all its
  members (13 objects) at absolute positions with 0 wrong in the core
- The table-handle fallback for columns not drawn (keys, compact,
  collapsed, stubs)
- Collapsed tables as a header-only node type
- Our lasso: Shift-drag on empty canvas kept from Svelte Flow's pan with a
  capture listener; 0.2 ms hit tests over the whole light index; 26 to 28
  tables selected per run, 59 to 60 fps headless, 119 to 120 real
- Precomputed handles and node object reuse

## What did not work, or needs care

- Svelte Flow alone at 2,000 and 5,000 tables (see Results)
- Svelte Flow's `onlyRenderVisibleElements` mounts both ends of every
  visible line (`getLayoutedEdges` in 2.0.3), and mounts every node it has
  not measured (`getNodesInside`: `!node.internals.handleBounds`). React
  Flow 13 does neither: at 100% it drew 5 tables where Svelte Flow alone
  drew 858. Our path avoids most of it (precomputed handles, a small store)
  but stubs still mount
- Svelte Flow alone also loops over every node in its store on every frame
  of a pan (the `visible` derived value)
- Drawing about 1,000 or more name-only boxes (below about 12% at 5,000
  tables) misses the targets
- The headless shell sometimes shows long frame gaps with no long task
  (up to 1.4 s during a table drag in plain mode); compare dropped-frame
  share and long tasks, not single worst frames
- Svelte Flow has a built-in `group` node type with its own styles; the
  spike names ours `table-group` (the UI doc says `group`)
- Edges are drawn under the nodes, so a group's light tint lies over the
  lines inside it (acceptable; check in review)

## Open risks

- The drawing below about 12% zoom (canvas rectangles or another level) is
  not built or measured
- CI runners are slower than this M3 (verify); the budgets above keep
  headroom but need a first CI run to confirm
- The TypeScript core's `viewport.set` latency at 5,000 tables (up to
  340 ms) until the Rust core with a spatial index exists
- Only Chromium measured (no Firefox or Safari numbers)
- Real Chrome numbers are for a 120 Hz M3; a 60 Hz or older laptop has
  less headroom (verify)
- Edits (`changed` events) during gestures were not measured; the spike
  re-requests the viewport after a drag instead

## How to reproduce

From `apps/web` on this branch:
- `bun src/lib/features/canvas-spike/measure-core-requests.ts` (core timings)
- `nvm use`, then `SPIKE_SUITE=main SPIKE_SETUPS=plain,culled,react bunx playwright test -c playwright.spike.config.ts --project=headless`
  (also `--project=headless-no-gpu` and `--project=chrome-headed`; one at a
  time; the config builds and serves on port 4174 or reuses a server)
- `SPIKE_SUITE=cutoffs SPIKE_SIZES=2000,5000` for the cut-offs;
  `SPIKE_SETUPS=culled SPIKE_EXTRA="&visible=0" SPIKE_LABEL=own-culling`
  and `SPIKE_EXTRA="&handles=measured" SPIKE_LABEL=measured-handles` for
  the variants
- Results append to `tests/spike/results/<project>.jsonl` (the runs above
  are committed); `bun tests/spike/compare-projects.ts` and
  `bun tests/spike/summarize-results.ts <project>` print them
- Pages: `/spike/canvas?tables=2000&setup=culled` (settings `full`, `keys`,
  `detail`, `handles`, `parents`, `visible`, `throttle`, `zoom`) and
  `/spike/react-flow?tables=2000`

## Dependencies (spike branch only)

devDependencies of `apps/web`, pinned: `@xyflow/svelte` 2.0.3 (MIT, latest
stable, published 2026-11-23), `@xyflow/react` 13.0.3 (MIT), `react` and
`react-dom` 19.3.1 (MIT), `lucide-react` 1.84.0 (ISC), `@types/react`,
`@types/react-dom`. Transitive: `@xyflow/system` 1.0.1 (MIT), d3-* (ISC;
d3-ease BSD-3-Clause), classcat (MIT), zustand (MIT), scheduler (MIT),
`@svelte-put/shortcut` (MIT). All AGPL-compatible.

## Log

- 2026-11-30: spike code, generator and measurement suite written; core
  timings measured; paused before the first browser measurement run.
- 2026-11-30: work in progress committed and pushed (cf1dcb7, branch only,
  no pull request); resuming from the measurement runs.
- 2026-11-30: all runs done (headless, GPU off, real Chrome; cut-offs;
  culling and handle variants; React Flow comparison); findings and
  recommendation written.
