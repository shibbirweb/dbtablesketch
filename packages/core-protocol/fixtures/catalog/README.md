# Catalog fixtures

Shared answers for `catalog.get`: one `<dialect>.json` for each of the five
dialects, holding exactly what the TypeScript core's `typeCatalog` gives
(types with aliases, params, families, attributes, descriptions and
`is_listed: false` for search only types, then the default functions),
written as `JSON.stringify(catalog, null, 1)` and a newline.

- TypeScript: `apps/web/src/lib/core/ts-core/type-catalog/catalog-fixtures.test.ts`
  checks the files; `WRITE_CATALOG_FIXTURES=1` rewrites them.
- Rust: `crates/dbtablesketch-core/tests/catalog_fixtures.rs` sends
  `catalog.get` for each dialect and compares the answer with the file, and
  checks the Rust catalog written the same way byte for byte.

MariaDB has lists of its own (MySQL's types it documents, plus `uuid`,
`inet6`, `inet4` and `xmltype`); SQL Server and SQLite have empty lists
until they get catalogs. To change a catalog, change both cores' lists, rewrite
the files from the TypeScript core; then both tests must pass.
