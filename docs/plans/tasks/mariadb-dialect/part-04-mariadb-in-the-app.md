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

To be written just before this part starts.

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
