# Identity column fixtures

Shared cases for SQL Server's identity columns (CO-07), read by both cores'
tests.

- `cases.json`: a table `orders` with the given columns, operations on it and
  the columns they leave (`after`), or the `error` that refuses them. The
  fields of a column that are not written are off. A change of dialect also
  has the old and new type of each column it lists (`listed`). Undo gives
  every table back as it was.
- `round-trip.sql`: a script whose import and export give the same text
  (CO-07.5). CI's `sql` job runs it on SQL Server.

Tests:

- TypeScript: `operations/identity-columns.test.ts`,
  `export/sqlserver-sql.test.ts` and `export/sqlserver-on-database.test.ts` in
  `apps/web/src/lib/core/ts-core/`
- Rust: `crates/dbtablesketch-core/tests/identity_column_fixtures.rs`
