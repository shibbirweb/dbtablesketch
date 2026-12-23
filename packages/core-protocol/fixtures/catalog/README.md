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
`inet6`, `inet4` and `xmltype`); SQLite lists one type per storage class and
the common names it accepts, each description ending with the type's affinity;
SQL Server has the types Microsoft documents for columns, and a length that may
be the word `max` says so in the parameter's `words`. To change a catalog,
change both cores' lists, rewrite the files from the TypeScript core; then both tests must pass.

`sqlite-affinity.json` is not a catalog: it maps type names to the affinity
SQLite gives them, written by hand from the examples in
https://www.sqlite.org/datatype3.html (section 3.1.1) and a few names that
surprise (`FLOATING POINT`, `STRING`, `point`, `json`). The tests of both cores
read it (`type-catalog.test.ts` and `type_catalog/sqlite_affinity.rs`), and no
command rewrites it.
