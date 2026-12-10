# Part 3: E2e and ready

## Goal

E2e tests on both pages naming NV-05.1, NV-05.2 and NV-01.1 from the listed steps, the CHANGELOG line, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 3" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 2 added File > New "New diagram" (`Mod+Alt+N`) on the real page, which goes to the list with the New diagram dialog open (`features/diagrams/new-diagram-link.ts`, D4); `isEnabledInMenus` disables Edit > Group with no table selected and View > Zoom to selection with nothing selected (real page; the preview has no Zoom to selection item); Select all stays on the real page only (D5).
- (2026-12-11, adviser) Patterns: `tests/e2e/help-about.spec.ts` (menus on both pages), `tests/e2e/open-newer-file.spec.ts:51` (a read-only file), `sides`, `openSample`, `clickHeader` in `tests/e2e/canvas-behavior-pages.ts`; shortcut text from `commands/shortcut-format.ts` (`formatShortcut`).

## Code

Files: `apps/web/tests/e2e/shell-menu-bar.spec.ts` and `apps/web/tests/e2e/shell-left-panel.spec.ts` (new), `CHANGELOG.md`, `coverage.md`.

1. The two spec files exactly as `coverage.md` "For part 3" lists them (seven menu tests, four left panel tests), each test on its own page, on both pages where both have the feature, with these additions from part 2: the File menu test on the real page also chooses "New diagram" and expects the list page with the "New diagram" dialog open; the disabled test on the real page also checks View > Zoom to selection is disabled with nothing selected; Select all is checked on the real page only.
2. Match shortcut text with a regular expression that accepts either platform's form (`Ctrl+Z` or `⌘Z`), since CI runs Linux.
3. `CHANGELOG.md` under `## [Unreleased]`: "File > New diagram (Ctrl+Alt+N) opens the diagram list with the New diagram dialog, and menu items that cannot run yet, such as Group with no table selected, are shown disabled." (under `### Added`; adjust the shortcut text to the real one).
4. Fill Result for every row in `coverage.md`.
5. Push, read `gh pr checks 571`, fix what this part broke (a test failing because of the app, not the test, is a finding: fix it only if small and within these menus or the panel, else write it in Handoff and end blocked). When every check passes: tick Status, rewrite Handoff (a final summary for the fold), commit, push, `gh pr ready 571`.

Local checks: `bun run check` (never Playwright on the laptop).

## Steps

1. `git pull` on `feat/menu-bar-and-left-panel`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#98] ...` or `test:[#98] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 571`.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
