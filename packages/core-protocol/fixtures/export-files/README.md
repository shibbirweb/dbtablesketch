# Fixtures of exports with several files

Shared cases for exports that give several files (EX-03.1): the zip they
leave the core in, and the order of the tables by their foreign keys. Both
cores must give exactly these bytes and orders.

- TypeScript: `apps/web/src/lib/core/ts-core/export/zip-file.test.ts` and
  `table-order.test.ts` hold the cases, write the files and check them.
- Rust: `crates/dbtablesketch-core/tests/export_files_fixtures.rs` reads the
  files and compares its own answers.

| File | Each case |
| --- | --- |
| `zip.json` | `{ name, exported_at, files, base64 }`: the files (`{ path, text }`) in order, the export's time in milliseconds since 1970, and the zip's bytes |
| `table-order.json` | `{ name, tables, relationships, order, late_foreign_keys }`: the tables' ids in the document's order, the relationships (`{ id, from, to, kind }`, by table id), the expected order and the ids of the foreign keys it cannot keep |

To add or change a case, change it in the TypeScript test and run from
`apps/web`:

```
WRITE_EXPORT_FILES_FIXTURES=1 bunx --bun vitest run src/lib/core/ts-core/export/zip-file.test.ts src/lib/core/ts-core/export/table-order.test.ts
```
