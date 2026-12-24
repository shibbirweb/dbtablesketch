# Pairs of documents and their difference

Pairs for `diff` (VH-05.1, `docs/plans/09-core-interface.md`, Tools): the
difference from `<case>.base.dbts.json` (older) to `<case>.other.dbts.json`
(newer) must be exactly `<case>.diff.json`, in both cores.

- TypeScript: `apps/web/src/lib/core/ts-core/document-diff-fixtures.test.ts`,
  which also swaps the sides and expects the reverse
- Rust: `crates/dbtablesketch-core/tests/document_diff_fixtures.rs`
- WebAssembly: `apps/web/src/lib/core/document-diff-equal-results.test.ts`

| Case | What it covers |
| --- | --- |
| `same` | Another name, app version and time of saving: no difference |
| `layout-only` | Positions, sizes, colors, note text size, collapsed, locked, a bent and reversed line, and tables and indexes in another order: no difference |
| `every-kind-added` | Every kind of object added, inside a table that was there and with a new table; a table and a column that only have something new in them have no `changes` of their own |
| `every-kind-removed` | Every kind removed, the same way |
| `every-kind-changed` | A field of every kind changed, the values of an enum and sample data too |
| `renames` | Every kind renamed, from and to no name too: a change of `name`, never a removal and an addition |
| `column-order` | One column moved, one removed and one added between: `column_order` holds the columns both files have. A column added in front moves nothing |
| `same-name-new-id` | A table with the same names under new ids: removed and added |
| `older-format` | The older file in format version 2, upgraded before it is compared: only the real change is listed |
| `newer-format` | The newer file from a newer app: the fields this version does not know, at any depth, are not compared |
| `online-shop` | The design preview's online shop and the same shop some weeks later: the pair compare mode is drawn with (VH-05.2) |

To change a case, change its documents, then write the expected answers again
in `apps/web` and read what changed before committing:

```sh
WRITE_DOCUMENT_DIFF_FIXTURES=1 bunx --bun vitest run document-diff-fixtures
```
