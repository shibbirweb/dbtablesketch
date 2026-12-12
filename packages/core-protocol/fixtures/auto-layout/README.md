# Auto layout fixtures

Shared cases for Reset all positions (`layout.auto`, CV-05.2): one
`<case>.json` per case, holding `{ document, view, snap_step, operations }`.
`document` is a whole diagram, `view` the session's view options as
`view.set` takes them (`{ show_comments }`), `snap_step` the request's grid
step (or `null` for whole units) and `operations` exactly what the
TypeScript core's `autoLayoutOperations` gives for them: one `layout.move`
for every unlocked table and every note, then a `layout.route` with
`route: null` for each line with a bend or a route. Each file is written as
`JSON.stringify(fixture, null, 1)` and a newline.

The cases: the valid file format fixtures (`empty`, `blog`, `every-field`,
also with comments shown and a snap step), the design preview's online shop
(a bent line and hand-shaped routes, locked tables, with and without a snap
step), and seeded generated diagrams with cycles, self-references, groups
(and a group that does not exist), notes, collapsed and locked tables,
comments, halves and negative positions; `generated-200-tables` has the
PF-03.1 table count (`autoLayout.tableCount` in `performance-budgets.json`).

- TypeScript: `apps/web/src/lib/core/ts-core/auto-layout-fixtures.test.ts`
  builds the cases and checks the files; `WRITE_AUTO_LAYOUT_FIXTURES=1`
  rewrites them.
- Rust: `crates/dbtablesketch-core/tests/auto_layout_fixtures.rs` lays each
  document out and compares its operations with the file, positions within
  1 pixel and everything else exactly (CR-03.10), sends each case through
  `layout.auto`, and times the 200-table case against
  `autoLayout.milliseconds`.

To change the layout, change both cores, rewrite the files from the
TypeScript core; then both tests must pass.
