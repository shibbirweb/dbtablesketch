# Part 1b: Index prefix length

## Goal

A column part of an index keeps an optional prefix length (MySQL `KEY bt_address (bt_address(42))`), in the model, the file format (version 5) and the core: the SQL importer keeps it, the MySQL exporter writes it back, PostgreSQL ignores it (D9). With it, `sql (MySQL 8.4)` runs mediawiki's export, so this part also finishes part 1 (D10). Editing the length in the UI is not part of this plan.

## Read first

- `README.md` (D8 to D10, Handoff from part 1).
- `packages/file-format/src/upgrade-steps/index.ts` and `from-3-to-4.ts` (the pattern for a format step).
- `packages/file-format/fixtures/README.md`.
- The lines the Code section names; nothing else in full.

## Known facts

- `IndexPart` is `{ column_id: Id; order: SortOrder } | { expression: string; order: SortOrder }` (`packages/core-protocol/src/model.ts:101` to `:102`); the schema's `indexPart` has `additionalProperties: false` (`packages/file-format/schema/dbtablesketch.schema.json:531` to `:560`), so a new field needs a new format version; `currentFormatVersion = 4` (`packages/file-format/src/format.ts:8`). Checked 2026-12-06 on `4eb5022`.
- Format version 4 was added in `46136db` (#396): a step that only moves the version on, the old fixtures kept as `upgrade/blog-version-3.dbts.json`, the newer-version fixtures renamed one up, and every fixture and test that names the version bumped.
- Files naming format version 4 (`grep -rlE '"format_version": ?4|format_version: ?4|version-5' apps packages docs/plans/06-data-model.md`): `apps/web/tests/design-parity/preview-fixtures.ts`, `apps/web/tests/design-parity/fixtures/online-shop.dbts.json`, `blog.dbts.json`, `apps/web/tests/e2e/canvas-diagrams.ts`, `open-and-save.spec.ts`, `apps/web/src/lib/core/core-worker.test.ts`, `features/diagrams/diagram-storage-controller.svelte.test.ts`, `state/core-session.svelte.test.ts`, `packages/core-protocol/conformance/documents.ts`, every fixture under `packages/file-format/fixtures/valid/` and `invalid/`, `fixtures/README.md`, `src/file-format.test.ts`, `docs/plans/06-data-model.md`. Re-run the grep: it is the list to change.
- The importer reads `name(10)` as a plain column part and drops the number (`apps/web/src/lib/core/ts-core/import/sql/table-constraint.ts:66` to `:73`); the builder turns parts into `IndexPart`s at `import/sql/sql-schema-builder.ts:204` to `:218` and makes a one-column unique or primary key a column flag at `:222` to `:232`.
- The core checks an index part with `isIndexPart`, which requires exactly two keys (`ts-core/field-checks.ts:94` to `:98`).
- The exporter writes column parts at `export/sql/write-sql.ts:174` to `:184`; dialect differences are fields of `SqlDialect` (`export/sql/sql-dialect.ts:13` to `:41`), MySQL in `mysql-dialect.ts`, PostgreSQL in `postgresql-dialect.ts`.
- MySQL 8.4 refuses mediawiki's export on `bt_address`, `el_to_path`, `job_params` and `user_email` (`ERROR 1170 ... used in key specification without a key length`), CI run 47565143282.

## Code

- Files:
  - `packages/core-protocol/src/model.ts`: column part becomes `{ column_id: Id; order: SortOrder; length?: number }`, with a doc comment: "`length`: a MySQL prefix length, the first characters (bytes for binary types) the index reads; PostgreSQL has none and leaves it out on export."
  - `packages/file-format/schema/dbtablesketch.schema.json`: the column `indexPart` gets `"length": { "type": "integer", "minimum": 1 }` (not required).
  - `packages/file-format/src/upgrade-steps/from-4-to-5.ts` (new), `upgrade-steps/index.ts` (list it), `src/format.ts` (`currentFormatVersion = 5`).
  - `packages/file-format/fixtures/`: copy `valid/blog.dbts.json` as `upgrade/blog-version-4.dbts.json` (version 4 kept), bump every `valid/` and `invalid/` fixture to 5, rename `newer/*-version-5.dbts.json` to `-version-6`, give one index part in `valid/every-field.dbts.json` a `length`, and add `invalid/index-part-length-zero.dbts.json` (`"length": 0`); update `fixtures/README.md`.
  - Every other file from the grep in Known facts: version 4 to 5.
  - `apps/web/src/lib/core/ts-core/field-checks.ts`: `isIndexPart` accepts `length` on a column part (a whole number of at least 1) and still refuses unknown keys.
  - `import/sql/sql-schema-builder.ts:33`: the column part type gets `length?: number`; `:217` copies it into the `IndexPart`; a one-column unique key with a length stays an index (no unique flag), since the flag cannot hold a length.
  - `import/sql/table-constraint.ts:66` to `:73`: return `{ columnName, order, length }` with the number when the part is `name(<number>)`.
  - `export/sql/sql-dialect.ts`: new field `writesIndexPrefixLength: boolean` ("Writes a column part's prefix length, `name(42)` (MySQL)"); `mysql-dialect.ts` true, `postgresql-dialect.ts` false.
  - `export/sql/write-sql.ts:181`: append `(${part.length})` after the column name when `part.length` is set and `this.sql.writesIndexPrefixLength`.
  - `docs/plans/06-data-model.md`: IndexPart line (`{ "column_id": "...", "order": "asc", "length": 42 }`, length optional, MySQL only) and the format version list, as #396 did for version 4.
  - `CHANGELOG.md` under Unreleased: "Imported MySQL indexes keep their prefix length (`KEY name (column(42))`), and SQL export for MySQL writes it back."
- Names: `fromVersion4To5` with summary "A column index part may hold a MySQL prefix length (length)"; tests `IM-05.1 a MySQL prefix length on an index part is kept` (import test, `ts-core/import/import.test.ts`), `EX-02.1 MySQL writes an index part's prefix length and PostgreSQL leaves it out` (`export/export.test.ts`), `CR-06.2 a version 4 document upgrades to version 5` (file-format test, next to the version 3 one).
- Pattern to copy: `packages/file-format/src/upgrade-steps/from-3-to-4.ts` and the version 3 upgrade test in `src/file-format.test.ts` (search `blog-version-3`); `46136db` for the fixture moves (`git show --stat 46136db`).

```ts
// from-4-to-5.ts
// Format version 4 to 5 (2026-12-06, EX-02.2): a column part of an index may carry `length`, a
// MySQL prefix length. Every version 4 document is a valid version 5 document, so the step only
// moves the version on.
export const fromVersion4To5: UpgradeStep = {
  fromVersion: 4,
  summary: "A column index part may hold a MySQL prefix length (length)",
  upgrade: (document) => document,
};

// write-sql.ts, indexParts
const prefixLength =
  part.length !== undefined && this.sql.writesIndexPrefixLength ? `(${part.length})` : "";
return `${this.columnNames(table, [part.column_id])}${prefixLength}${order}`;
```

## Steps

1. `git pull` on `feat/core-handoff`.
2. Model, schema, upgrade step, version bump and fixtures as in Code; run `cd packages/file-format && bunx --bun vitest run` and `cd packages/core-protocol && bunx --bun vitest run`.
3. Core: `field-checks.ts`, importer and exporter changes with the three named tests; run `cd apps/web && bunx --bun vitest run src/lib/core`.
4. Bump the remaining version 4 files from the grep, `06-data-model.md`, CHANGELOG; run `bun run check` and `cd apps/web && bunx --bun vitest run`.
5. Commit (`feat:[#136] index parts keep a MySQL prefix length, file format version 5`) with Status and Handoff, push, wait for CI.
6. When all three `sql (...)` jobs and every other check pass, tick both Part 1b and Part 1 in Status (D10).

## Done when

- `sql (MySQL 8.4)` runs mediawiki's export without errors; `sql (PostgreSQL 15)` and `sql (PostgreSQL 19)` still pass; every other check on the head commit passes.
- A version 4 file opens (upgraded) and saves as version 5; a version 6 file opens read-only.

## Review before ending

- Import mediawiki's MySQL dump and confirm the four indexes from Known facts carry their lengths in the serialized document.
- Tick Part 1b and Part 1 in README Status and rewrite README Handoff (for the adviser: the `sql (...)` required checks to sync after merge).
