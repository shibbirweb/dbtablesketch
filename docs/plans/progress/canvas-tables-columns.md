# Real canvas, tables and columns: progress

Worktree `worktrees/canvas-tables-columns`, branch `feat/canvas-tables-columns`
(from `develop` at 515d20a). Next up 1 in `PROGRESS.md`: the real canvas on
Svelte Flow, first slice (canvas foundation, tables, columns), everything
through the core. Issues: #1 (CV-01, canvas foundation), #19 (TB-01,
tables), #31 (CO-01, columns).

## State

Canvas foundation and tables done (2026-11-30); columns left for the next
worktree (see Left). Local checks: `bun run check` clean, `bun run test`
passes (web 118 Vitest tests), the app's Playwright suite passes on the
production build (97 tests, 2 workers). Committed (owner approved
2026-12-01): canvas foundation (`feat:[#1]`), then tables (`feat:[#19]`).
Pushed; pull request #364 into `develop`. CI: the docs check
failed on three wiki links (fixed, relative `.md` links); js, acceptance,
e2e, website build and CodeQL were still running. Rust untouched, so
`cargo test` was not run.

## Decisions

- Sample route (owner, 2026-11-30): `/d/online-shop` keeps running the
  design preview unchanged (its own canvas, panels and in-memory sample)
  until relationships, groups and notes have their real slices. The
  preview-only canvas, panels and export dialog moved into
  `features/design-preview/` (`canvas/`, `tables-panel/`, `inspector/`,
  `export-dialog.svelte`, `preview-export.ts`, `preview-editor.svelte`), so
  `canvas/`, `tables-panel/` and `inspector/` hold only core-backed code.
  The preview is deleted in the last canvas slice, when the sample becomes a
  real document.
- `@xyflow/svelte` 2.0.3 (MIT) added to `apps/web`.
- Core: table render data carries `group_id` (conformance check added); the
  light index uses the canvas geometry (header 34, row 26) so fit to view,
  culling and the lasso see the drawn boxes; a new column without `type`
  takes the diagram's `default_column_type` (CO-18.2, conformance check
  added). All three written into `09-core-interface.md`.
- Shell: `LayoutState` (`state/layout-state.svelte.ts`) holds panels, tabs,
  snap and comments for both editors (the preview's `EditorPreviewState`
  extends it). A `CommandRegistry` (`commands/`) feeds the menu bar, the
  canvas controls and the real editor's shortcuts; an editor leaves out
  what it has not built, so the menus show only working actions. The
  preview registers its old menu items and keeps its own key handler.
- Real editor state (11-ui-architecture.md, State): `DiagramIndex`,
  `RenderCache`, `SelectionState`, `ViewportState`, `TableDetails`
  (`object.get` per table the panels show), `ExpandedTables` (TB-10.1, per
  diagram in browser storage). Every edit goes through `TableActions`
  (`commands/table-actions.svelte.ts`), one `session.apply` each.
- Canvas (`features/canvas/`): `flow-elements.ts` is the spike's adapter
  rewritten: node type per level of detail, width, height, `measured` and
  handles from our geometry (Svelte Flow never measures; its resizer needs
  `measured`), node and edge reuse by render data identity, local boxes kept
  after a drag or resize until the core answers. Groups and notes are drawn
  only (behind and beside tables, not as parent nodes) until their slice.
  Relationship lines are drawn only (labels `*` and `1`), no selection or
  popup yet. Svelte Flow's delete and selection keys get `[]` rather than
  `null` (2.0.3 turns `null` into empty key triggers that warn on every key
  press); Space pans with its default key. Our own wheel handler: Ctrl/Cmd
  or pinch zooms around the pointer, a mouse wheel notch zooms, a trackpad
  scroll pans. Opening a diagram fits at once; later fits and zoom steps
  glide, and a step pressed during a glide continues from its target.
- With the Select tool, dragging empty canvas pans too, until the lasso
  (SE-01) arrives.
- 12 table colors: six theme tokens added (`sky`, `cyan`, `lime`, `orange`,
  `pink`, `slate`); a table stores the light value's hex, drawn with the
  token of the same name (`features/canvas/table-colors.ts`).
- Lint: `svelte/prefer-svelte-reactivity` is off for the state classes
  (`$state.raw` collections are replaced, never mutated).
- Rename check (TB-03.2) compares every table's name, without case; the
  light index has no schema, so two tables of the same name in different
  schemas are refused too (accepted for now).

## Done

- Core changes above, with conformance checks
- Canvas foundation, Playwright `apps/web/tests/e2e/canvas.spec.ts`
  (helpers in `canvas-diagrams.ts`, which generates diagrams of any size):
  CV-01.1, CV-01.2, CV-01.3, CV-02.1, CV-03.1, CV-03.2, CV-03.3, CV-07.1,
  CV-10.1, CV-11.1, CV-11.2, CV-12.1, CV-12.2, CV-13.1, CV-13.2, CV-14.1,
  CV-14.2, CV-15.1, CV-15.2, CV-16.1, CV-16.2, CV-17.1, CV-17.2, CV-17.3,
  CV-18.1. Vitest: `features/canvas/flow-elements.test.ts` (CV-03.3,
  CV-12.2 in the adapter)
- Tables, Playwright `apps/web/tests/e2e/tables.spec.ts`: TB-01.1, TB-01.2,
  TB-02.1, TB-02.2, TB-03.1, TB-03.2, TB-04.1, TB-05.1, TB-06.1, TB-06.2,
  TB-07.1, TB-07.2, TB-10.1, TB-11.1, TB-11.2, TB-12.1. Vitest:
  `features/canvas/table-colors.test.ts` (TB-04.1, TB-04.2 contrast in both
  themes), `state/diagram-index.svelte.test.ts` (TB-02.1, TB-03.2, TB-12.1),
  `core/ts-core/table-acceptance.test.ts` (TB-05.2, TB-06.1, TB-06.2,
  TB-07.1, TB-07.2, TB-09.1)
- Shortcut matching tests (`commands/shortcuts.test.ts`); they found the
  `+` zoom key never matched (fixed)
- Docs: `docs/wiki/editor/canvas.md`, `docs/wiki/editor/tables.md` (in
  `meta.json`), `saving.md` updated; CHANGELOG lines; `11-ui-architecture.md`
  and `09-core-interface.md` updated

## Left

- Not in this slice by design: CV-02.2 (print style image export, EX-07),
  CV-11.1 for notes and groups (their slices), TB-08 (groups slice)
- Columns, for the next worktree (none of CO is done in the UI; the Tables
  list shows a table's columns read-only, from `object.get`):
  - CO-01 Add column button and Ctrl/Cmd+Enter (CO-01.2 uses
    `SelectionState.lastEditedTableId`, already kept by `TableActions`)
  - CO-02 column rows in the Tables list (name, type, nullable, key type;
    CO-02.2 the canvas `?` already works; CO-02.3 Index adds a one-column
    index)
  - CO-03 type picker per dialect with aliases and params; needs a type
    catalog for MySQL and PostgreSQL (the preview has a PostgreSQL list in
    `design-preview/postgresql-types.ts`); CO-03.3 needs an
    `unknown_type` warning rule in the core
  - CO-04 attributes panel, CO-05 default value kinds, CO-06 auto increment,
    CO-08 unsigned, CO-09 enum values, CO-10 set values, CO-11 arrays,
    CO-15 type change clears attributes (check the SQL exporter for each
    criterion's export part)
  - CO-12 comments: CO-12.1 needs comment text on the canvas (add it to
    `ColumnRender`, a core interface change); CO-12.3 shows comments under
    rows, which changes table heights, so the core's index heights and the
    canvas geometry must agree
  - CO-13 reorder (drag grip and Alt+arrows, `column.move`; the preview's
    `column-drag.svelte.ts` is a start), CO-14 delete (core cascade exists),
    CO-17 (canvas row and list item highlight already follow
    `SelectionState.selectedColumnId`; needs a test), CO-18.1 default
    lengths, CO-18.2 (core done, needs the UI test), CO-19 clipboard in
    text fields (needs a test)
- The Tables list is not virtualized yet (`virtua`, NV-02)

## Update log

- 2026-11-30: worktree started; read the plan, the spike and the preview;
  owner chose to keep the preview route as is.
- 2026-11-30: canvas foundation and tables built; canvas spec passes locally.
- 2026-11-30: tables spec, unit tests, docs and changelog; all local checks
  and the Playwright suite pass; columns left for the next worktree.
- 2026-12-01: owner approved commit and push; committed the canvas foundation.
- 2026-12-01: committed tables; pushing the branch.
- 2026-12-01: pushed, opened pull request #364; fixed the wiki links the docs check flagged.
