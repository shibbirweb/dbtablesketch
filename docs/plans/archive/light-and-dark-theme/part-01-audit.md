# Part 1: Audit

## Goal

`coverage.md`: TH-01.1 and TH-01.2 checked against the code on the branch and against the design preview, with what exists (`path:line`), what the preview does, the gap (or `none`: only a test is missing) and the part that closes it (2 for code, 3 for e2e tests). No code changes.

## Read first

- `README.md` (rules, the `coverage.md` format, D2) and Handoff.
- `docs/plans/acceptance/07-platform.md` lines 66 to 72 (TH-01).
- The code below, by `grep -n` and line ranges.

## Known facts

- (2026-12-11, adviser) The theme toggle: `packages/ui/src/lib/components/theme/theme-toggle.svelte` (used on the list page and the editor); the shared colors: `packages/ui/src/theme.css` (also the website's `global.css`); table and note colors: search `table-colors` or `noteColors` under `apps/web/src/lib`.
- (2026-12-11, adviser) axe already runs in light and dark on the diagram list and the editor (`apps/web/tests/e2e/app-shell.spec.ts:28`; also `diagram-list.spec.ts`), and WS-10.2 runs axe on the website.
- (2026-12-11, adviser) TH-01 is In progress with one criterion ticked (read which one).

## Code

No code. One row per criterion part, from reading the code and the preview's code:

- TH-01.1: the default (does the app follow `prefers-color-scheme` with no stored choice), View > Theme (does it exist with System, Light, Dark on each page; the preview's menu wins), where the choice is stored and whether it survives a reload.
- TH-01.2: run axe's `color-contrast` rule mentally from the code is not enough: compute the contrast ratio of each text and background pair the palette defines (theme tokens in `theme.css`, each table color's header text on its fill, each note color's text on its paper) in both themes, with a throwaway script under `~/prefetch/dbtablesketch/light-and-dark-theme/` (never committed); list every pair under 4.5:1 for text (3:1 for large text and UI parts). Which dialogs and screens the existing axe tests do not open.
- Every failing pair the design preview also shows: write it as a Q (the fix changes the preview's look and needs the owner).
- Each row's Planned in: 2 for code changes and unit tests, 3 for e2e tests; under the table a "For part 2" list (smallest first, with files and lines) and a "For part 3" list (each e2e test with its title and steps, and which page: both pages where the preview has the feature), and any question for the adviser as Q1, Q2.
- Pattern to copy: `docs/plans/archive/schema-issues/coverage.md` (rows, the two lists, questions).
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/light-and-dark-theme`.
2. Write `coverage.md` (clean stop point: after any row).
3. Add the "For part 2" and "For part 3" lists and any questions.
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#259] audit TH-01.1 and TH-01.2 against the code and the preview`), push, wait for CI.

## Done when

- `coverage.md` has a row per criterion part with evidence and a Planned in for every gap, and the two lists.
- CI passes on the head commit.

## Review before ending

- Re-open two `path:line` references from the rows and confirm them.
- Tick this part in README Status and rewrite README Handoff.
