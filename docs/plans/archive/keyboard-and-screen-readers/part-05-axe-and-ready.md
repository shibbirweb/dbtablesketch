# Part 5: Axe and ready

## Goal

TH-04.4: axe with every rule on the list, the editor and every dialog in both themes, the CHANGELOG line, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 5" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) The axe pattern to copy: `apps/web/tests/e2e/app-shell.spec.ts` (the test "axe finds no accessibility violations on the diagram list and the editor in light and dark"): `import AxeBuilder from "@axe-core/playwright"`, a loop over `["light", "dark"] as const` with `page.emulateMedia({ colorScheme })`, `new AxeBuilder({ page }).analyze()` with no `withTags` and no `disableRules`, and `expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])`.
- (2026-12-11, adviser) Before axe runs on a dialog opened from a menu, wait for the menu to be gone: `await expect(page.locator("[data-bits-floating-content-wrapper]")).toHaveCount(0)` (`diagram-list.spec.ts`, the Rename diagram test), or axe sees the closing menu outside a landmark.
- (2026-12-11, adviser) Both pages: `sides` and `openSample(page, side, ...)` in `apps/web/tests/e2e/canvas-behavior-pages.ts` open the preview (`/d/online-shop`) or the real editor with the same sample. Find how other specs open each dialog (grep the dialog's name in `tests/e2e/`) and copy those steps; do not invent new ways in.
- (2026-12-11, adviser) Already covered in both themes, not to repeat: Rename diagram, Export, Import, first visit, Preferences, Make a copy, File changed, Saved diagrams, Open with unsaved changes, Replace file, the linked file badge, Save as (both pages).
- (2026-12-11, adviser) Part 4: the real table nodes are `role="button"` named by the card's `sr-only` label (an `aria-label` on them fails axe `label-content-name-mismatch`), and Svelte Flow's connection handles are `aria-hidden` (they failed `nested-interactive`); keep both as they are. One live region on each page.
- (2026-12-11, adviser) The performance job's PF-01.4 and PF-01.5 at 2,000 tables at 15% also miss on `develop` since the large diagram merge (`4cb0a70`): not this part's to fix. If only those miss, re-run the job once (`gh run rerun <run id> --failed`) and write the result in Handoff; never raise a budget.

## Code

Files: `apps/web/tests/e2e/axe-every-screen.spec.ts` (new), `app-shell.spec.ts`, `diagram-list.spec.ts`, `open-and-save.spec.ts` (test titles only), the components axe flags (only if a fix keeps the look), `CHANGELOG.md`, `coverage.md`, this README.

1. `axe-every-screen.spec.ts`: one helper `expectNoAxeViolations(page: Page, where: string)` (runs `AxeBuilder` with every default rule, the message names `where` and the color scheme) and one helper that runs a callback in light, then dark. Each test opens its own page. Tests:
   - "TH-04.4 the diagram list" (with a few diagrams in it).
   - "TH-04.4 the editor on both pages: plain, a selected table, comments shown, the Issues panel open, the relationship popup" (a loop over `sides`; each state in both themes).
   - "TH-04.4 presentation mode".
   - One test per dialog, both themes, named "TH-04.4 the <name> dialog": New diagram, Leave without saving, Reset all positions, the shortcuts sheet, the command palette, About, Delete diagram, Diagram settings, Link column, and "TH-04.4 a read-only tab".
2. Rename the existing axe tests so their titles start with "TH-04.4 " where they already cover a row: in `app-shell.spec.ts`, `diagram-list.spec.ts` (the Rename diagram test) and `open-and-save.spec.ts`. Titles only, no other change.
3. Push and read the e2e shards. For each violation axe reports: fix it when the fix is invisible (a name, a role, a label, `aria-*`, a landmark) on both pages; when a fix would change how anything looks (colors, outlines, sizes), do not fix it: list it in Handoff with the rule id and the element, and for that state keep the test with `test.fixme` and a comment naming the rule (the adviser decides).
4. `CHANGELOG.md` under `## [Unreleased]`, `### Added`, one line for users: every action works from the keyboard: Tab moves between tables on the canvas and pans to tables out of view, Enter opens a table in the Tables list, Shift+Enter adds it to the selection, Alt+Left and Alt+Right change a table's width, F6 moves between the top bar, panels, canvas and status bar, Escape then Tab leaves the canvas, a column's menu opens each of its links, and screen readers hear every change and its undo.
5. Fill Result in `coverage.md` for the TH-04.4 rows. Tick part 5 in Status, rewrite Handoff, commit and push.
6. Wait for CI on the head commit; read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs`, 29 runs, every one success; re-run a known near-flake once with `gh run rerun <run id> --failed`). Then write the pull request description (`gh pr edit 604 --body-file ...`: Summary bullets per criterion TH-04.1 to TH-04.5, the decisions D4 to D9 in one line each, a Test plan of plain bullets naming the spec files, no checkboxes, no tool or model names) and run `gh pr ready 604`.

Local checks: `bun run check` (never Playwright on the laptop).

## Steps

1. `git pull` on `feat/keyboard-and-screen-readers`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#262] ...` or `test:[#262] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 604`.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
