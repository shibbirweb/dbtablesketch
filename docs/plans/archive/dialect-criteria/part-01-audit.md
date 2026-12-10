# Part 1: Audit

## Goal

`coverage.md`: each of DB-04.1, DB-05.1, DB-05.2, DB-06.1, DB-06.2, DB-07.1 and DB-08.1 checked against the code on the branch, with what exists (`path:line`), the gap (or `none`: only a test is missing) and the part that closes it (2 for the core, 3 for the URL and the UI tests). No code changes.

## Read first

- `README.md` (rules, the `coverage.md` format, D3) and Handoff.
- `docs/plans/acceptance/01-canvas-editor.md` lines 432 to 463 (the criteria).
- `docs/plans/09-core-interface.md`, the parts about the type catalog and `import.parse` (`grep -n "catalog\|dialect" docs/plans/09-core-interface.md`).
- The code below, by `grep -n` and line ranges.

## Known facts

- Checked 2026-12-10 on `e11e18a`: `detectSqlDialect(text)` (`apps/web/src/lib/core/ts-core/import/sql/sql-importer.ts:50`) returns `"mysql" | "postgresql" | null`; the dialect to read with is the user's choice, then detection, then the diagram's dialect, then MySQL (`:62` to `:68`).
- The type catalog: `apps/web/src/lib/core/ts-core/type-catalog/` (`catalog-type.ts`, `mysql-types.ts`, `postgresql-types.ts`, `index.ts`); the core answers a catalog request in `requests/tool-requests.ts`; the UI holds it in `apps/web/src/lib/state/type-catalog.svelte.ts`.
- The dialect switch DB-14 is done (`dialect-conversion/`, ticked in #431); IM-02 (format detection) is ticked.
- No route reads a `driver` parameter today (`grep -rn "driver" apps/web/src/routes apps/web/src/lib/features/diagrams` finds nothing).
- SQL import fixtures live in `apps/web/src/lib/core/ts-core/import/sql/fixtures/`.

## Code

No code. For each criterion, search and read, then write one row:

- DB-04.1: the type picker (`grep -rn "catalog" apps/web/src/lib/features/inspector apps/web/src/lib/features/tables-panel | head`), the attributes shown per dialect, and the import parser's dialect use; and how a test can switch "the fixture dialect" and see all three change.
- DB-05.1: the start page and the new diagram flow (`apps/web/src/routes/+page.svelte`, `features/diagrams/`), where a `driver` parameter would go, and what "a notice" can reuse (the toast).
- DB-05.2: `chooseDialect` or its equivalent in `sql-importer.ts`, and opening a `.sql` file (not only the import dialog): does opening use detection too?
- DB-06.1 and DB-06.2: the catalog entries' fields (name, aliases, params with defaults, family, supported attributes) against the criterion; DB-06.2 needs "every type PostgreSQL and MySQL document as built in": write the two documented lists' sources (the PostgreSQL "Data Types" chapter, the MySQL "Data Types" chapter, current major versions) and which built-in types the catalog lacks (verify each against the docs; mark unverified ones `(verify)`).
- DB-07.1: `geometry`, `geography`, PostgreSQL arrays (`int[]`), MySQL `SET`, `YEAR`, `DATE`: in the catalog, the picker, the importer and the SQL export (`ts-core/export/`).
- DB-08.1: the hints `detectSqlDialect` uses (`SERIAL`, `JSONB`, `::` casts for PostgreSQL; backticks, `AUTO_INCREMENT`, `ENGINE=` for MySQL).
- Each row's Planned in: 2 for core and catalog gaps (and DB-05.2's detection), 3 for DB-05.1 and the e2e tests; `none` only when no part needs to do anything but a test, which then goes to part 2 (unit) or 3 (e2e).
- Pattern to copy: none; the row format is in `README.md`.
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/dialect-criteria`.
2. Write `coverage.md` with its header and one row per criterion (clean stop point: after any row).
3. Add, under the table, a short "For part 2" list (the core changes, smallest first) and "For part 3" list (the URL parameter and the e2e tests).
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#53] audit the dialect criteria against the code`), push, wait for CI.

## Done when

- `coverage.md` has the seven rows with evidence and a Planned in for every gap, and the two lists.
- CI passes on the head commit.

## Review before ending

- Re-open two `path:line` references from the rows and confirm them.
- Tick this part in README Status and rewrite README Handoff.
