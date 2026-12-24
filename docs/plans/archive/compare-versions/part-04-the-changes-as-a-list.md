# Part 4: The changes as a list

## Goal

Compare mode shows the same changes as a list (VH-08.1, VH-08.3).

## Read first

1. This plan's README and part 3's Handoff.
2. VH-08 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The list and the canvas read one `diff` answer, kept in `compare-state.svelte.ts`.
- Long lists in the app draw only the rows near the view (`issues-window.ts`, `virtual-window.ts`); 2,000 tables are the app's size to hold.
- A type is written by `column-type-text.ts`; enums, defaults and actions have their words in the Inspector.
- There is no `compare-state.svelte.ts`: what is compared, its changes and the step are in `compare-mode.svelte`, from `compareSides` (`compare-marks.ts`). The list takes them as they are, so its numbers are the bar's (D8, D9).
- A dialog or menu inside `[data-compare-mode]` does not stop Escape from leaving compare mode, except what `isMenuOrQuestionOpen` knows.
- 2,000 tables: `diff` of two such documents is fast, but its answer can hold tens of thousands of entries. The rows are made once, and only those near the view are drawn.

## Code

Files: `features/version-history/compare/change-list.svelte`, `change-list-rows.ts` and `change-words.ts` (new), `compare-bar.svelte`, the design preview.

1. **Rows** from the answer and both documents: a table on each side, empty where it is not; inside a changed table its columns, indexes, checks and relationships; then enums, groups and notes under headings of their own.
2. **Words** (VH-08.1): "email renamed to email_address", "price: decimal(8,2) to decimal(10,2)", and one form for each field a change can have; a field without words of its own shows its name and both values, never raw JSON.
3. **Show unchanged** adds the tables that did not change; it is off at first and kept while compare mode is open.
4. **Canvas and List** in the bar, the same marks and colors as on the canvas; Previous and Next move in the list; a row's Show on canvas goes to the canvas at that object. A keyboard and a screen reader reach every row, as a table with two headed columns.
5. **On both pages**, the design preview with its pair.
6. **Tests**: a component test of VH-08.1 on a fixture pair; VH-08.3 over every pair of part 1, the counts of the bar, the list and the canvas's marks; `version-compare-list.spec.ts`; 2,000 tables without a long task; axe.

## Steps

1. `git pull` on `feat/compare-versions`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- VH-08.1 and VH-08.3 have tests, and every field a change can have has words.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no row shows raw JSON.
- Tick this part in README Status and rewrite README Handoff.
