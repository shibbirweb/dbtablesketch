# Part 2: Checks on both pages

## Goal

Checks are edited in the Tables list and seen on the canvas, on both pages (CO-20.1 to CO-20.3).

## Read first

1. This plan's README and part 1's Handoff.
2. CO-20.1 to CO-20.3 and CO-04 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`), IX-03 for the index section.
3. The files the Code section names.

## Known facts

- `column-attributes-row.svelte`, `column-attributes-toggle.svelte` and `column-attribute-summary.ts` are shared by both pages; `index-list.svelte`, `index-row.svelte` and `index-section.ts` are the pattern for a section that hides when empty and has a draft row.
- The AI and = badges of a column are drawn by the shared table card, with the width of a fitted table measured for them; the image export draws its own.
- An expression is never empty (D4): the core refuses `""`, so an emptied field keeps the old text, and an emptied draft goes away. MariaDB takes no name on a column's check: the export writes a named one as the table's.
- `check_unknown_column` looks at a table's own checks only (`validation/warning_rules.rs` and its twin); D6 widens it to the columns' checks. Its objects are the table, the column when the check is on one, then the check.
- The first load has under 2,000 bytes left (208,138 of 210,000), and the playground's branch makes about 1,300 of room when it is merged: load the check editors when they are first shown, and put their words outside `en.ts`.
- `change-words.ts` of compare mode already says a check's fields.

## Code

Files: `features/tables-panel/` (`column-checks.svelte`, `check-list.svelte`, `check-section.ts` new), `canvas-ui/table-card/`, `canvas-ui/image-export/`, `features/design-preview/` (state, sample, issues), the render data in both cores (whether a column has checks, and their texts), `i18n/editor-messages.ts`.

1. **A column's checks** in its attributes row: a list of expressions, each with an optional name, Add check with a draft that is made on Enter or blur and dropped when empty, each change one undo step. The toggle is highlighted and its tooltip lists the expressions.
2. **A table's checks** under its indexes: the section, Add check in the table's menu beside Add index, rows with name and expression in the monospaced font, Delete.
3. **The badge** (CO-20.3) beside the others, with the expressions in its tooltip, in the card, in a fitted width and in the exported images; the minimap and the far zoom levels stay as they are.
4. **D6** in both cores, with a case in `fixtures/issues/checks.*`.
5. **The Issues panel's** three new codes with their words, and Show on canvas.
6. **Tests**: `columns-checks.spec.ts` on both pages (add, name, edit, remove, undo, keyboard, 360 px), `design-parity-checks.spec.ts` for the row, the section and the badge in both themes, axe, a screen reader's names for each field.

## Steps

1. `git pull` on `feat/checks-and-schemas`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CO-20.1 to CO-20.3 have tests on both pages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The existing pixel comparisons pass without a new picture.
- Tick this part in README Status and rewrite README Handoff.
