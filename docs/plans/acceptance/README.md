# Acceptance criteria

How we know a feature is really complete. Copied from our SendMock project
(`https://github.com/shibbirweb/sendmock/blob/develop/docs/plan/acceptance/README.md`)
and adapted.

Every feature has a stable ID and a list of numbered, testable acceptance
criteria. A feature is accepted only when every criterion is met, each one is
proven by an automated test that runs in GitHub Actions, and the Definition
of Done below holds.

Project status lives in [PROGRESS.md](../PROGRESS.md); this folder tracks
feature completeness.

## Files

Criteria are written per phase, before the phase starts. One file per area
group (created when its first feature is planned):

| File | Areas (prefixes) |
| --- | --- |
| `01-canvas-editor.md` | Canvas (CV), tables (TB), columns (CO), databases and types (DB), indexes (IX), relationships (RL), groups (GR), sticky notes (SN), selection and history (SE), panels and navigation (NV) |
| `02-diagrams-and-storage.md` | Diagram management (DM), playground and static mode (PG), version history (VH), accounts (AC) |
| `03-import-export.md` | Import (IM), export (EX), docs / data dictionary (DC), tools (TL) |
| `04-code-mode.md` | Code mode (CM) |
| `05-sharing-teams.md` | Sharing (SH), teams (TM), real-time (RT), discussions (DS), proposals (PR) |
| `06-ai-api.md` | AI (AI), AI links (AL), REST API (AP), MCP (MC) |
| `07-platform.md` | Core (CR), performance (PF), theme and access (TH), server mode (SV), templates (TP) |
| `08-distribution-website.md` | Distribution and releases (DR), website (WS) |

## IDs

- Feature IDs are the IDs in `02-feature-inventory.md` and
  `05-code-mode.md` (for example `TB-11` table resizing, `CM-04` canvas to
  code sync), including section 30 "Our additions" (CR, PF, TH, SV, DR, WS
  and the extra editor IDs). A new feature gets its ID in the inventory
  first
- Criterion ID: feature ID plus a number, for example `TB-11.2`
- IDs never change or get reused. A dropped criterion is struck through with
  a reason, not deleted; new criteria get the next free number

Format (as in SendMock):

```markdown
## TB-11 Resize a table

Phase 1. Plan: [02-feature-inventory.md](../02-feature-inventory.md#2-tables).

- [ ] TB-11.1 Dragging a table's right edge changes its width; the width is
  saved in `layout.tables[id].width` and restored on reload.
- [ ] TB-11.2 Width never goes below the space the longest column name and
  type need.
```

## Definition of Done (every feature)

On top of its own criteria, a feature is done only when:

1. Every acceptance criterion is ticked (each has a passing automated test).
2. It works in static mode, and in server mode when the feature exists
   there (see the mode table in `03-feature-scope.md`).
3. From Phase 4, schema operations are reachable through the REST API and
   MCP as well as the UI.
4. Tests cover the main path, edge cases and errors at every layer touched.
5. A user-visible change has its `CHANGELOG.md` line under `[Unreleased]`.
   User docs (`docs/wiki/`) and generated references are written for the
   first stable release, covering every feature then (owner, 2026-12-03);
   feature pull requests before it leave `docs/wiki/` as it is.
6. Security defaults hold (no secrets exposed, safe defaults in server
   mode).
7. Size and performance budgets still pass (WASM size, D11 targets).
8. Accessibility checks pass for any UI it adds.
9. It has shipped in at least one beta release and no open bug blocks it.

## Proving criteria with tests

- Every test that proves a criterion names its ID:
  - Rust: a comment directly above the test, `// AC: TB-11.1`
  - Vitest and Playwright: the ID at the start of the test title,
    `test("TB-11.1 resizing a table saves its width", ...)`
- `bun scripts/acceptance.ts` reads this folder and the test suites and
  reports which criteria have tests; with `--reports <dir>` it also reads
  JUnit reports and says which passed in that run (the CI `acceptance` job)
- CI fails when a feature marked `Accepted` has a criterion that is not
  ticked or has no passing test, a ticked criterion has no test naming it, a
  test names an ID that does not exist, or the status line or table below
  disagrees with the files

## How to tick

- Tick a criterion (`- [x] TB-11.1 ...`) in the pull request that adds its
  passing test, with the pull request number at the end: `(#42)`
- When all criteria are ticked and the Definition of Done holds, set the
  feature's status to `Accepted` with the date
- Status values: `Not started`, `In progress`, `Accepted`, `Dropped`
- A scope change updates the plan doc first, then the criteria here, then
  [PROGRESS.md](../PROGRESS.md)

## Status

**Accepted: 187 / 278 features, 808 / 1092 criteria ticked.** `bun scripts/acceptance.ts` fails when this line disagrees with the acceptance files.

Criteria exist for Phase 0, Phase 1, Phase 1b and Phase 2, and for teams, access, email, single sign-on, real-time editing and discussions of Phase 3; later phases get theirs before they start.

| Feature | Name | Phase | Criteria | Status |
| --- | --- | --- | --- | --- |
| [CV-01](01-canvas-editor.md#cv-01-infinite-canvas-with-pan-and-zoom) | Infinite canvas with pan and zoom | Phase 1 | 4 | Accepted 2026-12-24 |
| [CV-02](01-canvas-editor.md#cv-02-grid-background) | Grid background | Phase 1 | 3 | Accepted 2026-12-24 |
| [CV-03](01-canvas-editor.md#cv-03-viewport-culling) | Viewport culling | Phase 1 | 3 | Accepted 2026-12-24 |
| [CV-04](01-canvas-editor.md#cv-04-minimap) | Minimap | Phase 1 | 3 | Accepted 2026-12-24 |
| [CV-05](01-canvas-editor.md#cv-05-auto-layout-and-reset-all-positions) | Auto layout and Reset all positions | Phase 1 | 3 | Accepted 2026-12-24 |
| [CV-06](01-canvas-editor.md#cv-06-imported-tables-land-as-one-block) | Imported tables land as one block | Phase 2 | 3 | Accepted 2026-12-24 |
| [CV-07](01-canvas-editor.md#cv-07-hover-outline) | Hover outline | Phase 1 | 1 | Accepted 2026-12-24 |
| [CV-08](01-canvas-editor.md#cv-08-locate-highlight) | Locate highlight | Phase 1 | 2 | Accepted 2026-12-24 |
| [CV-09](01-canvas-editor.md#cv-09-highlight-attached-relationships) | Highlight attached relationships | Phase 1 | 1 | Accepted 2026-12-24 |
| [CV-10](01-canvas-editor.md#cv-10-selection-survives-panning) | Selection survives panning | Phase 1 | 1 | Accepted 2026-12-24 |
| [CV-11](01-canvas-editor.md#cv-11-add-new-toolbar) | Add new toolbar | Phase 1 | 1 | Accepted 2026-12-24 |
| [CV-12](01-canvas-editor.md#cv-12-collapse-all-tables) | Collapse all tables | Phase 1 | 2 | Accepted 2026-12-24 |
| [CV-13](01-canvas-editor.md#cv-13-double-click-to-rename) | Double-click to rename | Phase 1 | 2 | Accepted 2026-12-24 |
| [CV-14](01-canvas-editor.md#cv-14-snap-to-grid) | Snap to grid | Phase 1 | 3 | Accepted 2026-12-24 |
| [CV-15](01-canvas-editor.md#cv-15-fullscreen-toggle) | Fullscreen toggle | Phase 1 | 2 | Accepted 2026-12-24 |
| [CV-16](01-canvas-editor.md#cv-16-batched-loading) | Batched loading | Phase 1 | 2 | Accepted 2026-12-24 |
| [CV-17](01-canvas-editor.md#cv-17-fit-zoom-keys-and-space-to-pan) | Fit, zoom keys and Space to pan | Phase 1 | 4 | Accepted 2026-12-24 |
| [CV-18](01-canvas-editor.md#cv-18-selected-table-to-the-front) | Selected table to the front | Phase 1 | 1 | Accepted 2026-12-24 |
| [CV-19](01-canvas-editor.md#cv-19-matches-the-design-preview) | Matches the design preview | Phase 1 | 4 | Accepted 2026-12-24 |
| [CV-20](01-canvas-editor.md#cv-20-presentation-mode) | Presentation mode | Phase 1 | 9 | Accepted 2026-12-24 |
| [CV-21](01-canvas-editor.md#cv-21-focus-mode) | Focus mode | Phase 1 | 1 | Accepted 2026-12-24 |
| [CV-22](01-canvas-editor.md#cv-22-column-display) | Column display | Phase 1 | 1 | Accepted 2026-12-24 |
| [CV-23](01-canvas-editor.md#cv-23-issue-badges-on-tables) | Issue badges on tables | Phase 1 | 1 | Accepted 2026-12-24 |
| [CV-24](01-canvas-editor.md#cv-24-first-run-tips) | First-run tips | Phase 1 | 1 | Accepted 2026-12-24 |
| [CV-25](01-canvas-editor.md#cv-25-optimized-view) | Optimized view | Phase 1 | 4 | Accepted 2026-12-24 |
| [TB-01](01-canvas-editor.md#tb-01-add-a-table) | Add a table | Phase 1 | 3 | Accepted 2026-12-24 |
| [TB-02](01-canvas-editor.md#tb-02-new-table-defaults) | New table defaults | Phase 1 | 2 | Accepted 2026-12-24 |
| [TB-03](01-canvas-editor.md#tb-03-rename-a-table) | Rename a table | Phase 1 | 2 | Accepted 2026-12-24 |
| [TB-04](01-canvas-editor.md#tb-04-table-colors) | Table colors | Phase 1 | 3 | Accepted 2026-12-24 |
| [TB-05](01-canvas-editor.md#tb-05-table-comment) | Table comment | Phase 1 | 2 | Accepted 2026-12-24 |
| [TB-06](01-canvas-editor.md#tb-06-duplicate-a-table) | Duplicate a table | Phase 1 | 2 | Accepted 2026-12-24 |
| [TB-07](01-canvas-editor.md#tb-07-delete-a-table) | Delete a table | Phase 1 | 2 | Accepted 2026-12-24 |
| [TB-08](01-canvas-editor.md#tb-08-drop-onto-a-group) | Drop onto a group | Phase 1 | 0 | Dropped |
| [TB-09](01-canvas-editor.md#tb-09-rename-keeps-relationships) | Rename keeps relationships | Phase 1 | 1 | Accepted 2026-12-24 |
| [TB-10](01-canvas-editor.md#tb-10-expand-and-collapse-in-the-panel) | Expand and collapse in the panel | Phase 1 | 2 | Accepted 2026-12-24 |
| [TB-11](01-canvas-editor.md#tb-11-resize-a-table) | Resize a table | Phase 1 | 3 | Accepted 2026-12-24 |
| [TB-12](01-canvas-editor.md#tb-12-default-name-for-an-empty-name) | Default name for an empty name | Phase 1 | 1 | Accepted 2026-12-24 |
| [TB-13](01-canvas-editor.md#tb-13-collapse-a-table-on-the-canvas) | Collapse a table on the canvas | Phase 1 | 1 | Accepted 2026-12-24 |
| [TB-14](01-canvas-editor.md#tb-14-locked-tables) | Locked tables | Phase 1 | 1 | Accepted 2026-12-24 |
| [CO-01](01-canvas-editor.md#co-01-add-a-column) | Add a column | Phase 1 | 2 | Accepted 2026-12-24 |
| [CO-02](01-canvas-editor.md#co-02-inline-column-controls) | Inline column controls | Phase 1 | 3 | Accepted 2026-12-24 |
| [CO-03](01-canvas-editor.md#co-03-data-type-picker) | Data type picker | Phase 1 | 3 | Accepted 2026-12-24 |
| [CO-04](01-canvas-editor.md#co-04-attributes-panel) | Attributes panel | Phase 1 | 3 | Accepted 2026-12-24 |
| [CO-05](01-canvas-editor.md#co-05-default-value-with-inferred-kind) | Default value with inferred kind | Phase 1 | 3 | Accepted 2026-12-24 |
| [CO-06](01-canvas-editor.md#co-06-auto-increment) | Auto increment | Phase 1 | 2 | Accepted 2026-12-24 |
| [CO-07](01-canvas-editor.md#co-07-identity) | Identity | Phase 2 | 6 | Not started |
| [CO-08](01-canvas-editor.md#co-08-unsigned) | Unsigned | Phase 1 | 1 | Accepted 2026-12-24 |
| [CO-09](01-canvas-editor.md#co-09-enum-values) | Enum values | Phase 1 | 6 | Accepted 2026-12-24 |
| [CO-10](01-canvas-editor.md#co-10-set-values) | Set values | Phase 1 | 1 | Accepted 2026-12-24 |
| [CO-11](01-canvas-editor.md#co-11-array-types) | Array types | Phase 1 | 1 | Accepted 2026-12-24 |
| [CO-12](01-canvas-editor.md#co-12-column-comment) | Column comment | Phase 1 | 4 | Accepted 2026-12-24 |
| [CO-13](01-canvas-editor.md#co-13-reorder-columns) | Reorder columns | Phase 1 | 3 | Accepted 2026-12-24 |
| [CO-14](01-canvas-editor.md#co-14-delete-a-column) | Delete a column | Phase 1 | 2 | Accepted 2026-12-24 |
| [CO-15](01-canvas-editor.md#co-15-type-change-clears-attributes) | Type change clears attributes | Phase 1 | 1 | Accepted 2026-12-24 |
| [CO-16](01-canvas-editor.md#co-16-copy-a-link-to-a-column) | Copy a link to a column | Phase 2 | 2 | In progress |
| [CO-17](01-canvas-editor.md#co-17-selected-column-highlight) | Selected column highlight | Phase 1 | 1 | Accepted 2026-12-24 |
| [CO-18](01-canvas-editor.md#co-18-default-lengths-and-default-column-type) | Default lengths and default column type | Phase 1 | 2 | Accepted 2026-12-24 |
| [CO-19](01-canvas-editor.md#co-19-clipboard-in-text-fields) | Clipboard in text fields | Phase 1 | 1 | Accepted 2026-12-24 |
| [CO-20](01-canvas-editor.md#co-20-check-constraints) | CHECK constraints | Phase 2 | 7 | In progress |
| [CO-21](01-canvas-editor.md#co-21-column-templates) | Column templates | Phase 1 | 1 | Accepted 2026-12-24 |
| [DB-01](01-canvas-editor.md#db-01-diagram-dialect) | Diagram dialect | Phase 1 | 1 | Accepted 2026-12-24 |
| [DB-02](01-canvas-editor.md#db-02-mariadb-listed-as-supported) | MariaDB listed as supported | Phase 2 | 4 | Accepted 2026-12-24 |
| [DB-03](01-canvas-editor.md#db-03-hosted-database-variants) | Hosted database variants | Phase 1 | 1 | Accepted 2026-12-24 |
| [DB-04](01-canvas-editor.md#db-04-dialect-drives-types-and-parsing) | Dialect drives types and parsing | Phase 1 | 1 | Accepted 2026-12-24 |
| [DB-05](01-canvas-editor.md#db-05-dialect-from-the-url-or-the-sql) | Dialect from the URL or the SQL | Phase 1 | 2 | Accepted 2026-12-24 |
| [DB-06](01-canvas-editor.md#db-06-type-catalog) | Type catalog | Phase 1 | 2 | Accepted 2026-12-24 |
| [DB-07](01-canvas-editor.md#db-07-explicit-types) | Explicit types | Phase 1 | 1 | Accepted 2026-12-24 |
| [DB-08](01-canvas-editor.md#db-08-dialect-detection-hints) | Dialect detection hints | Phase 1 | 1 | Accepted 2026-12-24 |
| [DB-09](01-canvas-editor.md#db-09-schemas) | Schemas | Phase 2 | 7 | In progress |
| [DB-10](01-canvas-editor.md#db-10-sqlite) | SQLite | Phase 2 | 8 | Accepted 2026-12-24 |
| [DB-11](01-canvas-editor.md#db-11-mariadb-as-its-own-dialect) | MariaDB as its own dialect | Phase 2 | 4 | Accepted 2026-12-24 |
| [DB-14](01-canvas-editor.md#db-14-change-the-diagrams-dialect) | Change the diagram's dialect | Phase 1 | 2 | Accepted 2026-12-24 |
| [DB-15](01-canvas-editor.md#db-15-sql-server-as-a-diagram-dialect) | SQL Server as a diagram dialect | Phase 2 | 9 | In progress |
| [IX-01](01-canvas-editor.md#ix-01-single-column-index-from-the-key-type) | Single-column index from the key type | Phase 1 | 1 | Accepted 2026-12-24 |
| [IX-02](01-canvas-editor.md#ix-02-composite-index) | Composite index | Phase 1 | 2 | Accepted 2026-12-24 |
| [IX-03](01-canvas-editor.md#ix-03-index-section) | Index section | Phase 1 | 1 | Accepted 2026-12-24 |
| [IX-04](01-canvas-editor.md#ix-04-add-index-to-the-right-table) | Add index to the right table | Phase 1 | 1 | Accepted 2026-12-24 |
| [IX-05](01-canvas-editor.md#ix-05-long-index-names) | Long index names | Phase 1 | 1 | Accepted 2026-12-24 |
| [RL-01](01-canvas-editor.md#rl-01-draw-a-relationship) | Draw a relationship | Phase 1 | 3 | Accepted 2026-12-24 |
| [RL-02](01-canvas-editor.md#rl-02-relationship-kinds) | Relationship kinds | Phase 1 | 1 | Accepted 2026-12-24 |
| [RL-03](01-canvas-editor.md#rl-03-relationship-popup) | Relationship popup | Phase 1 | 2 | Accepted 2026-12-24 |
| [RL-04](01-canvas-editor.md#rl-04-selected-relationship) | Selected relationship | Phase 1 | 3 | Accepted 2026-12-24 |
| [RL-05](01-canvas-editor.md#rl-05-delete-from-the-context-menu) | Delete from the context menu | Phase 1 | 1 | Accepted 2026-12-24 |
| [RL-06](01-canvas-editor.md#rl-06-foreign-keys-import-as-relationships) | Foreign keys import as relationships | Phase 1 | 1 | Accepted 2026-12-24 |
| [RL-07](01-canvas-editor.md#rl-07-on-delete-and-on-update) | On delete and on update | Phase 1 | 2 | Accepted 2026-12-24 |
| [RL-08](01-canvas-editor.md#rl-08-several-relationships-on-one-column) | Several relationships on one column | Phase 1 | 2 | Accepted 2026-12-24 |
| [RL-09](01-canvas-editor.md#rl-09-automatic-routing) | Automatic routing | Phase 1 | 2 | Accepted 2026-12-24 |
| [RL-10](01-canvas-editor.md#rl-10-line-notation) | Line notation | Phase 1 | 3 | Accepted 2026-12-24 |
| [RL-12](01-canvas-editor.md#rl-12-shape-a-line-by-hand) | Shape a line by hand | Phase 1 | 6 | Accepted 2026-12-24 |
| [RL-13](01-canvas-editor.md#rl-13-line-colors) | Line colors | Phase 1 | 3 | Accepted 2026-12-24 |
| [GR-01](01-canvas-editor.md#gr-01-create-a-group) | Create a group | Phase 1 | 2 | Accepted 2026-12-24 |
| [GR-02](01-canvas-editor.md#gr-02-add-and-remove-members) | Add and remove members | Phase 1 | 1 | Accepted 2026-12-24 |
| [GR-03](01-canvas-editor.md#gr-03-move-and-collapse) | Move and collapse | Phase 1 | 2 | Accepted 2026-12-24 |
| [GR-04](01-canvas-editor.md#gr-04-membership-rules) | Membership rules | Phase 1 | 1 | Accepted 2026-12-24 |
| [GR-05](01-canvas-editor.md#gr-05-group-actions) | Group actions | Phase 1 | 2 | Accepted 2026-12-24 |
| [GR-06](01-canvas-editor.md#gr-06-groups-are-visual-only) | Groups are visual only | Phase 1 | 1 | Accepted 2026-12-24 |
| [GR-07](01-canvas-editor.md#gr-07-create-group-shortcut) | Create group shortcut | Phase 1 | 1 | Accepted 2026-12-24 |
| [GR-08](01-canvas-editor.md#gr-08-group-comment-and-collapsed-state) | Group comment and collapsed state | Phase 1 | 0 | Dropped |
| [GR-09](01-canvas-editor.md#gr-09-group-toolbar-and-settings) | Group toolbar and settings | Phase 1 | 4 | Accepted 2026-12-24 |
| [GR-10](01-canvas-editor.md#gr-10-group-order-in-the-tables-list) | Group order in the Tables list | Phase 1 | 1 | Accepted 2026-12-24 |
| [SN-01](01-canvas-editor.md#sn-01-add-a-note) | Add a note | Phase 1 | 1 | Accepted 2026-12-24 |
| [SN-02](01-canvas-editor.md#sn-02-note-colors) | Note colors | Phase 1 | 1 | Accepted 2026-12-24 |
| [SN-03](01-canvas-editor.md#sn-03-note-font-sizes) | Note font sizes | Phase 1 | 1 | Accepted 2026-12-24 |
| [SN-04](01-canvas-editor.md#sn-04-resize-notes) | Resize notes | Phase 1 | 1 | Accepted 2026-12-24 |
| [SN-05](01-canvas-editor.md#sn-05-notes-are-visual-only) | Notes are visual only | Phase 1 | 1 | Accepted 2026-12-24 |
| [SE-01](01-canvas-editor.md#se-01-multi-select) | Multi-select | Phase 1 | 4 | Accepted 2026-12-24 |
| [SE-02](01-canvas-editor.md#se-02-select-all) | Select all | Phase 1 | 1 | Accepted 2026-12-24 |
| [SE-03](01-canvas-editor.md#se-03-cut-copy-paste-duplicate) | Cut, copy, paste, duplicate | Phase 1 | 4 | Accepted 2026-12-24 |
| [SE-04](01-canvas-editor.md#se-04-undo-and-redo) | Undo and redo | Phase 1 | 4 | Accepted 2026-12-24 |
| [SE-05](01-canvas-editor.md#se-05-context-menus) | Context menus | Phase 1 | 4 | Accepted 2026-12-24 |
| [SE-06](01-canvas-editor.md#se-06-bulk-inspector) | Bulk inspector | Phase 1 | 2 | Accepted 2026-12-24 |
| [SE-07](01-canvas-editor.md#se-07-bulk-color) | Bulk color | Phase 1 | 0 | Dropped |
| [SE-08](01-canvas-editor.md#se-08-locate-selection) | Locate selection | Phase 1 | 1 | Accepted 2026-12-24 |
| [SE-09](01-canvas-editor.md#se-09-escape-and-delete-keys) | Escape and delete keys | Phase 1 | 1 | Accepted 2026-12-24 |
| [SE-10](01-canvas-editor.md#se-10-arrange) | Arrange | Phase 1 | 1 | Accepted 2026-12-24 |
| [SE-11](01-canvas-editor.md#se-11-nudge-with-arrow-keys) | Nudge with arrow keys | Phase 1 | 1 | Accepted 2026-12-24 |
| [NV-01](01-canvas-editor.md#nv-01-left-panel) | Left panel | Phase 1 | 1 | Accepted 2026-12-24 |
| [NV-02](01-canvas-editor.md#nv-02-locate-from-the-tables-panel) | Locate from the tables panel | Phase 1 | 4 | Accepted 2026-12-24 |
| [NV-03](01-canvas-editor.md#nv-03-command-palette) | Command palette | Phase 1 | 1 | Accepted 2026-12-24 |
| [NV-04](01-canvas-editor.md#nv-04-right-panel) | Right panel | Phase 2 | 3 | Accepted 2026-12-24 |
| [NV-05](01-canvas-editor.md#nv-05-menu-bar) | Menu bar | Phase 1 | 2 | Accepted 2026-12-24 |
| [NV-06](01-canvas-editor.md#nv-06-click-tooltips) | Click tooltips | Phase 1 | 1 | Accepted 2026-12-24 |
| [NV-07](01-canvas-editor.md#nv-07-search) | Search | Phase 1 | 2 | Accepted 2026-12-24 |
| [NV-08](01-canvas-editor.md#nv-08-switch-between-diagrams) | Switch between diagrams | Phase 2 | 4 | Not started |
| [NV-09](01-canvas-editor.md#nv-09-shortcut-scopes) | Shortcut scopes | Phase 1 | 2 | Accepted 2026-12-24 |
| [NV-11](01-canvas-editor.md#nv-11-keyboard-shortcuts-sheet) | Keyboard shortcuts sheet | Phase 1 | 1 | Accepted 2026-12-24 |
| [DM-01](02-diagrams-and-storage.md#dm-01-dashboard-listing-diagrams) | Dashboard listing diagrams | Phase 1b | 8 | Accepted 2026-12-24 |
| [DM-02](02-diagrams-and-storage.md#dm-02-folders) | Folders | Phase 3 | 6 | Not started |
| [DM-03](02-diagrams-and-storage.md#dm-03-save-button-and-autosave) | Save button and autosave | Phase 1b | 7 | Accepted 2026-12-24 |
| [DM-04](02-diagrams-and-storage.md#dm-04-make-a-copy) | Make a copy | Phase 1 | 2 | Accepted 2026-12-24 |
| [DM-05](02-diagrams-and-storage.md#dm-05-diagram-settings-dialog) | Diagram settings dialog | Phase 1b | 7 | Accepted 2026-12-24 |
| [DM-06](02-diagrams-and-storage.md#dm-06-several-teams) | Several teams | Phase 3 | 7 | Not started |
| [DM-07](02-diagrams-and-storage.md#dm-07-launchpad) | Launchpad | Phase 1b | 6 | Accepted 2026-12-24 |
| [DM-08](02-diagrams-and-storage.md#dm-08-diagram-name-and-description) | Diagram name and description | Phase 1b | 5 | Accepted 2026-12-24 |
| [DM-09](02-diagrams-and-storage.md#dm-09-visibility-badge) | Visibility badge | Phase 2 | 4 | In progress |
| [DM-10](02-diagrams-and-storage.md#dm-10-favorite-diagrams) | Favorite diagrams | Phase 1b | 4 | Accepted 2026-12-24 |
| [DM-11](02-diagrams-and-storage.md#dm-11-diagram-cards) | Diagram cards | Phase 1b | 6 | Accepted 2026-12-24 |
| [PG-01](02-diagrams-and-storage.md#pg-01-server-playground-without-an-account) | Server playground without an account | Phase 2 | 5 | In progress |
| [PG-02](02-diagrams-and-storage.md#pg-02-optional-table-cap-in-the-playground) | Optional table cap in the playground | Phase 2 | 4 | In progress |
| [PG-03](02-diagrams-and-storage.md#pg-03-save-a-playground-diagram-to-an-account) | Save a playground diagram to an account | Phase 2 | 4 | In progress |
| [PG-04](02-diagrams-and-storage.md#pg-04-open-a-diagram-from-a-link) | Open a diagram from a link | Phase 2 | 6 | In progress |
| [PG-05](02-diagrams-and-storage.md#pg-05-optional-expiry-for-snapshot-links) | Optional expiry for snapshot links | Phase 2 | 4 | Not started |
| [PG-06](02-diagrams-and-storage.md#pg-06-imports-without-an-account) | Imports without an account | Phase 2 | 2 | In progress |
| [PG-07](02-diagrams-and-storage.md#pg-07-snapshot-links-without-an-account) | Snapshot links without an account | Phase 2 | 6 | Not started |
| [PG-08](02-diagrams-and-storage.md#pg-08-save-to-browser-storage) | Save to browser storage | Phase 1 | 9 | Accepted 2026-12-24 |
| [PG-09](02-diagrams-and-storage.md#pg-09-open-upload-and-save-to-file) | Open, upload and save to file | Phase 1 | 10 | Accepted 2026-12-24 |
| [PG-10](02-diagrams-and-storage.md#pg-10-static-mode-on-github-pages) | Static mode on GitHub Pages | Phase 1 | 3 | Accepted 2026-12-24 |
| [PG-11](02-diagrams-and-storage.md#pg-11-save-as-dialog) | Save as dialog | Phase 1 | 4 | Accepted 2026-12-24 |
| [PG-17](02-diagrams-and-storage.md#pg-17-autosave-for-browser-and-linked-files) | Autosave for browser and linked files | Phase 1 | 4 | Accepted 2026-12-24 |
| [VH-01](02-diagrams-and-storage.md#vh-01-tag-a-version) | Tag a version | Phase 2 | 5 | Accepted 2026-12-24 |
| [VH-02](02-diagrams-and-storage.md#vh-02-history-panel) | History panel | Phase 2 | 4 | In progress |
| [VH-03](02-diagrams-and-storage.md#vh-03-preview-a-version) | Preview a version | Phase 2 | 3 | In progress |
| [VH-04](02-diagrams-and-storage.md#vh-04-restore-a-version) | Restore a version | Phase 2 | 4 | Accepted 2026-12-24 |
| [VH-05](02-diagrams-and-storage.md#vh-05-canvas-compare-mode) | Canvas compare mode | Phase 2 | 4 | In progress |
| [VH-06](02-diagrams-and-storage.md#vh-06-version-history-of-a-public-diagram) | Version history of a public diagram | Phase 2 | 3 | In progress |
| [VH-08](02-diagrams-and-storage.md#vh-08-compare-two-versions-side-by-side) | Compare two versions side by side | Phase 2 | 3 | In progress |
| [AC-01](02-diagrams-and-storage.md#ac-01-sign-up-log-in-profile-manage-account) | Sign up, log in, profile, manage account | Phase 1b | 8 | Accepted 2026-12-24 |
| [AC-02](02-diagrams-and-storage.md#ac-02-delete-account) | Delete account | Phase 1b | 5 | Accepted 2026-12-24 |
| [AC-05](02-diagrams-and-storage.md#ac-05-password-reset-by-email) | Password reset by email | Phase 3 | 6 | Not started |
| [AC-06](02-diagrams-and-storage.md#ac-06-email-notifications) | Email notifications | Phase 3 | 7 | Not started |
| [IM-01](03-import-export.md#im-01-import-entry-and-sources) | Import entry and sources | Phase 1 | 2 | Accepted 2026-12-24 |
| [IM-02](03-import-export.md#im-02-format-detection) | Format detection | Phase 1 | 1 | Accepted 2026-12-24 |
| [IM-03](03-import-export.md#im-03-name-clashes-and-undo) | Name clashes and undo | Phase 1 | 3 | Accepted 2026-12-24 |
| [IM-04](03-import-export.md#im-04-import-log) | Import log | Phase 1 | 1 | Accepted 2026-12-24 |
| [IM-05](03-import-export.md#im-05-sql-ddl-import) | SQL DDL import | Phase 1 | 6 | In progress |
| [IM-06](03-import-export.md#im-06-skipped-statements-and-size-limit) | Skipped statements and size limit | Phase 1 | 2 | Accepted 2026-12-24 |
| [IM-07](03-import-export.md#im-07-importer-edge-cases) | Importer edge cases | Phase 1 | 1 | Accepted 2026-12-24 |
| [IM-08](03-import-export.md#im-08-dump-commands-in-the-import-help) | Dump commands in the import help | Phase 2 | 3 | Accepted 2026-12-24 |
| [IM-09](03-import-export.md#im-09-dbml-import) | DBML import | Phase 2 | 7 | Accepted 2026-12-24 |
| [IM-10](03-import-export.md#im-10-rails-schemarb-import) | Rails schema.rb import | Phase 2 | 7 | Accepted 2026-12-24 |
| [IM-11](03-import-export.md#im-11-our-json-format-import) | Our JSON format import | Phase 2 | 5 | Accepted 2026-12-24 |
| [IM-12](03-import-export.md#im-12-quick-tools-pages) | Quick tools pages | Phase 2 | 4 | In progress |
| [IM-13](03-import-export.md#im-13-imported-foreign-keys-link-to-existing-tables) | Imported foreign keys link to existing tables | Phase 2 | 4 | Accepted 2026-12-24 |
| [IM-14](03-import-export.md#im-14-multi-step-import-dialog) | Multi-step import dialog | Phase 2 | 6 | Accepted 2026-12-24 |
| [IM-16](03-import-export.md#im-16-import-from-github) | Import from GitHub | Phase 2 | 5 | Accepted 2026-12-24 |
| [EX-01](03-import-export.md#ex-01-export-dialog-with-scope-first) | Export dialog with scope first | Phase 1 | 2 | Accepted 2026-12-24 |
| [EX-02](03-import-export.md#ex-02-sql-ddl-export) | SQL DDL export | Phase 1 | 3 | Accepted 2026-12-24 |
| [EX-06](03-import-export.md#ex-06-json-export) | JSON export | Phase 1 | 1 | Accepted 2026-12-24 |
| [EX-07](03-import-export.md#ex-07-image-export) | Image export | Phase 1 | 5 | Accepted 2026-12-24 |
| [EX-08](03-import-export.md#ex-08-svg-export) | SVG export | Phase 1 | 1 | Accepted 2026-12-24 |
| [EX-03](03-import-export.md#ex-03-laravel-migrations) | Laravel migrations | Phase 2 | 6 | In progress |
| [EX-04](03-import-export.md#ex-04-laravel-blueprint) | Laravel Blueprint | Phase 2 | 6 | In progress |
| [EX-05](03-import-export.md#ex-05-adonisjs-migrations) | AdonisJS migrations | Phase 2 | 6 | Not started |
| [EX-09](03-import-export.md#ex-09-data-dictionary-pdf) | Data dictionary PDF | Phase 2 | 3 | In progress |
| [EX-10](03-import-export.md#ex-10-markdown-for-ai) | Markdown for AI | Phase 2 | 5 | Accepted 2026-12-24 |
| [EX-11](03-import-export.md#ex-11-export-dialog-formats) | Export dialog formats | Phase 2 | 4 | Not started |
| [EX-12](03-import-export.md#ex-12-schema-issue-detection) | Schema issue detection | Phase 1 | 5 | Accepted 2026-12-24 |
| [DC-01](03-import-export.md#dc-01-docs-view-per-diagram) | Docs view per diagram | Phase 2 | 6 | In progress |
| [DC-02](03-import-export.md#dc-02-one-page-per-table) | One page per table | Phase 2 | 5 | In progress |
| [DC-03](03-import-export.md#dc-03-search-and-follow-foreign-keys) | Search and follow foreign keys | Phase 2 | 3 | In progress |
| [DC-04](03-import-export.md#dc-04-copy-a-link-to-a-column) | Copy a link to a column | Phase 2 | 2 | In progress |
| [DC-05](03-import-export.md#dc-05-data-dictionary-pdf) | Data dictionary PDF | Phase 2 | 5 | In progress |
| [DC-06](03-import-export.md#dc-06-public-and-private-docs) | Public and private docs | Phase 2 | 4 | In progress |
| [DC-07](03-import-export.md#dc-07-open-the-docs-from-the-editor) | Open the docs from the editor | Phase 2 | 3 | In progress |
| [TL-01](03-import-export.md#tl-01-sql-formatter) | SQL formatter | Phase 2 | 6 | In progress |
| [CM-01](04-code-mode.md#cm-01-split-view) | Split view | Phase 2 | 6 | In progress |
| [CM-02](04-code-mode.md#cm-02-view-switch) | View switch | Phase 2 | 4 | In progress |
| [CM-03](04-code-mode.md#cm-03-live-sync-from-code) | Live sync from code | Phase 2 | 8 | In progress |
| [CM-04](04-code-mode.md#cm-04-live-sync-from-canvas) | Live sync from canvas | Phase 2 | 7 | In progress |
| [CM-05](04-code-mode.md#cm-05-errors) | Errors | Phase 2 | 6 | In progress |
| [CM-06](04-code-mode.md#cm-06-code-editor-features) | Code editor features | Phase 2 | 4 | In progress |
| [CM-07](04-code-mode.md#cm-07-jump-between-code-and-canvas) | Jump between code and canvas | Phase 2 | 2 | In progress |
| [CM-08](04-code-mode.md#cm-08-format-document) | Format document | Phase 2 | 2 | In progress |
| [CM-09](04-code-mode.md#cm-09-import-fills-the-editor) | Import fills the editor | Phase 2 | 3 | In progress |
| [CM-10](04-code-mode.md#cm-10-export-the-dbml-as-a-file) | Export the DBML as a file | Phase 2 | 3 | In progress |
| [CM-11](04-code-mode.md#cm-11-shareable-dbml-link) | Shareable DBML link | Phase 2 | 3 | In progress |
| [CM-12](04-code-mode.md#cm-12-relationship-names-and-cardinality-labels) | Relationship names and cardinality labels | Phase 2 | 3 | In progress |
| [CM-13](04-code-mode.md#cm-13-where-relationships-are-written) | Where relationships are written | Phase 2 | 5 | Not started |
| [CM-14](04-code-mode.md#cm-14-the-syntax-at-the-top-of-the-code) | The syntax at the top of the code | Phase 2 | 4 | Not started |
| [SH-01](05-sharing-teams.md#sh-01-visibility) | Visibility | Phase 2 | 9 | In progress |
| [SH-02](05-sharing-teams.md#sh-02-manage-access-dialog) | Manage access dialog | Phase 2 | 6 | In progress |
| [SH-03](05-sharing-teams.md#sh-03-embeds) | Embeds | Phase 2 | 7 | In progress |
| [SH-04](05-sharing-teams.md#sh-04-links-for-pull-requests-and-readmes) | Links for pull requests and READMEs | Phase 2 | 5 | In progress |
| [SH-05](05-sharing-teams.md#sh-05-embeds-of-private-diagrams-for-signed-in-viewers) | Embeds of private diagrams for signed-in viewers | Phase 3 | 6 | Not started |
| [TM-01](05-sharing-teams.md#tm-01-teams-members-and-invitations) | Teams, members and invitations | Phase 3 | 9 | Not started |
| [TM-02](05-sharing-teams.md#tm-02-team-roles) | Team roles | Phase 3 | 6 | Not started |
| [TM-03](05-sharing-teams.md#tm-03-access-levels-on-a-diagram) | Access levels on a diagram | Phase 3 | 8 | Not started |
| [TM-04](05-sharing-teams.md#tm-04-grants-to-members-and-user-groups) | Grants to members and user groups | Phase 3 | 7 | Not started |
| [TM-05](05-sharing-teams.md#tm-05-user-groups) | User groups | Phase 3 | 6 | Not started |
| [TM-06](05-sharing-teams.md#tm-06-guests) | Guests | Phase 3 | 6 | Not started |
| [TM-07](05-sharing-teams.md#tm-07-who-manages-access) | Who manages access | Phase 3 | 4 | Not started |
| [TM-08](05-sharing-teams.md#tm-08-single-sign-on) | Single sign-on | Phase 3 | 9 | Not started |
| [TM-09](05-sharing-teams.md#tm-09-invitations-by-email) | Invitations by email | Phase 3 | 5 | Not started |
| [TM-10](05-sharing-teams.md#tm-10-teams-from-the-identity-provider) | Teams from the identity provider | Phase 3 | 6 | Not started |
| [RT-01](05-sharing-teams.md#rt-01-editing-together) | Editing together | Phase 3 | 9 | Not started |
| [RT-02](05-sharing-teams.md#rt-02-who-is-here-cursors-and-selections) | Who is here, cursors and selections | Phase 3 | 9 | Not started |
| [RT-03](05-sharing-teams.md#rt-03-discussions-live) | Discussions live | Phase 3 | 8 | Not started |
| [RT-04](05-sharing-teams.md#rt-04-the-live-connection) | The live connection | Phase 3 | 10 | Not started |
| [RT-05](05-sharing-teams.md#rt-05-undo-of-ones-own-steps) | Undo of one's own steps | Phase 3 | 7 | Not started |
| [RT-06](05-sharing-teams.md#rt-06-code-mode-with-several-people) | Code mode with several people | Phase 3 | 8 | Not started |
| [RT-07](05-sharing-teams.md#rt-07-saving-and-versions-while-live) | Saving and versions while live | Phase 3 | 8 | Not started |
| [DS-01](05-sharing-teams.md#ds-01-threads) | Threads | Phase 3 | 7 | Not started |
| [DS-02](05-sharing-teams.md#ds-02-starting-and-finding-a-thread) | Starting and finding a thread | Phase 3 | 7 | Not started |
| [DS-03](05-sharing-teams.md#ds-03-badges-and-unread) | Badges and unread | Phase 3 | 7 | Not started |
| [DS-04](05-sharing-teams.md#ds-04-resolving) | Resolving | Phase 3 | 4 | Not started |
| [DS-05](05-sharing-teams.md#ds-05-deleted-objects-and-attaching-elsewhere) | Deleted objects and attaching elsewhere | Phase 3 | 5 | Not started |
| [DS-06](05-sharing-teams.md#ds-06-who-may-write-resolve-and-delete) | Who may write, resolve and delete | Phase 3 | 7 | Not started |
| [DS-07](05-sharing-teams.md#ds-07-nothing-about-discussions-in-public) | Nothing about discussions in public | Phase 3 | 6 | Not started |
| [DS-08](05-sharing-teams.md#ds-08-hiding-the-badges) | Hiding the badges | Phase 3 | 3 | Not started |
| [DS-09](05-sharing-teams.md#ds-09-mentions-and-mails) | Mentions and mails | Phase 3 | 7 | Not started |
| [DS-10](05-sharing-teams.md#ds-10-what-a-message-can-hold) | What a message can hold | Phase 3 | 6 | Not started |
| [CR-01](07-platform.md#cr-01-core-protocol-package) | Core protocol package | Phase 0 | 2 | Accepted 2026-12-24 |
| [CR-02](07-platform.md#cr-02-temporary-typescript-core) | Temporary TypeScript core | Phase 1 | 4 | Accepted 2026-12-24 |
| [CR-03](07-platform.md#cr-03-rust-core-crate) | Rust core crate | Phase 1b | 13 | Accepted 2026-12-24 |
| [CR-04](07-platform.md#cr-04-core-compiled-to-wasm) | Core compiled to WASM | Phase 1b | 12 | Accepted 2026-12-24 |
| [CR-05](07-platform.md#cr-05-conformance-test-suite) | Conformance test suite | Phase 1 | 2 | Accepted 2026-12-24 |
| [CR-06](07-platform.md#cr-06-file-format-and-upgrades) | File format and upgrades | Phase 1 | 3 | Accepted 2026-12-24 |
| [PF-01](07-platform.md#pf-01-large-diagram-rendering) | Large diagram rendering | Phase 1 | 6 | Accepted 2026-12-24 |
| [PF-02](07-platform.md#pf-02-memory-and-performance-panel) | Memory and performance panel | Phase 1 | 3 | Accepted 2026-12-24 |
| [PF-03](07-platform.md#pf-03-performance-budgets-in-ci) | Performance budgets in CI | Phase 1 | 2 | Accepted 2026-12-24 |
| [TH-01](07-platform.md#th-01-light-and-dark-theme) | Light and dark theme | Phase 1 | 3 | Accepted 2026-12-24 |
| [TH-04](07-platform.md#th-04-keyboard-and-screen-reader-support) | Keyboard and screen reader support | Phase 1 | 5 | Accepted 2026-12-24 |
| [SV-01](07-platform.md#sv-01-rust-server) | Rust server | Phase 1b | 12 | Accepted 2026-12-24 |
| [SV-02](07-platform.md#sv-02-docker-image) | Docker image | Phase 1b | 9 | Accepted 2026-12-24 |
| [SV-03](07-platform.md#sv-03-first-run-setup) | First-run setup | Phase 1b | 6 | Accepted 2026-12-24 |
| [SV-04](07-platform.md#sv-04-email-and-password-accounts-sessions) | Email and password accounts, sessions | Phase 1b | 15 | Accepted 2026-12-24 |
| [SV-05](07-platform.md#sv-05-instance-settings) | Instance settings | Phase 1b | 8 | Accepted 2026-12-24 |
| [SV-06](07-platform.md#sv-06-server-storage-with-autosave) | Server storage with autosave | Phase 1b | 14 | Accepted 2026-12-24 |
| [SV-07](07-platform.md#sv-07-sqlite-by-default-postgresql-optional) | SQLite by default, PostgreSQL optional | Phase 1b | 8 | Accepted 2026-12-24 |
| [SV-08](07-platform.md#sv-08-update-check) | Update check | Phase 1b | 8 | Accepted 2026-12-24 |
| [SV-09](07-platform.md#sv-09-source-code-link) | Source code link | Phase 1b | 3 | Accepted 2026-12-24 |
| [SV-10](07-platform.md#sv-10-user-management) | User management | Phase 3 | 6 | Not started |
| [SV-11](07-platform.md#sv-11-email-over-smtp) | Email over SMTP | Phase 3 | 8 | Not started |
| [SV-12](07-platform.md#sv-12-audit-log) | Audit log | Phase 3 | 8 | Not started |
| [DR-01](08-distribution-website.md#dr-01-repository-setup) | Repository setup | Phase 0 | 4 | Accepted 2026-12-24 |
| [DR-02](08-distribution-website.md#dr-02-ci-with-gate-jobs) | CI with gate jobs | Phase 0 | 6 | Accepted 2026-12-24 |
| [DR-03](08-distribution-website.md#dr-03-version-script-and-changelog) | Version script and changelog | Phase 0 | 4 | Accepted 2026-12-24 |
| [DR-04](08-distribution-website.md#dr-04-release-workflows) | Release workflows | Phase 1 | 4 | Accepted 2026-12-24 |
| [DR-05](08-distribution-website.md#dr-05-release-build) | Release build | Phase 1b | 9 | Accepted 2026-12-24 |
| [DR-06](08-distribution-website.md#dr-06-acceptance-check) | Acceptance check | Phase 0 | 2 | Accepted 2026-12-24 |
| [DR-07](08-distribution-website.md#dr-07-roadmap-sync) | Roadmap sync | Phase 0 | 4 | Accepted 2026-12-24 |
| [WS-01](08-distribution-website.md#ws-01-website-skeleton-and-pages-deploy) | Website skeleton and Pages deploy | Phase 0 | 3 | Accepted 2026-12-24 |
| [WS-02](08-distribution-website.md#ws-02-landing-page) | Landing page | Phase 1 | 3 | Accepted 2026-12-24 |
| [WS-03](08-distribution-website.md#ws-03-docs-pages-with-search) | Docs pages with search | Phase 1 | 4 | In progress |
| [WS-05](08-distribution-website.md#ws-05-llmstxt-and-install-with-ai) | llms.txt and Install with AI | Phase 1 | 2 | Accepted 2026-12-24 |
| [WS-06](08-distribution-website.md#ws-06-changelog-page) | Changelog page | Phase 1 | 1 | Accepted 2026-12-24 |
| [WS-07](08-distribution-website.md#ws-07-download-page) | Download page | Phase 1b | 9 | Accepted 2026-12-24 |
| [WS-10](08-distribution-website.md#ws-10-website-tests) | Website tests | Phase 1 | 3 | Accepted 2026-12-24 |
