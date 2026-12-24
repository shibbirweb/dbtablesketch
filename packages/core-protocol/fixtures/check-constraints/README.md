# Check constraint fixtures

Shared cases for checks (CO-20.4 to CO-20.6), read by both cores' tests.

- `expressions.json`: the reader of a check's expression. `renames` has the
  expression after a column's new name (`renamed`, the same text when nothing
  in it is the column), `unknown_names` the names that can only be columns and
  are none of the table's.
- `<dialect>.sql`: a script with a check on a column, a named one on a column,
  two checks of the table and one from `ALTER TABLE ... ADD CONSTRAINT`.
- `<dialect>.json`: the checks the import reads from it, on the column or the
  table they are written on (`checks`), and the SQL export of that diagram
  (`exported_sql`).
- `rows.json`: a row every database takes, and for each check a row that
  breaks only that one. CI's `sql` job runs the exported SQL and refuses each.

Tests:

- TypeScript: `operations/check-expressions.test.ts`,
  `export/check-constraints.test.ts` and `export/sql-on-databases.test.ts` in
  `apps/web/src/lib/core/ts-core/`
- Rust: `crates/dbtablesketch-core/src/operations/check_expressions_tests.rs`
  and `crates/dbtablesketch-core/tests/check_constraint_fixtures.rs`

To rewrite the `<dialect>.json` files after a deliberate change to the
TypeScript core, run from `apps/web` and read the difference:

```
WRITE_CHECK_FIXTURES=1 bunx --bun vitest run src/lib/core/ts-core/export/check-constraints.test.ts
```
