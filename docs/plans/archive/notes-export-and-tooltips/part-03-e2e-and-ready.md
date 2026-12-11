# Part 3: E2e and ready

## Goal

E2e tests naming SN-05.1 (an SVG export holds the note; a PNG export is taken with notes shown) and NV-06.1 (click and keyboard open an info tooltip), the CHANGELOG line, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 3" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 2 (D4, D6): `components/info-tooltip.svelte` serves the linked file badge and the table card's table and column comment icons on both pages. The card icons have no accessible name: find them by `[data-table-comment-icon]` and `[data-column-comment-icon]`, and the tooltip as `[data-slot="tooltip-content"]` inside the same header or row (not portaled). A double-click on a column's comment icon still opens the column (CO-04.2). CO-12.1 and TB-05.1 already read the tooltip by hover.
- (2026-12-11, adviser) SN-05.1 already holds in code; part 2 added unit tests (SQL in every dialect, the SVG draws every note).
- (2026-12-11, adviser) PF-01.5's 2,000-table budget missed by 1 to 3 ms once on this branch and passed after; a known near-flake, re-run it, do not change it.

## Code

Files: `apps/web/tests/e2e/export-notes.spec.ts` and `apps/web/tests/e2e/navigation-click-tooltips.spec.ts` (new), possibly `apps/web/tests/e2e/export-images-pages.ts` (shared helpers moved out of `export-images.spec.ts`), `CHANGELOG.md`, `coverage.md`.

1. The tests exactly as `coverage.md` "For part 3" items 1 and 2 list them, with option A (D4): the three SN-05.1 export tests on the real page, the linked file test on both pages, and the comment icon test on both pages (also check a click on the icon does not select the table, and Tab reaches the icon). Skip the optional memory summary test.
2. If helpers move to `export-images-pages.ts`, `export-images.spec.ts` imports them and keeps passing unchanged otherwise.
3. `CHANGELOG.md` under `## [Unreleased]` `### Changed`: "Info tooltips, such as the linked file's and a table's or column's comment icon, now open on click and with Enter or Space, not only on hover."
4. Fill Result in `coverage.md` for every row.
5. Push, read `gh pr checks 572`, fix what this part broke. When every check passes: tick Status, rewrite Handoff (a final summary for the fold), commit, push, `gh pr ready 572`.

Local checks: `bun run check` (never Playwright on the laptop).

## Steps

1. `git pull` on `feat/notes-export-and-tooltips`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#84] ...` or `test:[#84] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 572`.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
