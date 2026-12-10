# Part 3: E2e and ready

## Goal

E2e tests on both pages naming SE-10.1 and SE-04.1, the CHANGELOG line if users see a change, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 3" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Parts 1 and 2: no code gap; unit tests now cover SE-10.1 and SE-04.1 (`arrange-tables.test.ts`, `table-actions.svelte.test.ts`, `history-acceptance.test.ts`). Users see no change, so no CHANGELOG line.
- (2026-12-11, adviser) The preview's Tables list uses the same accessible names as the real one: a column's name field is `getByRole("textbox", { name: "Name of column <name>" })` (`messages.columnNameOf`, preview `features/design-preview/tables-panel/column-row-editor.svelte:313` to `:321`; real as `e2e/columns.spec.ts:94` to `:112`), and the open table's button is `getByRole("button", { name: "Add column" })` (preview `table-list-item.svelte:402` to `:409`). So the column tests run the same steps on both pages.

## Code

Files: `apps/web/tests/e2e/selection-arrange.spec.ts` and `apps/web/tests/e2e/selection-undo-redo.spec.ts` (new), `coverage.md`.

1. The two spec files exactly as `coverage.md` "For part 3" items 1 and 2 list them, on both pages, each test on its own page; the column rename and Add column tests use the names above on both pages.
2. No CHANGELOG line (item 3).
3. Fill Result for every row in `coverage.md`.
4. Push, read `gh pr checks 577`, fix what this part broke (a failure that shows the app differs from the criterion is a finding: write it in Handoff and end blocked, do not change app code). When every check passes: tick Status, rewrite Handoff (a final summary for the fold), commit, push, `gh pr ready 577`.

Local checks: `bun run check` (never Playwright on the laptop).

## Steps

1. `git pull` on `feat/arrange-and-undo`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#399] ...` or `test:[#399] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 577`.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
