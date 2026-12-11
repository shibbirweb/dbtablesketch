# Part 3: Missing states

## Goal

The first half of part 1's list: each CV-19.4 state or preview feature without a comparison gets one, and the real canvas is fixed where it differs.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 3" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1's "For part 3" in `coverage.md` is the spec for the items (C9 a selected hand-shaped line, C17 the context submenus, F30 and F33 the canvas toolbar, controls, zoom menu and canvas options menu), with the selectors, the line ids and the spec lines to copy from.
- (2026-12-11, adviser) D5: the Color submenu compares the 6 colors both pages have, one `menuitemradio` element each; the real menu's extra colors are the accepted difference. D6: these states run on the online shop only (C9 also on the Blog's `comments.author_id->users.id`, as part 1 lists).
- (2026-12-11, adviser) Helpers live in `apps/web/tests/e2e/design-parity-pages.ts`; part 1 suggests moving `pointOnLine` and `setComparisonStyleOff` from `design-parity.spec.ts` into it and exporting them. Move them (the existing tests import them from there), do not copy them.

## Code

Files: `apps/web/tests/e2e/design-parity-pages.ts`, `design-parity-open-table-header.spec.ts`, `features/tables-panel/column-list.svelte` and the index list component, `design-parity.spec.ts` (imports only), `design-parity-hand-shaped-line.spec.ts`, `design-parity-context-submenus.spec.ts`, `design-parity-canvas-controls.spec.ts` (new), and on the real side only where a comparison shows a difference: `features/canvas/canvas-controls.svelte`, `features/canvas/diagram-canvas.svelte`, the real menus' components; `coverage.md`.

1. Move `pointOnLine` and `setComparisonStyleOff` to `design-parity-pages.ts`, export them, import them in `design-parity.spec.ts`. One commit, no behavior change.
2. C9 `design-parity-hand-shaped-line.spec.ts`, as `coverage.md` item 1. Title: `CV-19.4 a selected hand-shaped line with its corner and segment handles matches the design preview on the ${sample.name} in the ${theme} theme`.
3. C17 `design-parity-context-submenus.spec.ts`, as item 2, with D5 for Color. Title: `CV-19.4 the Move to group, Arrange and Color submenus of the right-click menus match the design preview in the ${theme} theme`.
4. F30 and F33 `design-parity-canvas-controls.spec.ts`, as item 3. Title: `CV-19.4 the canvas toolbar, the canvas controls, the zoom menu and the canvas options menu match the design preview in the ${theme} theme`.
5. The rest of the open table section (part 2 Handoff): Templates, Add index, Add column and the index list. Extend `design-parity-open-table-header.spec.ts` with one test comparing the whole open `orders` section below the columns (title `CV-19.4 the open table's Templates, Add column, Add index and index list match the design preview in the ${theme} theme`), then fix the real side: `column-list.svelte` `mt-2` to the preview's `mt-3`, the Add index button's classes, the index list's place after the buttons, each as the preview's markup.
6. Push after each spec and read the parity shards. Where pixels differ, change the real component to the preview's markup and classes (copy them), never the preview; a difference you cannot close without changing the preview goes to `coverage.md` with a recommended option, and that one comparison is `test.fixme` with a comment naming the row (the adviser decides).
7. Fill Result in `coverage.md` for C9, C17, F30, F33 and the open table section (a new row under F34).

Local checks: `bun run check` (the specs are Playwright: CI runs them).

## Steps

1. `git pull` on `feat/canvas-pixel-parity`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#384] ...`, `fix:[#384] ...` or `test:[#384] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
