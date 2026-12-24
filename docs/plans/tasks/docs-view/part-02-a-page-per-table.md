# Part 2: A page per table

## Goal

Every table has a page that says all there is about it, and every column a link.

## Read first

1. This plan's README and part 1's Handoff.
2. DC-02 and DC-04 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `shared-table-panel.svelte` words a column's attributes; `change-words.ts` a relationship's and an index's.
- Clipboard access is refused without HTTPS: `share-link.ts` has the way around it.
- `DocsTable` has everything the page shows already (part 1's Handoff), and `readDocsTableName` reads the path as the browser has it, still encoded; the route is `docs/[...tablePath]`.
- Two tables of one name can both be there while a diagram has an issue (`duplicate_table_name`), and two columns too: the first one is shown, and nothing breaks.
- A group's color, a table's color and positions are no documentation and stay out.

## Code

Files: `features/docs/` (`docs-table.svelte`, `docs-column-row.svelte`, `docs-relationships.svelte`, `copy-link-button.svelte` new), `routes/d/[id]/docs/[...table]/`.

1. **The page** (DC-02.1 to DC-02.4): columns, indexes, checks, References and Referenced by, enum values; comments with their line breaks, as text.
2. **Keys** link to the column they point at.
3. **A column's link** (DC-04): Copy link on hover and focus, the row brought into view and marked until the next click; a column that is not there.
4. **A table that is not there** (DC-02.5).
5. **Tests**: `docs-table.spec.ts` on both pages, each dialect's attributes in Vitest, a comment with `<script>`.

## Steps

1. `git pull` on `feat/docs-view`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DC-02.1 to DC-02.5, DC-04.1 and DC-04.2 have tests on both pages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A wide table scrolls inside the page, not the page itself.
- Tick this part in README Status and rewrite README Handoff.
