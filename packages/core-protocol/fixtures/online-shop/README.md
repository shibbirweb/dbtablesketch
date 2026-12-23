# The online shop in each dialect

The design preview's online shop as a diagram file in MySQL, MariaDB, PostgreSQL,
SQLite and SQL Server: 17 tables, 14 relationships, 6 groups and 3 notes. The export golden
files of both cores are written from these.

- `postgresql.dbts.json` is the `document` of
  `../auto-layout/online-shop-whole-units.json`; it has 3 enums.
- The other four are that document after `dialect.change` in the TypeScript
  core. MySQL and MariaDB write the enums' values on the columns. SQLite and
  SQL Server have a check of the values on each of the 3 columns whose enum has values
  (`coupon_kind` has none).
- Ids the conversion makes are replaced by fixed ones, and `meta` is the
  source's, so the files are the same on every run.

- TypeScript: `apps/web/src/lib/core/ts-core/online-shop-fixtures.test.ts`
  builds and checks the files, also against the file format's JSON Schema;
  `WRITE_ONLINE_SHOP_FIXTURES=1` rewrites them.
- Rust: `crates/dbtablesketch-core/tests/online_shop_fixtures.rs` reads each
  file and checks its dialect, counts and types.

To write them again (after a change to the preview's shop, rewrite the auto
layout fixtures first), in `apps/web`:

```sh
WRITE_ONLINE_SHOP_FIXTURES=1 bunx --bun vitest run online-shop-fixtures
```
