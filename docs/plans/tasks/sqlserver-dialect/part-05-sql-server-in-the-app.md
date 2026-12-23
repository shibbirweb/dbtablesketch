# Part 5: SQL Server in the app

## Goal

SQL Server is offered wherever a database is chosen, with its column templates (DB-15.1, DB-15.3). The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 4's Handoff.
2. DB-15 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. `docs/plans/archive/sqlite-dialect/part-05-sqlite-in-the-app.md`.
4. The files the Code section names.

## Known facts

- The first load is about 207,000 of its 210,000 bytes. `i18n/en.ts` is wholly in it; new editor text goes into `i18n/editor-messages.ts`, which is not.
- The design preview keeps its two databases (`archive/sqlite-dialect/`, D3); its steps, menus and templates do not change.
- `column-templates.ts` has `TemplateRules` with a row of parts per dialect; a dialect it does not name falls on PostgreSQL's (`uuid`, `timestamptz`), which SQL Server does today.
- `issue-fixes.ts` (Add an id primary key) gives every dialect but SQLite a `uuid` column, a type SQL Server does not have: there it is `uniqueidentifier`.
- `line-label.ts` gives SQL Server PostgreSQL's constraint names already; read part 4's writer for the names it gives and keep the label the same as the export.
- `max` is stored as the param `"max"`. The conversions take it in any letter case; the catalog's `words` name it.

- `develop` with the Rails import (#920) was merged in just before this part, without conflicts; nothing was built or tested after it. The paste field's label is `SQL, schema.rb or diagram file` now, the dialog leaves SQL Server out for a Rails file by itself, and a SQL Server diagram reads one with PostgreSQL's types and the general warning (`archive/rails-import/`, D14).
- The export format's id is `sqlServer`; the website's database id is `sqlserver`.

## Code

0. **After the merge:** build the modules and run the local checks once before anything else, and fix what the two branches broke in each other in a commit of its own.

Paths are under `apps/web/src/lib/` unless they start with `crates/`, `website/` or `tests/` (`apps/web/tests/`).

1. **Lists.** SQL Server comes last in each: `newDiagramDialects` (`features/diagrams/create-new-diagram.ts`), `sqlsrv: "sqlserver"` in `dialectsByDriver` (`driver-link.ts`; the driver's name is `sqlsrv`, DB-15.1), `switchableDialects`, the import dialog's list in `features/shell/diagram-editor.svelte` and its name in `importDialog.dialects`, `sqlServer: ["sqlserver"]` in `sqlFormatDialects` (`features/import-export/editor-written-formats.ts`), which makes the export dialog offer it. Then search the app for every other list or branch that names SQLite or MariaDB, and say in Handoff what each does for SQL Server.
2. **Templates** (DB-15.3): a `sqlserver` row in `templateParts`: `id` is `int`, primary key, counting; the times are `datetime2` with `sysdatetime()`; `deleted_at` is `datetime2`.
3. **The columns panel:** the attribute's label for counting says Identity as on PostgreSQL (`column-attributes-row.svelte`), offered where the catalog says a type may count; a second counting column in a table is refused by the server, so read what part 4's writer does with it and add nothing here. `parseTypeText` (`tables-panel/column-type-text.ts`) brings a param that is one of the catalog's `words` to the catalog's letter case (`nvarchar(MAX)` stores `"max"`), and `dbml/type_text.rs` with its TypeScript twin does the same. `inferDefault` (`tables-panel/default-values.ts`) reads 1 and 0 on SQL Server's `bit` as a number, which is how its scripts write them; PostgreSQL's `bit` as before.
4. **The settings dialog's default types** (`canvas-ui/diagram-settings.ts`, `diagrams/diagram-settings-values.ts`): `settingsColumnTypesOf` passes `words`, and `columnTypeParamsProblem` takes one where the type has it; a precision of 0 is right where the type's catalog entry allows it (`datetime2(0)`, `time(0)`, `datetimeoffset(0)`) and refused elsewhere as today; the params field shows for every type that takes params, with or without defaults. The preview's own values do not change.
5. **Add an id primary key** (`issues/issue-fixes.ts`): on SQL Server the column is the template's `int` that counts (D32). The other dialects as today.
6. **Website facts:** `designDatabases` and `sqlExportDatabases` gain SQL Server, with the two ids mapped in the test, and the comment above `supportedDatabases` follows. Nothing in `docs/wiki/` or `website/content/`.
7. **Vitest**, titles by criterion: `DB-15.1` in `driver-link.test.ts` and `create-new-diagram.test.ts` (the saved bytes hold `"dialect": "sqlserver"`); `DB-15.2` for `max` in any letter case, typed and in the settings; `DB-15.3` for the templates; point 5's fix; `bit` defaults of both dialects.
8. **End to end, CI only:** new `tests/e2e/dialect-sqlserver.spec.ts`, with `dialect-sqlite.spec.ts` as the pattern:
   - `DB-15.1` New diagram, SQL Server, Create: the status bar says SQL Server and its menu lists five, the list's card says it; `?driver=sqlsrv` opens one without a notice.
   - `DB-15.2` typing `NVARCHAR(MAX)` keeps `nvarchar(max)`, with no entry in the Issues panel.
   - `DB-15.3` the Templates menu adds the `int` key and the two `datetime2` columns with `sysdatetime()`.
   - `DB-15.6` the import dialog, given a short script with `GO` lines, shows SQL Server as the dialect; given a `schema.rb` it does not list it.
   - `DB-15.8` two cascading paths to one table are one error in the Issues panel.
   - `DB-15.9` the status bar's change from PostgreSQL turns a `uuid` key into `uniqueidentifier`, and an undo brings it back.
   - `DB-15.7` the SQL export downloads a file with bracket quoted names. It runs on no server (D21).
   In `tests/server/diagrams-launchpad.spec.ts`: `DB-15.1 the launchpad creates a SQL Server diagram on the server`. Counts of dialects to raise: search the specs for SQLite's and MariaDB's; the preview's menu keeps two.
9. **CHANGELOG**, `[Unreleased]`, Added, one line for users: SQL Server as a database (new diagrams, `?driver=sqlsrv`, the status bar), scripts of SQL Server and Azure SQL read, SQL export written for it, and switching a diagram to and from it.
10. **The pull request's description** says plainly that the export has not been run on a server yet and that DB-15.7 stays open, with the list of statements nobody has run from part 4's Handoff.

## Steps

1. `git pull` on `feat/sqlserver-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The end-to-end tests pass in CI and the pull request is ready.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the other four dialects give what they gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
