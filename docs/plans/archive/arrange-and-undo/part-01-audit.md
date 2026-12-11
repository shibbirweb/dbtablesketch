# Part 1: Audit

## Goal

`coverage.md`: SE-10.1 and SE-04.1 checked against the code on the branch and against the design preview, with what exists (`path:line`), what the preview does, the gap (or `none`: only a test is missing) and the part that closes it (2 for code, 3 for e2e tests). No code changes.

## Read first

- `README.md` (rules, the `coverage.md` format, D2) and Handoff.
- `docs/plans/acceptance/01-canvas-editor.md` lines 711 to 720 (SE-04) and 755 to 760 (SE-10).
- The code below, by `grep -n` and line ranges.

## Known facts

- (2026-12-11, adviser) Arrange: `features/canvas-ui/arrange-tables.ts` (pure geometry), used by `features/canvas-ui/several-tables-inspector.svelte` and `canvas-context-menu-view.svelte` (shared by both pages) and by the preview's `features/design-preview/editor-actions.ts`.
- (2026-12-11, adviser) History: the core's `core/ts-core/history.ts` and `change-recorder.ts`; SE-04.2 to SE-04.4 are ticked (check their wording to see what is already proven); undo messages (SE-04.4) exist.
- (2026-12-11, adviser) Locked tables: TB-14 (ticked); snap guides and nudge: CV-14.3, SE-11.

## Code

No code. One row per criterion part, from reading the code and the preview's code:

- SE-10.1: one row per action (align left, center, right, top, middle, bottom; space across, down) from the inspector and from the context menu on each page: does it exist, is it one undo step (one `apply` with one history entry), do locked tables stay, does spacing need three or more; existing tests that name SE-10 (`grep -rn SE-10 apps/web`).
- SE-04.1: one row per change kind (move a table, edit a name or column, add a table or column, delete, import, paste): is it undone by Ctrl/Cmd+Z and redone by Ctrl/Cmd+Shift+Z on each page (key handling in `commands/editor-commands.ts`), and is it one history entry; existing tests that name SE-04.
- Each row's Planned in: 2 for code changes and unit tests, 3 for e2e tests; under the table a "For part 2" list (smallest first, with files and lines) and a "For part 3" list (each e2e test with its title and steps, and which page: both pages where the preview has the feature), and any question for the adviser as Q1, Q2.
- Pattern to copy: `docs/plans/archive/schema-issues/coverage.md` (rows, the two lists, questions).
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/arrange-and-undo`.
2. Write `coverage.md` (clean stop point: after any row).
3. Add the "For part 2" and "For part 3" lists and any questions.
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#399] audit SE-10.1 and SE-04.1 against the code and the preview`), push, wait for CI.

## Done when

- `coverage.md` has a row per criterion part with evidence and a Planned in for every gap, and the two lists.
- CI passes on the head commit.

## Review before ending

- Re-open two `path:line` references from the rows and confirm them.
- Tick this part in README Status and rewrite README Handoff.
