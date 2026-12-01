# Progress: relationships and indexes on the real canvas

Worktree `worktrees/canvas-relationships`, branch `feat/canvas-relationships` (from
`develop` at 023a1d8). Issues: #63 (RL-01, relationships), #58 (IX-01, indexes). Added to
the scope by the adviser (owner, 2026-12-01): the column drag fix (CO-13.3, from #369) and
the canvas theme fix (TH-01.3).

**Last updated:** 2026-12-01

## State

- Branch: `feat/canvas-relationships`, develop merged in (with CO-13.3, TH-01.3 and `E2E_PORT`);
  being pushed, pull request into develop next; CI not run yet.
- Local runs on the merged branch: `bun run check`, `bun run test` (web 178), `bun
  scripts/acceptance.ts` (RL, IX, CV-09, CO-13 and TH-01.3 named), `bun scripts/ci/links.ts`,
  and the app's Playwright suite with `E2E_PORT=4183` (153 tests; the relationships spec
  also 3 times in a row, 45 / 45).
- Every criterion of the slice has named tests (below); nothing is ticked (the adviser ticks
  after merging).

## Done

Relationships (RL-01 to RL-10, CV-09), all through `RelationshipActions`
(`commands/relationship-actions.svelte.ts`, one `session.apply` each):

- Draw (RL-01): drag from a column row's connection point to any column row, of another table
  or the same one. Svelte Flow draws the dashed line (`nodesConnectable` at the full level only,
  `ConnectionLineType.Straight`) and never connects itself (`isValidConnection` is always false);
  at the drop, the column row under the pointer is the target (`onconnectend`,
  `elementFromPoint`), so the whole row takes the drop, and empty canvas or the same column
  make nothing. Header handles do not start a line. While drawing, every handle shows and the
  row under the pointer is highlighted (CSS on `.is-connecting`). The drawing rule
  (`features/canvas/relationship-kinds.ts`): a primary key end is the referenced side, else the
  source holds the foreign key; new lines are many-to-one, `from_optional` from the foreign key
  column's nullable, `to_optional` true, and get selected. Columns linked already are not linked
  again (checked against the lines in the render cache).
- Link to (keyboard, RL-01): the column `...` menu's **Link to...** opens
  `tables-panel/link-column-dialog.svelte`, a combobox over the core's `search` (columns only).
- Kinds (RL-02): the popup's 1:1, 1:N, N:1 read from the ends as shown; `cardinalityOperations`
  swaps the stored ends when the many side moves, so one-to-many is never stored.
- Popup (RL-03): `features/canvas/relationship-popup.svelte`, ported from the design preview onto
  `object.get` data: kind bar, Options (remembered in `LayoutState`), ends with optional or
  required, on delete and on update, Swap ends (one-to-one), Reset line (when bent), Delete.
  The shown ends are kept by column, not by stored side, so a kind change never flips them.
  Placement (RL-03.2): `relationship-popup-placement.ts` (the preview's cost search, in screen
  pixels), chosen on select, bend move, zoom and view resize, not while panning; the selected
  edge publishes its route in `CanvasState.selectedRoute`.
- Selected line (RL-04): `SelectionState.selectedRelationshipId` (selecting a table clears it and
  the other way round); the edge draws dashes running from the foreign key (`relationship-flow`,
  a global keyframe, stopped with reduced motion) and an arrow halfway; the two rows get
  `is-relationship-end` through `CanvasState.highlightedColumnIds`.
- Context menu (RL-05): `relationship-context-menu.svelte` (a dropdown anchored at the pointer)
  with Delete; Edit > Delete and the Delete key delete a selected line too.
- Several lines on a row (RL-08): `fannedOutEnds` spreads the ends sharing a row over its height;
  `spreadMiddles` moves apart the turns of lines between the same two tables (16 px).
- Routing (RL-09.1): `features/canvas/relationship-route.ts` (rewritten from the preview), from the
  boxes the edge derives from Svelte Flow's handle positions plus our widths, row middles and
  heights in the edge data, so a line follows a dragged table live.
- Bend (RL-09.2): dragging a line or its grip moves the bend point (snapped when snapping is on);
  the gesture follows the pointer on the window and keeps the live bend in
  `CanvasState.liveBend`, because the edge is drawn again when it becomes selected. One
  `layout.bend` when it ends; double-click resets.
- Notation (RL-10): `relationship-notation.ts`; File > Diagram settings has Line notation
  (labels or crow's foot), applied with the name as one undo step
  (`DiagramStorageController.updateSettings`). Each side's optional flag shows at its own end,
  as the design preview draws it (owner decision 2026-12-01): a nullable foreign key
  (`from_optional`) gives the foreign key end `0..*` and the crow's foot circle, and
  `to_optional` gives the referenced end `0..1` and its circle. (First built the other way, the
  standard ER "look across" reading; changed on the owner's decision.)
- CV-09.1: a line touching a selected table gets `is-highlighted` (stronger, drawn above), the
  others are left exactly as they were.
- RL-06.1 and RL-07.2: the SQL importer and exporter already did it; tests added.

Indexes (IX-01 to IX-05), through `IndexActions` (`commands/index-actions.svelte.ts`):

- IX-01: the canvas row shows key, link, fingerprint or the new index icon (`ColumnRender.indexed`).
- IX-02.1: Add index (button under the columns, or Ctrl/Cmd+') opens a draft row in the Tables
  list: type and two or more columns in pick order, then Add (one `index.add`).
- IX-02.2: the core refuses a second primary key (`conflict`, message names the table and its
  key) in `index.add`, `index.update` and `column.update`.
- IX-03.1: `tables-panel/index-list.svelte` and `index-row.svelte` under the columns, hidden when
  empty, listing every index except a column's own Index key type (`index-section.ts`); type,
  columns (checkbox menu), name (empty is generated), delete, drag or Alt+arrow reorder
  (`index.move`, mapped from the section's places to `table.indexes`).
- IX-04.1: the `edit.addIndex` command (Mod+') targets the selected table, else the one edited
  last.
- IX-05.1: SQL export writes generated names for unnamed indexes and shortens ones over 64
  (MySQL, MariaDB) or 63 (PostgreSQL) characters to the start plus `_` and an 8-hex FNV-1a hash
  (`core/ts-core/index-names.ts`).
- Decision: the index section is in the Tables list only, not on the canvas node (the core's
  table heights have no index rows); recorded in `11-ui-architecture.md`.

Added scope:

- CO-13.3 column drag fix: `tables-panel/row-reorder-drag.svelte.ts` replaces `column-drag`: the
  dragged row is clamped to its list, the other rows move aside live (one slot), a dashed slot
  shows where it lands, Escape puts every row back. Shared by the index section.
- TH-01.3 canvas theme: `<SvelteFlow forceColorMode={mode.current}>` (mode-watcher) and the
  background layer on `--canvas` and `--grid-dot`.

Core and protocol (all in `09-core-interface.md`, with conformance checks): `layout.bend`
operation; `RelationshipRender.bend`; `ColumnRender.indexed`; `diagram.summary`
`relationship_style`; the one primary key rule; generated index names on export. Performance
fixes: `relationshipRender` takes the relationship (it searched the list per line, square of the
line count in `viewport.set`), and `RenderCache.replace` keeps an object equal to the cached one,
so the adapter reuses nodes and lines while panning.

Docs: `docs/wiki/editor/relationships.md`, `indexes.md` (in `meta.json`), `columns.md`;
CHANGELOG lines (two Added, two Fixed); `06-data-model.md`, `09-core-interface.md`,
`11-ui-architecture.md`.

## Tests (named after the criteria)

- Vitest: `core/ts-core/relationship-acceptance.test.ts` (RL-06.1, RL-07.1, RL-07.2, RL-09.2,
  IX-02.2, IX-05.1), `features/canvas/relationship-drawing.test.ts` (RL-01.1, RL-01.2, RL-02.1,
  RL-03.2, RL-04.1, RL-09.1, RL-09.2, RL-10.1, RL-10.2), `features/canvas/flow-elements.test.ts`
  (CV-09.1, RL-04.1, RL-08.1, RL-10.1), `features/tables-panel/row-reorder-drag.test.ts`
  (CO-13.3, IX-03.1); conformance checks for `layout.bend`, IX-02.2 and the new render and
  summary fields.
- Playwright: `tests/e2e/relationships.spec.ts` (RL-01.1 twice, RL-01.2, RL-02.1, RL-03.1,
  RL-03.2, RL-04.1, RL-05.1, RL-07.1, RL-08.1, RL-09.1, RL-09.2, RL-10.1, RL-10.2, CV-09.1),
  `tests/e2e/indexes.spec.ts` (IX-01.1, IX-02.1, IX-02.2, IX-03.1, IX-04.1),
  `tests/e2e/columns.spec.ts` (CO-13.3 twice), `tests/e2e/canvas.spec.ts` (TH-01.3 twice).

## Performance (PF-01.4 budgets with relationships drawn)

Scripted pans (four strokes of 600 or 400 px with the pan tool, 800 ms each) at 100%, 35% and
15% on `generateDiagram(500 | 2000)` (each table linked to the one before, plus two far links),
headless Chromium, Apple M3, 1600 by 1000 window, two attempts each (PF-01.4 allows one retry),
one heavy run at a time through `run-exclusive.ts`, on port 4183. The script stays out of the
repository. Playwright tracing must be off: the app config's `trace: "retain-on-failure"`
snapshots the whole page on every `mouse.move`, which made the first runs look far worse than
the app is (`visitNode` from the trace snapshotter was the top of the profile).

| Tables, zoom | Lines drawn | Without lines | Lines, before the fixes | Lines, with the fixes |
| --- | --- | --- | --- | --- |
| 500, 100% | 16 | 0% | 0% | 0% |
| 500, 35% | 120 | 0% | 0% to 1.4% | 0% to 1% |
| 500, 15% | 420 | 0.5% to 1% | 0% to 0.5% | 0% |
| 2,000, 100% | 16 | 0% | 0% | 0% to 0.5% |
| 2,000, 35% | 120 | 0% to 0.5% | 0% to 1% | 1% |
| 2,000, 15% | 589 | 0% to 0.5% | 10.4% to 11.1%, 60 and 65 ms tasks in both attempts (fails) | 2.9% (two 56 ms tasks) and 4.8% (none): passes with the retry |

Dropped-frame share, and long tasks where there were any. The fixes: `relationshipRender` takes
the relationship instead of searching the list per line (square of the line count in every
`viewport.set`), and `RenderCache.replace` keeps an object equal to the cached one, so the
adapter reuses nodes and lines while panning instead of rebuilding all of them on every answer.

## Left

- 2,000 tables at 15% still has an occasional 56 ms task (one attempt of two); within PF-01.4
  with its retry, but close. The next cheap steps if CI shows it: no hit path at the compact
  level, and skipping lines with both ends off screen.
- PF-01.4 cheap steps for the PF-01.4 work (adviser carries them into its handoff): no hit
  path at the compact level, and skip lines with both ends off screen.
- The Link to dialog does not check for columns linked already (the canvas does).
- The index section is not drawn on the canvas node.

## Update log

- 2026-12-01: relationships, indexes, the column drag fix and the canvas theme fix built with
  their tests; docs and changelog written. Owner approved committing, merging develop, pushing
  and the pull request.
- 2026-12-01: commit 1, `feat:[#63]`: relationships, the core changes, the column drag and
  canvas theme fixes, docs.
- 2026-12-01: commit 2, `feat:[#58]`: the index section, Add index and their tests and wiki page.
- 2026-12-01: merged develop; RL-07.2 and IX-05.1 tests written as loops so the acceptance check
  counts them; the RL-09.2 test compares line paths within 2 pixels (Svelte Flow's first
  measured handle positions differ from ours by a pixel until it settles).
- 2026-12-01: owner decision on line ends: each optional side shows at its own end, as the
  design preview draws it; notation, RL-10.2 tests (Vitest and Playwright) and the wiki changed.
  Pull request #380 open.
