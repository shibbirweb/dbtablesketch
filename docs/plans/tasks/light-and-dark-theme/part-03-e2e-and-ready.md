# Part 3: E2e and ready

## Goal

E2e tests naming TH-01.1 (system default emulated, the three choices, remembered after a reload) and TH-01.2 (axe color-contrast on every screen and dialog in both themes), the CHANGELOG line, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 3" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 2 changed the approved colors (D4) and the outside-palette header tint (D5, 8%), with a unit contrast test; every check passed on `2a01bb1`. TH-01.1 already worked (mode-watcher, View > Theme in the shared menu bar); TH-01.2 covers text contrast and meaningful icons and lines (field outlines out of scope, D4).
- (2026-12-11, adviser) PF-03.1 (the 1 MB import under 1000 ms) missed once at 1129 ms on this branch and on `develop`, passing on re-run: a runner-speed near-flake, re-run it, do not change it here.
- (2026-12-11, adviser) Patterns: axe as `new AxeBuilder({ page }).withRules(["color-contrast"])` (`tests/e2e/app-shell.spec.ts:28` runs every rule); a `.dbts.json` fixture opened as `tests/e2e/open-and-save.spec.ts:68` does; `sides`, `openSample` in `tests/e2e/canvas-behavior-pages.ts`.

## Code

Files: `apps/web/tests/e2e/theme-light-and-dark.spec.ts` (new; if it grows past about 300 lines, split TH-01.2's dialog states into `theme-contrast-dialogs.spec.ts`), a fixture under `apps/web/tests/e2e/fixtures/` if one is needed for item 4, `CHANGELOG.md`, `coverage.md`.

1. The tests exactly as `coverage.md` "For part 3" items 1 to 5 list them, each test on its own page.
2. `CHANGELOG.md` under `## [Unreleased]` `### Changed`: "Warning and delete colors are easier to read in both themes, and tables with an imported color outside the palette get a lighter header tint."
3. Fill Result for every row in `coverage.md`.
4. Push, read the commit's own checks (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs`), fix what this part broke; an axe violation the tests find in a state part 2 did not fix is a finding: fix it only if it is one of the approved tokens' uses, else write it in Handoff and end blocked. When every check passes: tick Status, rewrite Handoff (a final summary for the fold), commit, push, `gh pr ready 581`.

Local checks: `bun run check` (never Playwright on the laptop).

## Steps

1. `git pull` on `feat/light-and-dark-theme`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#259] ...` or `test:[#259] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 581`.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
