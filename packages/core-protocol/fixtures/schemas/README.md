# Schema fixtures

Shared cases for tables in several schemas (DB-09.4 to DB-09.7), read by both
cores' tests.

- `<dialect>.sql`: a script with `CREATE SCHEMA`, the table name `users` in the
  default schema and in two others, indexes, a foreign key to each `users` and,
  on PostgreSQL, a named enum in a schema and `core` beside `"Core"`, which are
  two schemas there. SQL Server's script writes one schema in two cases, which
  is one.
- `<dialect>.json`: what the import reads from it (`schemas`, `tables` with
  their schema, `foreign_keys` with both tables), the SQL export of that
  diagram (`exported_sql`), and after a change to MySQL the issues that name
  schemas (`issues_on_mysql`) and the SQL export (`exported_sql_on_mysql`).
  Changing back keeps every table's schema.

CI's `sql` job runs `exported_sql` on PostgreSQL and SQL Server.

- TypeScript: `export/schemas.test.ts` and `export/sql-on-databases.test.ts` in
  `apps/web/src/lib/core/ts-core/`
- Rust: `crates/dbtablesketch-core/tests/schema_fixtures.rs`

To rewrite the `<dialect>.json` files after a deliberate change to the
TypeScript core, run from `apps/web` and read the difference:

```
WRITE_SCHEMA_FIXTURES=1 bunx --bun vitest run src/lib/core/ts-core/export/schemas.test.ts
```
