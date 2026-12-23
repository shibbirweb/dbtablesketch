# SQL import fixtures

Shared import results for the SQL importer (CR-03.5, CR-03.6): what the
TypeScript importer gives back for each of the 19 SQL fixtures in
`apps/web/src/lib/core/ts-core/import/sql/fixtures/`. Both cores must
read every fixture into exactly this.

- TypeScript: `apps/web/src/lib/core/ts-core/import/sql/import-payloads-fixture.test.ts`
  checks that each file equals the TypeScript importer's result.
- Rust: `crates/dbtablesketch-core/tests/sql_import_payloads.rs` imports
  each fixture with the Rust core and compares the whole result (numbers
  compared as numbers, so `10` and `10.0` are the same).

Each file is named after its fixture's path with `/` as `-`, plus
`.json` (`real-dumps/pagila/postgresql.sql` is
`real-dumps-pagila-postgresql.sql.json`), and holds
`{ "dialect", "payload", "warnings", "skipped" }` as the importer returns
them, before `import.parse` sorts the log by line. The dialect is
detected (no dialect chosen, no diagram dialect). The files are written
with `JSON.stringify(value, null, 1)` and a newline.

The fixtures listed are the ones in
`packages/core-protocol/fixtures/sql-statements/statement-lines.json`.

To rewrite the files after a deliberate change to the TypeScript
importer or a fixture, run from `apps/web`:

```
WRITE_SQL_IMPORT_FIXTURES=1 bunx --bun vitest run src/lib/core/ts-core/import/sql/import-payloads-fixture.test.ts
```

When the Rust test fails, fix the Rust importer, not these files.
