# Fixtures of exports with several files

Shared cases for exports that give several files: the zip they leave the
core in and the order of the tables by their foreign keys (EX-03.1), the
columns of the Laravel migrations (EX-03.2), whole migrations (EX-03.4) and
the names and columns of the Laravel Blueprint drafts (EX-04.1, EX-04.2)
and whole drafts (EX-04.4).
Both cores must give exactly these bytes, orders, statements and files. The
AdonisJS migrations (EX-05) are written by the Rust core alone.

- TypeScript: `apps/web/src/lib/core/ts-core/export/zip-file.test.ts` and
  `table-order.test.ts` hold the cases, write the files and check them.
- Rust: `crates/dbtablesketch-core/tests/export_files_fixtures.rs` reads the
  files and compares its own answers.
- The Laravel columns have tests of their own:
  `apps/web/src/lib/core/ts-core/export/laravel/laravel-columns.test.ts` and
  `crates/dbtablesketch-core/tests/laravel_columns_fixtures.rs`.
- So do the migrations: `laravel-exporter.test.ts` next to it and
  `crates/dbtablesketch-core/tests/laravel_migrations_fixtures.rs`.
- And the drafts: `ts-core/export/blueprint/blueprint-columns.test.ts`, which
  takes the columns of `laravel-columns.json` with some of its own, and
  `crates/dbtablesketch-core/tests/blueprint_columns_fixtures.rs`; the whole
  drafts are in `blueprint-exporter.test.ts` next to it and
  `crates/dbtablesketch-core/tests/blueprint_drafts_fixtures.rs`.
- The AdonisJS migrations: `crates/dbtablesketch-core/tests/adonisjs_migrations_fixtures.rs`,
  which also writes them, from the diagrams and the columns of the Laravel ones.

| File | Each case |
| --- | --- |
| `zip.json` | `{ name, exported_at, files, base64 }`: the files (`{ path, text }`) in order, the export's time in milliseconds since 1970, and the zip's bytes |
| `table-order.json` | `{ name, tables, relationships, order, late_foreign_keys }`: the tables' ids in the document's order, the relationships (`{ id, from, to, kind }`, by table id), the expected order and the ids of the foreign keys it cannot keep |
| `laravel-columns.json` | `statements`: `{ name, dialect, columns, enum_values, enum_type_name, checks, lines, is_primary_key }`, the first of `columns` as a migration writes it, each column holding only what differs from a plain one; every type of each dialect's catalog has a case. `timestamps`: the tables where `timestamps()` stands for two columns. `foreign_ids`: the columns `foreignId()` can make |
| `blueprint-columns.json` | `columns`: a case as in `laravel-columns.json` with its `definition` in the draft and its `omissions`, what that says otherwise than the diagram; every type of each dialect's catalog has a case. `tables`: the lines of a model, `has_meta` when it names its table. `models`: tables by name, with a schema, and the model of each |
| `laravel-online-shop-<dialect>.json` | The migrations of `../online-shop/<dialect>.dbts.json`, a list of `{ path, text }` in the order of the zip, exported at 2026-12-23 23:59:58 UTC |
| `laravel-hard-cases-<dialect>.json` | The same for `diagrams/laravel-hard-cases-<dialect>.dbts.json`, which `laravel-hard-cases.ts` makes: cycles, keys of two columns, every kind of index, checks, enums and names Laravel would split |
| `laravel-two-tables-mysql.json` | The same for `orders` and `order_items` of the MySQL online shop, whose other foreign keys leave the export (EX-03.6) |
| `blueprint-online-shop-<dialect>.json` | The draft of `../online-shop/<dialect>.dbts.json`, `{ filename, mime, content }` |
| `blueprint-laravel-hard-cases-<dialect>.json` | The same for the hard cases of the Laravel migrations |
| `blueprint-hard-cases-postgresql.json` | The same for `diagrams/blueprint-hard-cases-postgresql.dbts.json`, which `blueprint-hard-cases.ts` makes: keys of `uuid` columns and names that Blueprint would guess otherwise |
| `blueprint-two-tables-postgresql.json` | The same for `orders` and `order_items` of the PostgreSQL online shop, whose other relationships leave the export (EX-04.6) |
| `adonisjs-columns.json` | `{ name, call, is_increments }` for each of the `statements` in `laravel-columns.json`, in their order: the column as an AdonisJS migration writes it, without its keys (EX-05.3) |
| `adonisjs-online-shop-<dialect>.json`, `adonisjs-hard-cases-<dialect>.json`, `adonisjs-two-tables-mysql.json` | The AdonisJS 7 migrations of the same diagrams and time as the Laravel files of that name (EX-05.4, EX-05.6); those for AdonisJS 6 differ only in the version at the top |

To add or change a case, change it in the TypeScript test and run from
`apps/web`:

```
WRITE_EXPORT_FILES_FIXTURES=1 bunx --bun vitest run src/lib/core/ts-core/export/zip-file.test.ts src/lib/core/ts-core/export/table-order.test.ts src/lib/core/ts-core/export/laravel src/lib/core/ts-core/export/blueprint
```

The AdonisJS files are written, after the Laravel ones, from the repository's root:

```
WRITE_EXPORT_FILES_FIXTURES=1 cargo test -p dbtablesketch-core --test adonisjs_migrations_fixtures
```
