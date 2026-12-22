# Part 5: SQLite in the app

## Goal

People can pick SQLite: in the new diagram dialog and the launchpad, with `?driver=sqlite`, in the status bar's menu and the import dialog (DB-10.1); the picker and the tooltip show each type's affinity (DB-10.2, DB-10.3); auto increment is offered only where SQLite takes it (DB-10.4). The last part: it marks the pull request ready.

## Read first

1. This plan's README (D3) and part 4's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, DB-10.
3. The files the Code section names.

## Known facts

- The dialect lists are those part 4 of `docs/plans/archive/mariadb-dialect/` names; the design preview keeps its two (D3).
- The first load is 209,689 of its 210,000 bytes, and `en.ts` is in it: make room first, and never raise the budget.
- The app's build must not include the TypeScript core (CR-04.12), so the tooltip's affinity needs its own small function, tested against part 1's `sqlite-affinity.json`.

## Code

To be written just before this part starts.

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
