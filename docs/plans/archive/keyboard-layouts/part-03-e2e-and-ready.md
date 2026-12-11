# Part 3: E2e and ready

## Goal

E2e tests naming NV-09.2 that dispatch German and French key events (and macOS Option) for a few character and Option shortcuts on both pages, the CHANGELOG line, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 3" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 2: `shortcutMatch` with the four rules (D7 narrows the code fallback), key matches before code matches in `CommandRegistry.runShortcut`, 45 unit tests; every check passed on `1aa8ed1`. The design preview keeps its own key handling (D4), so the cases it does not pass run on the real page only.
- (2026-12-11, adviser) Playwright's `keyboard.press` types with a US layout: dispatch `new KeyboardEvent("keydown", { key, code, ctrlKey, shiftKey, altKey, bubbles: true })` on the focused canvas instead (`page.evaluate` or `locator.dispatchEvent`). Helpers: `sides`, `openSample` in `tests/e2e/canvas-behavior-pages.ts`.

## Code

Files: `apps/web/tests/e2e/navigation-keyboard-layouts.spec.ts` (new), `CHANGELOG.md`, `coverage.md`.

1. The six cases exactly as `coverage.md` "For part 3" lists them, titled `NV-09.2 <layout> <keys> ...`, each test on its own page: cases 1 to 4 on both pages, cases 5 and 6 on the real page only. Put the dispatch in one small helper in the spec (`pressOnLayout(page, { key, code, ctrlKey, shiftKey, altKey })`).
2. `CHANGELOG.md` under `## [Unreleased]` `### Fixed`: "Shortcuts follow the character printed on your key on UK, German and French keyboards: for example Ctrl+Y no longer undoes on a German keyboard, Ctrl+Q no longer selects all on a French one, and the left panel toggles with the key that prints \ or |."
3. Fill Result for every row in `coverage.md`.
4. Push, read the commit's own checks (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs`), fix what this part broke. When every check passes: tick Status, rewrite Handoff (a final summary for the fold, including the follow-up: the preview's key handling, D4), commit, push, `gh pr ready 585`.

Local checks: `bun run check` (never Playwright on the laptop).

## Steps

1. `git pull` on `feat/keyboard-layouts`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#102] ...` or `test:[#102] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 585`.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
