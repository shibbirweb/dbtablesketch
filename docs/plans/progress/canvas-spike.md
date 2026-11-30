# SPIKE-01 canvas spike (#305): progress

Branch `spike/svelte-flow-scale` (from `develop` at c296c25), worktree
`worktrees/canvas-spike`. Throwaway branch, never merged, no pull request.

## State

In progress. Stopped before the first browser measurement run (2026-11-30).

## Machine

- Apple M3, 8 GB, 8 cores, macOS 26.4 (25E246)
- Node 26.13.1 (`.nvmrc`, through the Herd nvm), Bun for everything else
- Browsers: Playwright Chromium headless shell (build 1255) and the installed
  Google Chrome (versions to be read from `browser.version()` in the results)

## Done

- Dependencies (devDependencies of `apps/web`, pinned, spike branch only):
  `@xyflow/svelte` 2.0.3 (MIT, latest stable, published 2026-11-23),
  `@xyflow/react` 13.0.3 (MIT), `react` and `react-dom` 19.3.1 (MIT),
  `lucide-react` 1.84.0 (ISC), `@types/react`, `@types/react-dom`.
  Transitive: `@xyflow/system` 1.0.1 (MIT), d3-* (ISC; d3-ease BSD-3-Clause),
  classcat (MIT), zustand (MIT), scheduler (MIT), `@svelte-put/shortcut`
  (MIT). All AGPL-compatible.
- Spike code in `apps/web/src/lib/features/canvas-spike/`:
  - `generate-spike-diagram.ts`: seeded diagrams of any size: 5 to 20
    columns, foreign keys mostly to nearby tables, 15% to 6 hub tables, 15%
    random, a quarter of tables in groups (4 by 3 blocks), 4% collapsed
  - `measure-core-requests.ts`: times the TypeScript core's requests in Bun
  - `spike-flow-view.svelte`: the page. `setup=plain`: every table into
    Svelte Flow (`render.get`, full detail). `setup=culled`: CoreClient in
    the worker, `viewport.set` with half a screen of margin, throttled to
    100 ms (leading and trailing) plus once on move end, latest wins with one
    request in flight, stubs, three levels of detail. Planned-off features
    are off (`deleteKey={null}`, `disableKeyboardA11y`,
    `selectionOnDrag={false}`, `selectionKey={null}`, no MiniMap).
    `onlyRenderVisibleElements` on. Drag end sends one `layout.move` with
    absolute positions (a group with all its members from the light index)
    and checks the core agrees. `window.spike` exposes status, counts,
    recorder and point finders for Playwright
  - `spike-flow-elements.ts`: render data to nodes and edges: node type per
    level (`table`, `table-keys`, `table-compact`, `table-collapsed`), groups
    as parent nodes first with members at relative positions, stubs without
    parent, edge ends on column handles or the table handle fallback,
    optional precomputed `handles` + `width`/`height`, node and edge objects
    reused when unchanged
  - node components styled like the preview, a smooth step edge with `*`
    and `1` labels, `spike-lasso.svelte` (Shift-drag on empty canvas,
    hit-tests the light index, highlights through a `SvelteSet` in context),
    `frame-recorder.ts` (frames, dropped-frame share, long tasks, long
    animation frames, total blocking time)
  - route `apps/web/src/routes/spike/canvas/+page.svelte`, URL settings in
    `spike-settings.ts` (`tables`, `setup`, `full`, `keys`, `detail`,
    `handles`, `parents`, `visible`, `throttle`, `zoom`)
- Measurement suite: `apps/web/playwright.spike.config.ts` (port 4174, one
  worker; projects `headless`, `headless-no-gpu`, `chrome-headed` at device
  pixel ratio 2) and `apps/web/tests/spike/canvas-scale.spec.ts` (suites
  `main` and `cutoffs`; gestures: pan in four 700 px strokes at 100%, 35%
  and 15%, wheel zoom 100% to about 6% and back, drag a table, drag a group,
  lasso; results appended to `tests/spike/results/<project>.jsonl`).
  Written but not run yet.
- `bun run build` and `svelte-check` pass. A smoke run loaded both setups at
  500 tables and the canvas looks like the preview.

## Numbers so far

TypeScript core in Bun (`measure-core-requests.ts`), view 1280 by 720 plus
half a screen of margin, median of 5:

| Tables | File | open | index.get | viewport.set 100% full | 40% keys | 15% compact | 5% compact |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 500 (6,353 columns, 699 relationships, 10 groups) | 2.0 MB | 77 ms | 1 ms | 1.4 ms | 1.3 ms | 2.3 ms (1,142 objects, 359 KB) | 2.3 ms |
| 2,000 (25,324 columns, 2,771 relationships, 46 groups) | 8.1 MB | 66 ms | 13 ms | 8.2 ms | 8.7 ms | 16 ms (2,048 objects) | 28 ms (4,817 objects, 1.5 MB) |
| 5,000 (63,115 columns, 7,080 relationships, 118 groups) | 20.2 MB | 233 ms | 47 ms | 50 ms | 58 ms | 80 ms (2,162 objects) | 215 ms (10,273 objects, 3.2 MB) |

Smoke run, headless Chromium, 500 tables at 100%, 1280 by 800:
- culled: 58 nodes in Svelte Flow (34 stubs), 23 nodes and 16 edges in the
  DOM, 1,506 DOM elements, `viewport.set` round trip 2 to 18 ms
- plain: 510 nodes in the store, 113 nodes and 88 edges in the DOM, 10,681
  DOM elements, first frame 707 ms after the render data arrived

## Findings so far

- The TypeScript core's `viewport.set` is O(n squared): `objectsInRect` and
  `renderObjects` call `indexEntryFor`, a linear `find`, per object. 50 ms at
  5,000 tables even at 100%. It runs in the worker, so it costs latency, not
  frames. The Rust core needs id maps and a spatial index (verify in Rust).
- Svelte Flow treats a node without handle bounds as visible
  (`getNodesInside` in `@xyflow/system` 1.0.1: `!node.internals.handleBounds`),
  so every new node mounts once before culling applies. With precomputed
  `handles` plus `width` and `height` on each node, `parseHandles` fills the
  bounds and off-screen nodes never mount. We know the geometry (header 34,
  row 26), so the real adapter can do this (to be measured: `handles=measured`
  against `handles=precomputed`).
- With `onlyRenderVisibleElements`, a visible edge forces both its nodes to
  render (`getLayoutedEdges`), so far ends of long lines are drawn: good for
  stubs, but it raises the DOM count in plain mode (113 against 23 nodes).
- `TableRender` has no `group_id`, so the adapter reads it from the light
  index to set `parentId`. Suggest adding it to table render data.
- A stub's group is not in the render data, so a stub must have no
  `parentId` (Svelte Flow warns about a missing parent otherwise).
- Svelte Flow has a built-in `group` node type with its own styles; the
  spike names ours `table-group`. The UI doc names it `group` (check).
- Edges are drawn in a layer under the nodes, so a group's tinted background
  is over the lines inside it (light tint, acceptable; verify in review).

## Left

1. Run the `main` suite headless at 500 tables (culled) and fix any gesture
   problems, then the full `main` suite per project, one heavy run at a time:
   `cd apps/web && nvm use && SPIKE_SUITE=main bunx playwright test -c playwright.spike.config.ts --project=headless`
   (then `headless-no-gpu`, then `chrome-headed`). The config's webServer
   builds and serves on port 4174, or reuses a running server.
2. `cutoffs` suite (forced detail, pans at fixed zooms) at 2,000 and 5,000
   tables to tune the 50% and 25% cut-offs.
3. `handles=measured` against `precomputed` in the culled setup.
4. React Flow comparison page `/spike/react-flow` (React rendered with
   `createElement`, no JSX plugin; same `window.spike` API and class names
   with the `react-flow__` prefix), plain setup only. Skip if it takes long.
5. A Bun script that turns the `.jsonl` results into the tables here.
6. Headless budgets for PF-01.4: compare headless and headed numbers.
7. Write the results table, cut-offs, budgets, risks and the
   recommendation here; commit and push.

## Log

- 2026-11-30: spike code, generator and measurement suite written; core
  timings measured; paused before the first browser measurement run.
- 2026-11-30: work in progress committed and pushed (branch only, no pull
  request); resuming from Left 1.
