# Part 3: Search and speed

## Goal

Any table or column is found by typing, and 2,000 tables stay quick.

## Read first

1. This plan's README and part 2's Handoff.
2. DC-03 and DC-01.6 in `docs/plans/acceptance/03-import-export.md` (`grep -n`), NV-03 in `docs/plans/acceptance/01-canvas-editor.md`.
3. The files the Code section names.

## Known facts

- The core's `search` and the command palette order and mark matches; `virtua` draws long lists.
- The router keeps the page's scroll, not that of a box inside it.
- The search has the description on the page (`tables`, with their columns), so it needs no core: compare a plain search of it with the core's rules (case ignored, exact names first, then those that start with the text, then the rest by name) on 2,000 tables with 22,000 columns.
- DC-02.5 is finished here: the search open on the page of a table that is not there, with its test.
- A page that draws its lists in steps must still find a column by its link, and the browser's own find in page should find what is on screen; say in Handoff what it does not.

## Code

Files: `features/docs/` (`docs-search.svelte`, `docs-search.ts` new), `apps/web/tests/performance/`, `performance-budgets.json`.

1. **The search** (DC-03.1, DC-03.2): Ctrl/Cmd+K and the button, tables then columns, Enter opens; nothing of the editor's palette loads.
2. **Back and forward** (DC-03.3) return to the page and its place.
3. **2,000 tables** (DC-01.6): the overview and a search within the new `docs` budget, set from the worst CI measurement plus about 10%, no task over 50 ms.
4. **Tests**: `docs-search.spec.ts` on both pages, `docs-speed.spec.ts` in the performance job.

## Steps

1. `git pull` on `feat/docs-view`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DC-03.1 to DC-03.3 and DC-01.6 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A search that finds nothing says so, and is told to a screen reader.
- Tick this part in README Status and rewrite README Handoff.
