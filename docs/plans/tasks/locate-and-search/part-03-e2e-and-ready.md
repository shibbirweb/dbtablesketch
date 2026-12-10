# Part 3: E2e and ready

## Goal

E2e tests on both pages naming CV-08.1, CV-08.2 (reduced motion emulated) and NV-07.1, the CHANGELOG line, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 3" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) D4 and D5 reworded CV-08 and NV-07.1 to what the preview does: select and center (instant under reduced motion), no pulse; Ctrl/Cmd+F opens the Tables list search, which matches a name holding the typed text. Part 2 added the open table's Locate button on the real page (`features/tables-panel/table-list-item.svelte:221` to `:228`).
- (2026-12-11, adviser) Helpers: `sides`, `openSample`, `card` in `tests/e2e/canvas-behavior-pages.ts`; the Issues panel setup for a table without a primary key in `tests/e2e/issues-schema.spec.ts`; reduced motion with `page.emulateMedia({ reducedMotion: "reduce" })`.

## Code

Files: `apps/web/tests/e2e/navigation-locate-and-search.spec.ts` (new), `CHANGELOG.md`, `coverage.md`.

1. The spec as `coverage.md` "For part 3" items 1 to 5 describe, on both pages, each test on its own page, without the "With Q1 A" checks (D4 chose option B): CV-08.1 from the Tables list, its search, the Issues panel and the open table's Locate button (selected and centered within a few pixels once still); CV-08.2 (reduced motion: centered on the next frame); NV-07.1 (Ctrl/Cmd+F opens and focuses the search, even from a field; matching by a name holding the text, by column too; choosing a result locates).
2. `CHANGELOG.md` under `## [Unreleased]` `### Added`, one user line: "An open table in the Tables list has a Locate button that selects the table and moves it to the middle of the view."
3. Fill Result in `coverage.md` for every row.
4. Push, read `gh pr checks 570`, fix what this part broke. When every check passes: tick Status, rewrite Handoff (a final summary for the fold, and the preview's header buttons the real page lacks: Show comment fields, Show link details), commit, push, `gh pr ready 570`.

Local checks: `bun run check` (never Playwright on the laptop).

## Steps

1. `git pull` on `feat/locate-and-search`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#8] ...` or `test:[#8] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 570`.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
