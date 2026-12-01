# Columns on the real canvas: progress

Worktree `worktrees/canvas-columns`, branch `feat/canvas-columns` (from
`develop` at f7956df). Next up 1 in `PROGRESS.md`: columns on the real
canvas, the second canvas slice, from the Canvas tables handoff. Issues: #31
(CO-01, columns), #19 (TB-01, for the test renames).

## State

Every criterion in scope has a test naming it, and they pass locally:
CO-01.1 to CO-06.2, CO-08.1 to CO-15.1, CO-17.1 to CO-19.1 (34 criteria),
plus CV-16.2, TB-06.2 and TB-07.2 from the test splits.
`bun scripts/acceptance.ts` counts 140 / 264 criteria with tests (from
103). Nothing is ticked: the adviser ticks after merging. Local checks:
`bun run check` clean, `bun run test` passes (web 148 Vitest tests),
`bun scripts/ci/links.ts` passes, the app's Playwright suite passes on the
production build (129 tests, 2 workers). Rust untouched, so `cargo test`
was not run. The owner approved the commit and push (2026-12-01): columns
as `feat:[#31]`, then the test splits as `test:[#19]`.

## Done

- Core (`apps/web/src/lib/core/ts-core/`):
  - Type catalogs for MySQL (also MariaDB) and PostgreSQL in
    `type-catalog/` (a registry per dialect): name, aliases, params with
    defaults (`varchar` 255, `char` 1, CO-18.1), family, supported
    attributes (`unsigned`, `auto_increment`, `array`, `values`) and a
    description, plus the functions a default may call. Started from the
    preview's PostgreSQL list. The six real dumps import with no unknown
    types except real custom types (Pagila's `year`, AdventureWorks'
    domains)
  - New request `catalog.get { dialect }` (no document needed)
  - New warning rule `unknown_type` (CO-03.3) in the registry
  - New request `view.set { show_comments }`: session view options; with
    comments shown, index and render heights add 18 per comment line
    (table comment under the header, column comments under their rows),
    so the light index and the canvas agree (CO-12.3). Saved sizes (group
    bounds on `group.add`, import placement) never use it
  - Render data: `comment` text on `ColumnRender` (CO-12.1) and
    `TableRender` (CO-12.3)
  - SQL export: a PostgreSQL `enum` column with inline values exports as
    `CREATE TYPE <table>_<column> AS ENUM (...)` used by the column
    (CO-09.2); MySQL writes `UNSIGNED` in capitals like its other keywords
- Protocol (`packages/core-protocol`): `catalog.ts` types, both requests,
  the render fields; conformance checks `catalog-checks.ts` (catalog.get,
  unknown_type) and a viewing check for comment text and `view.set`
  heights. All written into `09-core-interface.md` (Viewing, Tools, Issue
  codes, Session details) and `06-data-model.md` (Type catalog)
- UI:
  - `commands/column-actions.svelte.ts` (`ColumnActions`): add (unique
    `column_N`, focus its name, at a position or the bottom), rename
    (refuses a taken name), type (catalog parse, clears attributes the new
    type does not take in the same `column.update`, CO-15.1), nullable, key
    type, default, auto increment, unsigned, values, comment, move
    (announced), delete. One `session.apply` each through
    `commands/apply-edit.ts`, now shared with `TableActions`
  - `state/type-catalog.svelte.ts` (`TypeCatalogState`), loaded per
    dialect when a document opens
  - Tables list (`features/tables-panel/`): `column-list.svelte` (rows, drop
    line, Add column), `column-row.svelte` (grip, name, type picker, `?`,
    key type, `...` menu: Attributes, Add or Edit comment, Move up and down,
    Add a column below, Delete), `column-attributes.svelte` (Default with
    its badge, Values, Auto increment, Unsigned, Comment; only what the
    type takes), `column-type-picker.svelte` (the preview's picker on the
    core's catalog), `column-drag.svelte.ts` (copied from the preview),
    pure helpers `column-type-text.ts`, `default-values.ts`,
    `column-keys.ts`
  - Commands: `edit.addColumn` (Mod+Enter, works while typing; selected
    table, else `SelectionState.lastEditedTableId`), `view.comments`
    (View > Show or Hide comments, and a checkbox in the canvas `...`
    menu)
  - Canvas: comment icon with the comment as its title (CO-12.1); with
    Show comments the full level draws the table comment and each column
    comment on one line with an ellipsis; node heights come from the
    render data's `h`; row handles move down under comment lines
    (`columnRowMiddles`), so lines follow
  - `TableDetails.whenFetched(tableId)`, so a moved row gets its focus back
    (CO-13.2)
- Tests: `apps/web/src/lib/core/ts-core/column-acceptance.test.ts` (core
  and export parts), `apps/web/src/lib/features/tables-panel/column-editing.test.ts`
  (pure helpers, catalog through `catalog.get` in a worker),
  `flow-elements.test.ts` (CO-12.3 handles), `apps/web/tests/e2e/columns.spec.ts`
  (every UI criterion). Split so each test names one criterion:
  `TB-06.1`/`TB-06.2` and `TB-07.1`/`TB-07.2` in `tables.spec.ts` and
  `table-acceptance.test.ts`, `CV-16.1`/`CV-16.2` in `canvas.spec.ts`.
  `tables.spec.ts` now finds the table name field with an exact name,
  since column fields are named "Name of column ..."
- Docs: `docs/wiki/editor/columns.md` (in `meta.json`), links from
  `tables.md` and `canvas.md`; `CHANGELOG.md` line;
  `11-ui-architecture.md` (Column rows, Show comments)

## Decisions

- Type catalog served by the core through `catalog.get` (06-data-model.md
  says the catalog is built into the core), not a shared module
- Show comments is a per-user view choice (`LayoutState`, browser storage,
  like Snap to grid), not a diagram setting; the core learns it through
  `view.set` before the index loads and on every toggle. Comments are drawn
  on one line each, so heights never depend on text width
- CO-01.1's "Add column in the inspector" is the Add column button under
  the open table in the Tables list, where the inspector's column editing
  lives (11-ui-architecture.md, Editor layout)
- CO-04.1: the `...` button opens a menu whose first item, Attributes,
  opens the panel under the row (the menu also holds the comment, move and
  delete)
- Key type Primary key moves the flag from the column that had it and makes
  the column not nullable (a single-column primary key is a flag)
- PostgreSQL `enum` with inline values: exported as its own type named
  `<table>_<column>`; `set` stays MySQL only
- The key type menu closes on a choice (`closeOnSelect`); the canvas `...`
  menu stays open after a checkbox, like Snap to grid
- Wiki and changelog leave out SQL export: the real editor has no export
  command yet (only what works today)

## Left

- Not in this slice (as planned): relationships and indexes (RL, IX,
  CV-09; the `...` menu has no Link to yet), groups and notes (GR, SN,
  TB-08, Add note and Add group), lasso and multi-select (SE), search (NV),
  a virtualized Tables list (NV-02), image export
- CO-12.3 says group regions follow the taller tables: group regions are
  drawn from their saved size until the groups slice makes them parent
  nodes, so they do not grow with shown comments yet
- A column of a named enum type (imported PostgreSQL `CREATE TYPE`) shows
  `enum` in the type field, since `object.get` does not carry enum names;
  the canvas shows the enum's name
- The design preview at `/d/online-shop` is unchanged

## Branch, pull request and CI

- Branch `feat/canvas-columns`, pushed; pull request #369 into `develop`
  (title `feat:[#31] columns on the real canvas`), `develop` merged in at
  5efe7ab. CI: running

## Update log

- 2026-12-01: worktree started; read the plan docs, the criteria and the
  #364 code.
- 2026-12-01: core catalog, `catalog.get`, `view.set`, `unknown_type`,
  comment text and the PostgreSQL enum export, with conformance and core
  tests; then the UI, the e2e tests, the test splits and the docs. All
  local checks and the Playwright suite pass.
- 2026-12-01: owner approved commit and push; committed the columns.
- 2026-12-01: committed the test splits; pushing the branch.
- 2026-12-01: pushed, opened pull request #369; merged `develop` (CI and
  roadmap changes only).
