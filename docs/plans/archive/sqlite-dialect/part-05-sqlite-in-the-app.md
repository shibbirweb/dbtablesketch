# Part 5: SQLite in the app

## Goal

People can pick SQLite: in the new diagram dialog and the launchpad, with `?driver=sqlite`, in the status bar's menu and the import dialog (DB-10.1); the picker and the tooltip show each type's affinity (DB-10.2, DB-10.3); auto increment is offered only where SQLite takes it (DB-10.4). The last part: it marks the pull request ready.

## Read first

1. This plan's README (D3) and part 4's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-10.
3. The files the Code section names.

## Known facts

- The first load is 209,689 of its 210,000 bytes on develop. `i18n/en.ts` is wholly in it: 19 kB gzip as source, of which `exportDialog` (1.8 kB), `importDialog` (0.9), `shortcutsSheet` (0.8), `memory` (0.6) and `presentation` (0.6) are used only by the editor and the design preview, never by the start page (searched 2026-12-23).
- `website/lib/landing/product-facts.test.ts` reads `messages.exportDialog.formats` and `messages.dialectNames`.
- The dialect lists: `newDiagramDialects` (`features/diagrams/create-new-diagram.ts`, read by the New diagram dialog and the launchpad), `dialectsByDriver` (`features/diagrams/driver-link.ts`), `switchableDialects` (`features/shell/switchable-dialects.ts`), the import dialog's `dialects` (`features/shell/diagram-editor.svelte`, about line 1419) with `importDialog.dialects` in the messages, and `sqlFormatDialects` (`features/import-export/editor-written-formats.ts`). The design preview passes its own two (D3).
- Every other place that looks at the dialect goes through `usesMysqlRules` or asks for `postgresql`, so SQLite falls on PostgreSQL's side of the first: `tables-panel/column-row.svelte` (the label "Identity (auto increment)"), `commands/column-actions.svelte.ts` (templates: `uuid`, `timestamptz` and `now()`) and `canvas-ui/line-label.ts` (constraint names).
- The catalog's descriptions already end with the affinity (part 1), and the type picker shows descriptions, so DB-10.2 needs only its test.
- The app's build must not include the TypeScript core (CR-04.12).

## Code

Paths are under `apps/web/src/lib/` unless they start with `website/` or `tests/` (`apps/web/tests/`).

1. **Room first, in a commit of its own.** New `i18n/editor-messages.ts` with `export const editorMessages`: move `exportDialog`, `importDialog`, `shortcutsSheet`, `memory` and `presentation` there as they are, and point every user at it (the design preview's imports too: only the import line changes there). `product-facts.test.ts` follows. Its header says why it is a file of its own: the start page loads `en.ts`. Then `bunx --bun vite build` in `apps/web` once and `bun scripts/bundle-size.ts`: the first load must drop by at least 2,000 bytes. If a group stays in it, find which start page module imports it (`commands/editor-commands.ts` is the likely one) and leave that group in `en.ts`. Write the size before and after in Handoff.
2. **Lists.** SQLite comes last in each: `newDiagramDialects`, `sqlite: "sqlite"` in `dialectsByDriver`, `switchableDialects`, the import dialog's list and its name in the messages, and `sqlite: ["sqlite"]` in `sqlFormatDialects`. The export list has the `sqlite` format already. `editor-export-source.test.ts` (about line 168) expects that SQLite cannot be written: it now can, from a SQLite diagram only.
3. **Rules by dialect.** Beside `usesMysqlRules`, in `features/tables-panel/sqlite-rules.ts`:
   - `sqliteAffinity(typeName: string)`: the rules of DB-10.3, in their order (`INT`; `CHAR`, `CLOB`, `TEXT`; `BLOB` or no name; `REAL`, `FLOA`, `DOUB`; else numeric). Its test reads every pair of `packages/core-protocol/fixtures/catalog/sqlite-affinity.json`, which the cores' tests read too.
   - `canCountInSqlite(table, column)`: its type is `integer` without params and it is the table's whole primary key (its only `primary_key` column, and no composite primary index).
4. **The column row** (`tables-panel/column-row.svelte`), only for SQLite diagrams:
   - `showsAutoIncrement` also asks `canCountInSqlite` (DB-10.4). The label is "Auto increment": `isMySql` in `column-attributes-row.svelte` becomes `saysAutoIncrement`, false only for PostgreSQL; the preview passes the same values as today.
   - The type field's tooltip is `<type>: <affinity> affinity` (DB-10.3), for the catalog's types too. Elsewhere there is none, as today.
   - The picker's note for a name it does not list says "SQLite takes any type name; this one has <affinity> affinity" in place of the custom type note.
5. **A key that stops counting** (D19), `commands/column-actions.svelte.ts`: on a SQLite diagram, a change of a column's type or of the table's primary key clears `auto_increment` in the same undo step on every column `canCountInSqlite` then refuses. Find the ones that change keys by `primary_key:`. Undo gives the flag back.
6. **Templates** (D20), `tables-panel/column-templates.ts`: `isMysql: boolean` becomes `rules: "mysql" | "postgresql" | "sqlite"`, given by one helper from the dialect. SQLite's id is `integer`, primary key, auto increment; its times are `datetime` with `CURRENT_TIMESTAMP`; `deleted_at` is `datetime`. The preview passes `mysql` or `postgresql` and adds what it adds today. The menu's detail line says "id (uuid, or a number that counts up)".
   In `line-label.ts` read how the names differ and give SQLite the `fk_` form.
7. **Facts of the website**: `designDatabases` and `sqlExportDatabases` gain SQLite, and the comment above `supportedDatabases` names only SQL Server; the names test follows. `cd website && bun test lib/landing`. Nothing in `docs/wiki/` or `website/content/`.
8. **Vitest**, titles by criterion: `DB-10.1` in `driver-link.test.ts` and `create-new-diagram.test.ts` (the saved bytes hold `"dialect": "sqlite"`); `DB-10.3` for the affinity; `DB-10.4` for `canCountInSqlite` (one integer key, `int`, two keys, a composite index, no key) and for step 5 with one undo; the templates.
9. **End to end, CI only**: new `tests/e2e/dialect-sqlite.spec.ts`, with `dialect-mariadb.spec.ts` as the pattern:
   - `DB-10.1` New diagram, SQLite, Create: the status bar says SQLite, its menu lists four, the list's card says SQLite; `?driver=sqlite` opens one without a notice.
   - `DB-10.2` the picker lists the catalog's types, `integer` and `varchar` with their affinity in the description.
   - `DB-10.3` typing `unsigned big int` keeps it, its tooltip says integer affinity, and the Issues panel has no entry for it.
   - `DB-10.4` the attributes of an `integer` key offer Auto increment; those of a `text` key, and of the same key once a second key column is added, do not; the SQL export of the first shows `INTEGER PRIMARY KEY AUTOINCREMENT`.
   - The import dialog, given a short `.schema` output with `AUTOINCREMENT`, shows SQLite as the dialect.
   In `tests/server/diagrams-launchpad.spec.ts`: `DB-10.1 the launchpad creates a SQLite diagram on the server`. Counts of dialects to raise: search the specs for MariaDB's (`dialect-mariadb.spec.ts`, `design-parity-dialect-change.spec.ts`, `diagrams-launchpad.spec.ts`); the preview's menu keeps two.
10. **CHANGELOG**, `[Unreleased]`, Added, one line for users: SQLite as a database (new diagrams, `?driver=sqlite`, the status bar), `.schema` output and dumps read as SQLite, SQL export written for SQLite, and switching a diagram to and from it. No word on how it is built.

## Steps

1. `git pull` on `feat/sqlite-dialect`.
2. Follow the Code section, Vitest first, then the e2e specs.
3. Run the local checks the README names.
4. Add the CHANGELOG line, tick this part, rewrite Handoff, commit, push, wait for every check (performance and CodeQL too) and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- DB-10.1 to DB-10.4 have e2e tests on the real editor that pass in CI, and DB-10.1 one for the launchpad in the server suite.
- The design preview's dialect menu still has its two entries.
- The first load is under its budget, which is unchanged.
- Every check on the head commit passes and the pull request is ready.

## Review before ending

- Search the app for other lists of dialects that leave SQLite out.
- Tick this part in README Status and rewrite README Handoff.
