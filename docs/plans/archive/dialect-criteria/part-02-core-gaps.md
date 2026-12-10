# Part 2: Core gaps

## Goal

The core's gaps from `coverage.md` closed (catalog fields and built-in types, explicit types, detection hints, dialect-driven parsing, detection on open) with unit tests naming DB-04.1, DB-05.2, DB-06.1, DB-06.2, DB-07.1 and DB-08.1.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` and Handoff from part 1.
- The files the Code section names, by line range.

## Known facts

- Part 1's `coverage.md` (rows DB-04.1 to DB-08.1 and its "For part 2" list, smallest first) is this part's map: every path, line and missing type is there. D4 settles Q1.
- Checked 2026-12-10 on `bce4300`: `CatalogType` is in `packages/core-protocol/src/catalog.ts:34`; the catalogs in `apps/web/src/lib/core/ts-core/type-catalog/`; the picker's matching in `apps/web/src/lib/features/tables-panel/column-type-text.ts:212` (`matchingTypes`); the dialect conversion registry in `apps/web/src/lib/core/ts-core/dialect-conversion/dialect-conversions.ts:101`.
- `apps/web/tests/e2e/design-parity-postgresql-enums.spec.ts` compares the PostgreSQL picker with the preview page by page: it must stay green (D4).

## Code

- Follow `coverage.md` "For part 2", items 1 to 6, in order, with these names:
  - Items 1 to 4 (tests only): in the existing test files next to the code (`ts-core/import/import.test.ts` or a new `ts-core/import/sql/dialect-detection.test.ts` for DB-08.1 and DB-05.2; a new `ts-core/type-catalog/type-catalog.test.ts` for DB-06.1 and DB-06.2; DB-04.1 where `change-dialect.test.ts` builds a diagram). Titles: `DB-08.1 <sign> alone is detected as <dialect>` (one per sign), `DB-05.2 SQL with no signs opens as MySQL`, `DB-05.2 SQL with no signs imported into a SQLite diagram reads as MySQL`, `DB-05.2 detection wins over the diagram's dialect`, `DB-04.1 switching the diagram's dialect changes its catalog, a type's attributes and how sign-less SQL is read`, `DB-06.1 every catalog type has its name, aliases, params with defaults, family and attributes`.
  - Item 5 (DB-06.2): `isListed?: boolean` on `CatalogType` (protocol, documented in `docs/plans/09-core-interface.md` where `catalog.get` is), `false` for every new type and every existing type not in the preview's list for that dialect (the 7 MySQL ones too, so the MySQL unfiltered list equals the preview's 27: check the MySQL preview list in `features/design-preview/` first, and keep the 7 listed if the preview has them); `matchingTypes` shows an unlisted type only when the typed text is not empty and matches its name or an alias. Documented lists as constants in the test file (`postgresqlDocumentedTypes`, `mysqlDocumentedTypes`, with the doc URLs from `coverage.md` Sources in a comment) and `DB-06.2 the PostgreSQL catalog has every type PostgreSQL documents as built in`, the same for MySQL. Mark aliases that stayed `(verify)` after reading the docs in `coverage.md` and leave them out.
  - Item 6 (DB-07.1): `geometry` and `geography` in the PostgreSQL catalog (`spatial`, search only by D4) and tests `DB-07.1 geometry, geography and arrays import and export in PostgreSQL`, `DB-07.1 SET, YEAR and DATE import and export in MySQL`, `DB-07.1 none of them is reported as an unknown type`.
  - The DB-14 registry: exact mappings for the spatial types both dialects share, as `coverage.md` item 5 says; extend `change-dialect.test.ts` only if a mapping changes.
- Fill Result in `coverage.md` for DB-04.1 (unit half), DB-05.2, DB-06.1, DB-06.2, DB-07.1 (core half) and DB-08.1.
- Pattern to copy: the catalog builders in `ts-core/type-catalog/catalog-type.ts:9`; the DB-14 tests in `change-dialect.test.ts`.
- Local checks: `cd apps/web && bunx --bun vitest run src/lib/core src/lib/features/tables-panel --reporter=dot`, `cd packages/core-protocol && bunx --bun vitest run --reporter=dot`, `bun run check`. Push and watch `design-parity-postgresql-enums.spec.ts` in the parity shards.

## Steps

1. `git pull` on `feat/dialect-criteria`.
2. Follow the Code section (clean stop point: commit after items 1 to 4, the tests only); fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#N] ...` or `test:[#N] ...`, `#N` from Base), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
