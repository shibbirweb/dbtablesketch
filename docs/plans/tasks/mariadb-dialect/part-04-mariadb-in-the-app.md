# Part 4: MariaDB in the app

## Goal

People can pick MariaDB: in the new diagram dialog and the server's launchpad, with `?driver=mariadb`, in the status bar's dialect menu and in the import dialog (DB-02.1, DB-02.2, DB-02.4 on screen). The last part: it marks the pull request ready.

## Read first

1. This plan's README (D3) and part 3's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-02.
3. The files the Code section names.

## Known facts

- The lists to extend: `newDiagramDialects` (`features/diagrams/create-new-diagram.ts`, read by the new diagram dialog and the launchpad), `dialectsByDriver` (`features/diagrams/driver-link.ts`), `switchableDialects` (`features/shell/switchable-dialects.ts`) and `dialects` in `features/canvas-ui/import-dialog/import-dialog.svelte`, all under `apps/web/src/lib/`. The import dialog is shared with the design preview.
- `dialect-menu.svelte` is shared with the design preview (`features/design-preview/dialect-switch.svelte`), whose `setDialect` takes only two dialects (D3).
- `tests/e2e/design-parity-dialect-change.spec.ts` expects two menu entries on both pages and compares the whole menu.
- The app's first load is close to its budget (209280 of 210000 bytes when last recorded, 2026-12-18; `performance-budgets.json`, `firstLoadGzipBytes`).

## Code

Paths are under `apps/web/src/lib/` unless they start with `website/` or `tests/` (`apps/web/tests/`).

**1. Lists.**

- `features/diagrams/create-new-diagram.ts`: `newDiagramDialects = ["mysql", "mariadb", "postgresql"]`. The new diagram dialog and the launchpad read it; MySQL stays first, so it stays the default.
- `features/diagrams/driver-link.ts`: `mariadb: "mariadb"` in `dialectsByDriver`.
- `features/shell/switchable-dialects.ts`: `["postgresql", "mysql", "mariadb"]`.
- `i18n/en.ts`, `importDialog.dialects`: `mariadb: "MariaDB"`.

**2. The status bar's menu (D3), `features/shell/dialect-menu.svelte`.** A new required prop `dialects: readonly OfferedDialect[]`, with `<script lang="ts" generics="OfferedDialect extends SwitchableDialect">` and `onChangeDialect: (dialect: OfferedDialect) => void`. It lists `dialects`, and picking finds the value in that list, so `isSwitchableDialect` goes if nothing else uses it. `features/shell/diagram-editor.svelte` (about line 1372) passes `switchableDialects`; `features/design-preview/dialect-switch.svelte` passes `previewDialects` from `preview-dialects.ts`, which keeps the preview's two. That one line is the only change in the preview's folder.

**3. The import dialog, `features/canvas-ui/import-dialog/import-dialog.svelte` (shared).** An optional prop `dialects`, by default `["mysql", "postgresql"]`; `diagram-editor.svelte` passes MySQL, MariaDB and PostgreSQL. The list also shows the detected dialect when `dialects` leaves it out, so a MariaDB dump in the preview does not show an empty choice. `chooseDialect` accepts what the list shows, not two fixed names.

**4. What only looks for `"mysql"` today.** A new helper `usesMysqlRules(dialect: string | undefined): boolean` (MySQL and MariaDB) in `features/tables-panel/mysql-rules.ts`, used in:

- `features/tables-panel/column-row.svelte:151` (`isMySql`: the unsigned summary and the Auto increment label),
- `commands/column-actions.svelte.ts:161` (column templates: without it a MariaDB table gets `timestamptz` and `now()`),
- `features/canvas-ui/line-label.ts:42`, which already names both.

The design preview's own checks stay. Both cores already treat MariaDB right here.

**5. SQL export (D14), `features/import-export/editor-written-formats.ts`.** `sqlFormatDialects` becomes one dialect each: `mysql: ["mysql"]`, `mariadb: ["mariadb"]`, `postgresql: ["postgresql"]`. The dialog then says "This diagram is MySQL. Switch its dialect to export MariaDB." by itself (`otherDialect`). In `editor-export-source.test.ts`, the test `EX-01.1 a MariaDB diagram writes MySQL and MariaDB SQL` becomes one that writes MariaDB only and gives that note for MySQL.

**6. The website's facts.** `website/lib/landing/product-facts.ts`: `designDatabases = [mysql, mariadb, postgresql]`; its test's sentence and comment follow. `cd website && bun test lib/landing`. Leave `website/content/docs` and `docs/wiki` as they are (docs wait for 1.0.0).

**7. Vitest.**

- `driver-link.test.ts`: `DB-02.2 mariadb asks for a MariaDB diagram`, in capitals too.
- `create-new-diagram.test.ts`: `DB-02.1 a new MariaDB diagram stores its dialect` (the saved bytes hold `"dialect": "mariadb"`).
- `column-templates-actions.svelte.test.ts`: the timestamps template on a MariaDB diagram gives `datetime` and `CURRENT_TIMESTAMP`.

**8. End-to-end, CI only.** New file `tests/e2e/dialect-mariadb.spec.ts`, steps copied from `dialect-criteria.spec.ts` and `dialect-change.spec.ts`:

- `DB-02.1` New diagram, choose MariaDB, Create: the status bar's button reads `Dialect: MariaDB. Change the dialect`, its menu lists the three, and the card in the diagram list says MariaDB.
- `DB-02.2` `?driver=mariadb` opens a new MariaDB diagram without a notice; the type picker offers `uuid` and `inet6`.
- `DB-02.4` the blog (MySQL) on the real editor: read every column's type and attribute text on the canvas, switch to MariaDB, the same; the Issues panel has no entry with "changed from"; switch back, the same again.
- The import dialog, given a short dump with the `-- MariaDB dump` header, shows MariaDB as the SQL dialect.

In `tests/server/diagrams-launchpad.spec.ts`: `DB-02.1 the launchpad creates a MariaDB diagram on the server`, reading the document with `storedDocument`. DM-07.1's test there may count the choices.

`tests/e2e/design-parity-dialect-change.spec.ts`: the preview has 2 entries, the real editor 3. Instead of the whole menu, compare the PostgreSQL entry and the MySQL entry one by one (`compareElements`); the button and the issues stay as they are. Fix the file's header comment.

**9. CHANGELOG, under `[Unreleased]`, Added, for users.** One line: MariaDB as its own database (new diagrams, `?driver=mariadb`, the status bar), its types `uuid`, `inet4` and `inet6`, dumps from `mariadb-dump` recognised, and SQL export written for MariaDB. Under Changed: SQL export writes the diagram's own database, so a MySQL diagram is switched to MariaDB first, and the other way round.

**10. First load.** The budget is tight. If `performance` fails on `firstLoadGzipBytes`, make the change smaller first; do not raise the budget, record it in Handoff as a question for the adviser instead.

## Steps

1. `git pull` on `feat/mariadb-dialect`.
2. Follow the Code section, Vitest first, then the e2e specs.
3. Run the local checks the README names.
4. Add the CHANGELOG line, tick this part, rewrite Handoff, commit, push, wait for every check (performance and CodeQL too) and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- DB-02.1, DB-02.2 and DB-02.4 have e2e tests on the real editor that pass in CI, and DB-02.1 one for the launchpad in the server suite.
- The design preview's dialect menu still has its two entries.
- Every check on the head commit passes and the pull request is ready.

## Review before ending

- Search the app for other lists of dialects that leave MariaDB out: `grep -rn '"postgresql"' apps/web/src --include='*.ts' --include='*.svelte'`.
- Tick this part in README Status and rewrite README Handoff.
