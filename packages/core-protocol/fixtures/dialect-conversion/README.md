# Dialect conversion fixtures

`sqlserver.json` holds what `dialect.change` makes of columns for each of the
eight pairs with SQL Server (DB-15.9):

- `types`: the type name, its parameters, the converted type's text and
  whether it is an exact match. Every catalog name, alias and name in the
  conversion lists is there, bare and with a few parameters, some over SQL
  Server's limits, so not every combination is a type a database takes.
- `defaults`: the new type's name, the default function as written and what it
  becomes. `datetimeoffset` has rows of its own, since its current time does.

- TypeScript: `apps/web/src/lib/core/ts-core/dialect-conversion/conversion-fixtures.test.ts`
  builds and checks the file; `WRITE_DIALECT_CONVERSION_FIXTURES=1` rewrites it.
- Rust: `crates/dbtablesketch-core/src/dialect_conversion/sqlserver_tests.rs`
  converts the same types and defaults and compares.

To write it again after a change to the lists of both cores, in `apps/web`:

```sh
WRITE_DIALECT_CONVERSION_FIXTURES=1 bunx --bun vitest run conversion-fixtures
```
