# Part 1: Audit

## Goal

`coverage.md`: CV-19.3 and every CV-19.4 state against the existing comparisons, what `compareEveryObject` leaves out, the preview features without a comparison, the real gaps, and the lists for parts 2 to 4.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `docs/plans/acceptance/01-canvas-editor.md` CV-19 (line 141 to 149) and `docs/plans/11-ui-architecture.md`, Design preview parity (`grep -n "Design preview parity"`).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) The comparisons live in `apps/web/tests/e2e/design-parity.spec.ts` and `design-parity-*.spec.ts` (13 files, about 1,850 lines), with the helpers in `design-parity-pages.ts` (`openBoth`, `compareEveryObject`, `expectNoDifferences`, `comparisonLevels`, `paritySamples`, `themes`, the anti-aliased edge rule near `antiAliasedMark`). List every test title with `grep -n "^\s*test(" design-parity*.spec.ts`; do not read whole files.
- (2026-12-11, adviser) Titles already naming CV-19.3 or CV-19.4 in `design-parity.spec.ts`: every table, group, note and line of each sample at 100% (CV-19.3); each sample at the other levels of detail; a hovered and a selected table; a selected line with its popup and handles; several selected tables, the lasso and the several-tables Inspector; the right-click menus; a selected group and note with their toolbars; snap guides, the shortcuts sheet and the undo message. Other states are compared under their own IDs (TB-13.1 collapsed, TB-14.1 locked, CV-23.1 issue badge, RL-04.3 hovered line, RL-12.5 hand-shaped line, CV-20.1 presentation bar, PF-01.2 names only at 10%, CO-04.3 badges, CO-09.x enums, CV-21.1 focus mode, NV-07.2 search dimming, CV-04.1 minimap, CV-22.1 display options, RL-10.3 line labels, CV-02.3 the dot grid, CV-24.1 tips card, CV-05.1 Reset all positions).
- (2026-12-11, adviser) Known gaps from earlier tasks: the preview's open table header in the Tables list has Show comment fields and Show link details buttons the real header lacks (archived `locate-and-search` Handoff); the Blog's Media group region was once not drawn on the real canvas (check it now); presentation with drawings (CV-19.4 asks for it; CV-20.1 compares the bar only); the preview features list is in `PROGRESS.md` under the Design preview bullet or `HISTORY.md` (`grep -n "35 added\|Design preview" docs/plans/HISTORY.md`).
- (2026-12-11, adviser) TH-04 (#604) added focus rings on `focus-visible` only and named the real table nodes by the card's `sr-only` label; neither should show in a screenshot. Line numbers moved after #591 and #604; re-find them with `grep -n`.

## Code

No code. One row per item in `coverage.md`, from reading the specs and the code (nothing run in a browser; mark what needs a run as (verify)):

- CV-19.3: what `compareEveryObject` screenshots (tables, groups, notes, lines?) and what it skips or masks (grep for masks, skipped ids, `hidden`, tolerance); whether both samples run in both themes; any object kind or object of the two samples left out, and why.
- CV-19.4: one row per state the criterion names (hovered table, selected table, several selected tables, the lasso while drawn, a selected group with its toolbar, a selected line with handles and popup, a hovered line, a hand-shaped line, enum columns and attribute badges on PostgreSQL and on MySQL, a collapsed table, a locked table, issue badges, the context menus, the 50% and 25% levels, presentation mode with drawings): the test that compares it today (spec:line and title) or "none", and whether it compares on both samples and both themes.
- Preview features the real canvas has built since #386 (the criterion's "each preview feature added later"): one row each, with its comparison or "none". Leave out features that are not on the canvas or its panels.
- Real gaps: the open table header buttons (Show comment fields, Show link details: what each does on the preview, `grep -n` in `features/design-preview/` and `features/tables-panel/`), the Blog's Media group, any other difference the specs mark as accepted or skipped.
- Under the table: "For part 2" (the open table header: files, names, behavior tests on both pages, the comparison), "For part 3" and "For part 4" (the missing comparisons and fixes, split in two halves of about the same size, smallest first, each with its spec file `design-parity-<feature>.spec.ts`, the helpers to use and the test title naming CV-19.4), "For part 5" (titles to rename so CV-19.3 and CV-19.4 are named where covered), and questions as Q1, Q2 with a recommended option each.
- Pattern to copy: `docs/plans/archive/keyboard-and-screen-readers/coverage.md`.
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/canvas-pixel-parity`.
2. Write `coverage.md` (clean stop point: after any row group).
3. Add the lists for parts 2 to 5 and any questions.
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#384] audit CV-19 against the comparisons and the preview`), push, wait for CI.

## Done when

- `coverage.md` covers CV-19.3, every CV-19.4 state and the built preview features, with evidence and a Planned in for every gap, and the lists for parts 2 to 5.
- CI passes on the head commit.

## Review before ending

- Re-open two `spec:line` references from the rows and confirm them.
- Tick this part in README Status and rewrite README Handoff.
