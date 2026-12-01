# Progress: the real canvas matches the design preview, with speed budgets in CI

Worktree `worktrees/canvas-parity`, branch `feat/canvas-parity` (from `develop` at ac878d1).
Issue #384. Criteria: CV-19.1 to CV-19.4 (the parts the real canvas has today), TB-04.3,
PF-01.4, PF-01.5 (the part without the preview's later features), PF-03.2.

**Last updated:** 2026-12-02

## State

- Branch: `feat/canvas-parity`, pull request #402 into develop. First CI run (46764609991): every
  check green except `performance`, which failed at 2,000 tables and 15% on long tasks only
  (78 ms, then 51 ms on the retry; dropped frames within budget). Fixed in the second commit
  (below); its CI run (46771123497) passed `performance` (2,000 tables at 15%: no long task, 0%
  dropped) but failed `e2e`: the 25% comparison in the light theme, one row of each table's
  shadow. Fixed in the third commit (below).
- Local runs: `bun run check`, `bun run test` (web 192, protocol 8, file format 34, scripts
  120), `bun scripts/acceptance.ts`, `bun scripts/ci/links.ts`, the app's Playwright suite
  with `E2E_PORT=4187` (212 tests; two flaky ones fixed, below), the comparison (16 tests) and
  the speed check (2 tests).
- Nothing is ticked (the adviser ticks after merging). RL-08.1 and CV-07.1 were reworded to
  the preview's behavior and unticked (owner, 2026-12-02), so the acceptance README says
  154 / 336; `PROGRESS.md` still says 156 for the adviser to fold.
- For the adviser: this pull request adds the `performance` CI job, so once its checks pass
  run `bun scripts/ci/sync-required-checks.ts <pull request> --apply` (W10).

Tests named after the criteria: CV-19.1 and CV-19.2 (`tests/e2e/canvas.spec.ts`), CV-19.3
(`tests/e2e/design-parity.spec.ts` at 100%, both samples, light and dark;
`tests/design-parity/preview-fixtures.test.ts`), CV-19.4 (the 50% and 25% levels, a hovered
and a selected table, a selected line with its popup, light and dark), TB-04.3
(`core/ts-core/table-acceptance.test.ts`, `tests/e2e/tables.spec.ts`), PF-01.4
(`tests/performance/canvas-speed.spec.ts`, 500 and 2,000 tables), CV-07.1 and RL-08.1
(reworded, tests changed), RL-04.1 (the dashed line), and a conformance check each for the
default table color and `enum_values`.

## Decisions (owner, 2026-12-02)

- The hover look is exactly the preview's: a stronger shadow and the dots, no outline (CV-07.1
  and CV-19.2 reworded).
- The 25% comparison compares the real keys level with the preview's Keys only column display
  (CV-22): the real keys level drops its "N more columns" row and draws only the key rows, like
  the preview's Keys view.
- The grid is left out of the comparison until CV-02.3 builds the line grid: both canvases are
  compared on the plain canvas color.
- Lines that end on the same row meet at the row's middle, as in the preview; the real canvas no
  longer fans their ends out or moves the middle runs of parallel lines apart (RL-08.1 reworded
  to the preview's behavior).

## Done

- Fixtures: `apps/web/tests/design-parity/preview-fixtures.ts` builds both preview samples (the
  online shop on PostgreSQL, the Blog on MySQL) as diagrams with the preview's own ids, colors,
  positions, widths, groups (regions from the preview's `groupRegion`), notes, bends and lines;
  `build-preview-fixtures.ts` writes `fixtures/online-shop.dbts.json` and `fixtures/blog.dbts.json`;
  `preview-fixtures.test.ts` (Vitest, `tests/design-parity/` added to the app's include) fails
  when a sample changes without a rebuild. A composite primary key is a primary index, as the
  file format stores it. Not in the file format yet, so not in the fixtures: hand-shaped routes
  (RL-12), reversed flow (RL-04.2), locked tables (TB-14).
- Pixel comparison: `apps/web/tests/e2e/design-parity.spec.ts` with `design-parity-pages.ts`.
  Both canvases open in the same run (two browser contexts, 3000 by 1800, one device pixel per
  CSS pixel), at the same zoom with the diagram's origin at the same fraction of a pixel (the
  real editor through its saved view, the preview through its zoom keys and scroll), and each
  table and line is screenshot from both and compared with pixelmatch (threshold 0,
  anti-aliased pixels left out, `includeAA: false`). pixelmatch is ISC, pngjs MIT. Failing
  objects attach the preview, real and difference images to the test.

- TB-04.3: `table.add` without `color` takes `default_table_color`; `auto` gives the palette
  color after the last table's (`nextTableColor`, `tableColorPalette` in the protocol package,
  which the canvas's `table-colors.ts` now uses), a chosen hex is used as it is
  (`09-core-interface.md`, a conformance check). The wiki's tables page says so.
- Speed (PF-01.4, PF-03.2): `performance-budgets.json` at the repository root (no task over
  50 ms; at most 10% dropped frames at 500 tables, 20% at 2,000; pans at 100%, 35% and 15%; two
  attempts per scenario). `apps/web/playwright.performance.config.ts` (one worker, tracing off,
  1600 by 1000) runs `tests/performance/canvas-speed.spec.ts` (`bun run test:performance`): four
  800 ms strokes with the pan tool on `generateDiagram(500 | 2000)` with two far links, a frame
  and long-task recorder in the page, and checks that the view moved and tables were drawn.
  CI: a `canvas` area in `scripts/ci/changes.ts` and a `performance` job in `ci.yml` (results
  uploaded every run), in the `passed` gate.
- Cheap steps: below 25% lines have no hit path. Lines with both ends off screen: Svelte Flow's
  `onlyRenderVisibleElements` already leaves out every line whose two ends' box is off screen
  (`isEdgeVisible` in `@xyflow/system`, per frame); skipping them at build time would only
  make lines pop in, so it is not done.
- Docs: `11-ui-architecture.md` (Nodes and edges, Anchors, Design preview parity with how the
  comparison works and what it leaves out, relationship lines, Performance rules),
  `09-core-interface.md`, the wiki (tables, relationships, canvas), `CHANGELOG.md`.
- Also fixed: CO-15.1 was flaky on develop too (1 of 3 runs): a type change right after
  switching on Unsigned read the column before the change landed; a type change now clears an
  attribute the new type does not take whatever the column shows (`column-actions.svelte.ts`).
  The "file that is not a diagram" test dropped the file before the start page listened; it
  now enters again until the drop target shows.

## Speed numbers (headless Chromium, Apple M3, 60 Hz, 1600 by 1000, tracing off)

| Tables, zoom | develop (ac878d1) | this branch, before the cheap step | after |
| --- | --- | --- | --- |
| 500, 100% (20 tables, 16 lines drawn) | 0% | 0% | 0% |
| 500, 35% | 0.5% (130 tables) | 0% to 0.5% (120 tables) | 0.5% |
| 500, 15% (360 tables, 341 lines) | 0.9% | 0% to 0.5% | 0% |
| 2,000, 100% | 0% | 0% | 0% |
| 2,000, 35% | 0% | 0% to 0.5% | 0% |
| 2,000, 15% (507 tables, 478 lines) | 0% | 0% to 0.9% | 0.9% |

Dropped-frame share; no task over 50 ms in any run (59 to 60 fps). The keys level draws fewer
tables at 35% now that tables shrink to their key rows. CI runner numbers come with the first
run; if a runner cannot hold the budgets, they are recorded here and the adviser decides
before anything is loosened.

## Speed fix after the first CI run (adviser, 2026-12-02)

A profile of the 15% pan at 2,000 tables with the CPU slowed four times (Chrome's throttling,
now `CANVAS_CPU_SLOWDOWN=4` in the speed spec) found, in order of cost:

1. Svelte Flow's visible-node list: the nodes in the view in store order, then the off-screen
   ends of visible lines appended. A node panning into view changed place in the list, and the
   keyed each block moved hundreds of mounted nodes in one frame (`reconcile`, `move`,
   `before`). Fixed by a patch to `@xyflow/svelte` (`patches/`, Bun `patchedDependencies`) that
   keeps the visible nodes in store order, and the canvas now hands Svelte Flow nodes and lines
   in a stable order (shown ones keep their place, new ones last).
2. `subscriptionRect` read `clientWidth` and `clientHeight` on every pan step, a forced layout:
   the size now comes from the resize observer.
3. A `viewport.set` every 100 ms while panning; at 15% the half-screen margin covers the whole
   diagram, so each answer was 2,000 tables. Now it asks again only when the view, with a
   quarter screen to spare, leaves the rectangle last asked for, or the level changes.
4. `RenderCache.replace` stringified both objects of every comparison; each cached object's
   JSON is now made once. An answer that changes nothing leaves Svelte Flow's arrays alone.
5. Mounting: keys, compact and collapsed nodes no longer have handle components (each
   subscribes to Svelte Flow's store); a second patch to `@xyflow/system` lets a node measured
   with no handle elements keep the handles it was given (otherwise a level change measured
   the node and its lines lost their ends). Every node is given its page height (the 1px
   border included), so Svelte Flow does not measure it again on mount. Plain hidden anchor
   elements were tried first and cost twice the dropped frames of none.

Not changed: the budgets (`performance-budgets.json`).

| 2,000 tables at 15% | longest task | dropped frames |
| --- | --- | --- |
| CI, first run (before) | 78 ms, retry 51 ms | 8.4%, 10.4% |
| M3 at 4x slowdown, before | 157 ms, 138 ms (12 and 10 long tasks) | 30.5%, 27.8% |
| M3 at 4x slowdown, after | 53 ms, 51 to 58 ms, 53 ms (1 to 5 long tasks) | 11% to 13% |
| M3 at 2x slowdown, before and after | none | 1.3% before, 1.4% after the first step |
| M3 at full speed, after | none | 0% |

At 4x the other scenarios are now clean (2,000 at 35%: none, 4% to 7%, before 66 and 67 ms
with 14%; 500 at 15%: none). CI measured about twice as slow as the M3 before the fix (its 78
and 51 ms against 157 and 138 ms at 4x), so the remaining 4x task should be near 25 ms there.

## The 25% comparison on Linux (third commit)

With no connection dots at the keys level the real tables' layers became narrower than the
preview's, whose dots (invisible until hovered) reach past the card; on Linux the last row of
the shadow then rounds differently, so light failed and dark passed. Reproduced in Docker with
Playwright's Linux image (`mcr.microsoft.com/playwright:v1.65.1-noble`) against the built app:
the same tables and pixel counts as CI. The comparison now leaves the preview's dots out at the
keys level too (the real canvas has none there, since lines are drawn at the full level only).
On Linux: the four 25% tests pass, and the app suite 211 of 212 (PG-08.6 needs a secure origin,
which the Docker host name is not; CI runs it on localhost). On macOS: the 16 comparisons pass.

## Left

- PF-01.5: the check runs on every pull request that changes the canvas; "with the design
  preview's features in use" (several selected tables, groups, hand-shaped lines, enum and
  attribute badges, presentation drawings) is added as the later slices build them.
- CV-19.4's other states (several selected tables, the lasso, a group with its toolbar, a
  hovered line, a hand-shaped line, attribute badges, collapsed and locked tables, issue
  badges, context menus, presentation mode) get their comparison with their slices; the
  expanded popup needs RL-04.2 (the flow arrow) and RL-12 (Tidy line).
- Found for later slices: the Blog's Media group region is not drawn on the real canvas (the
  other groups are); groups are left out of the comparison until the groups slice.
- Preview note for the owner: the preview gives every new table blue, so it does not show
  TB-04.3 (the real canvas follows the criterion). The preview is unchanged.

## Differences found and fixed

At 100%, light and dark, both samples (each table and each line):

1. Table node height: the real node had a fixed height that included its borders, so it was
   2 px shorter than the preview's; the node now sizes to its rows like the preview.
2. Hover: the real canvas drew a 2 px blue outline round a hovered table (and over the
   selection ring, the double border); the preview's hover is the stronger shadow
   (`hover:shadow-md`) and the connection dots. Now the same.
3. Connection points: 8 px squares that scaled with zoom; now the preview's round dots with a
   ring in the card color, 10 px on screen at any zoom (`--canvas-zoom` on the canvas), shown on
   hover, on the selected table and while drawing; `hover:scale-125`, a wider grab area.
4. Table handles beside the header were visible; now never shown (`table-anchor`).
5. Selected table: corner marks added (`table-corner-marks.svelte`), the hover outline gone.
6. Header comment icon: its tooltip is now the comment (it said "Has a comment"), and it hides
   when the comment shows under the header (Show comments), as in the preview.
7. Row comment icon: hidden when the comment line shows under the row.
8. Highlighted rows (a selected line's ends): `bg-blueprint-soft/70` like the preview (was the
   full soft color).
9. A table without columns drew a "No columns" row; the preview draws the header alone. The
   core's table height now has no row for a table without columns (`geometry.ts`,
   `09-core-interface.md`); the "N more columns" row at the keys level is gone too.
10. Collapsed tables: the header shows the column count (`3 cols`) and no comment icon.
11. Line color: blue mixed with grey; now `muted-foreground` at 70%, `blueprint` when
    highlighted, 2 px (was 2.25) when highlighted.
12. Crow's foot: the preview's mark has a middle stroke too; added.
13. Line ends sharing a row were fanned out and parallel lines' middles moved apart (RL-08); now
    they meet at the row's middle, as in the preview (owner decision above; RL-08.1 reworded and
    unticked, its tests changed).
14. Line ends were 1 px off: Svelte Flow measures the handles in the DOM and the line followed
    them; the edge now takes its ends from the node's position and our row geometry
    (`useInternalNode`), as the preview computes them (header 34, row 26, from the table's top).
15. A bent line chose its route avoiding only its own two tables; the preview avoids every table,
    so the edge gets the tables in view as obstacles.
16. Enum columns: a long MySQL `enum(...)` type pushed the column name out of the row; the
    preview cuts an enum type at half the row with its values in the tooltip. Column render data
    now carries `enum_values` (core protocol, `09-core-interface.md`, a conformance check), and
    the canvas type writes inline values without spaces and `enum()` with none, as the preview.
17. Drop target row while drawing: 2 px blue outline (was 1 px at 60%).

Measurement notes: shadows and blends differ by 1 to 3 of 255 levels between Svelte Flow's
transformed layer and the preview's scaled layer, and the same SVG paths and rounded corners
rasterize a little differently in different layers. The comparison gives each table and each
line SVG (at 100% only: zoomed out, a line's own layer rasterizes at the wrong scale) its own
layer in both pages (`will-change: transform`), uses a color threshold of
0.02 (about 5 levels of brightness), leaves anti-aliased pixels out, and accepts at most 4
other pixels per object when each is next to a detected anti-aliased pixel (curve edges the
detector misses). A shifted line or a wrong color differs in hundreds of pixels and fails.

## Update log

- 2026-12-02: started; fixtures and the comparison harness; owner decisions on the 25% level,
  the grid and shared line ends.
- 2026-12-02: 17 differences fixed; every table and line of both samples matches at 100% in
  light and dark.
- 2026-12-02: 50% and 25%, hovered and selected tables, the selected line and its popup match
  (lines under the tables, both end rows of highlighted lines tinted, the preview's dashed
  selected line and grip); TB-04.3, CV-19.1 and CV-19.2 tests; the speed check in CI with
  budgets in one file; docs; two flaky tests fixed; all local checks pass.
- 2026-12-02: the first CI run failed `performance` at 2,000 tables and 15% (78 ms); fixed with
  the steps above (two Svelte Flow patches, stable order, no layout read, fewer requests,
  lighter nodes); budgets unchanged.
- 2026-12-02: the second CI run passed `performance` and failed the 25% light comparison on
  Linux (the preview's invisible dots widened its tables' layers); the comparison leaves them
  out at the keys level; checked on Linux in Docker and on macOS.
