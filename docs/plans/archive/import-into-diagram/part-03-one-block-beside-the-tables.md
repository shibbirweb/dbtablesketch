# Part 3: One block beside the tables

## Goal

An import lands as one block beside the tables it links to, laid out by its relationships, over nothing that is there (CV-06.1 to CV-06.3).

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/acceptance/01-canvas-editor.md`, CV-06, CV-05.2 and IM-05.6 in `03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `position_beside` in `import/import_requests.rs` (`positionBeside` in `requests/import-requests.ts`) puts an import 80 units right of everything, level with its top, leaving out what Override deletes; an empty diagram takes (80, 80), and `open` of an SQL file does too (`open_imported.rs`, `session-requests.ts`).
- The SQL parse gives its tables a near-square grid in input order (`import_layout`). The paste moves the whole payload by one offset, so that its top left corner lands on `position`.
- Reset all positions is `auto_layout_operations(document, view, snap_step)` in `tools/auto_layout.rs` (`auto-layout.ts`), in `core.wasm` already. It takes a diagram and answers operations; the app sends `snap_step` with `layout.auto`.
- `convert_import` shows how to make a diagram of parsed objects and run core code on it.
- `links_to_diagram` answers the relationships to canvas tables (`to` has the diagram's ids) before the paste. Our own files give none.
- `index_entry_for(document, id, view)` is an object's box on the canvas, for tables, groups and notes.
- A 1 MiB import has to stay under 1,350 ms (PF-03.1; worst measured 1,224), and its layout now comes on top.

## Code

Files: `import/import_requests.rs` and `requests/import-requests.ts`; new `import/import_placement.rs` and `import-placement.ts`; `tools/auto_layout.rs` and `auto-layout.ts` only to share what both use; `open_imported.rs` and `session-requests.ts`; the request type of `import.apply` with its generated type, and its callers in the app; new shared cases `packages/core-protocol/fixtures/import-placement/`; `docs/plans/09-core-interface.md`; this README.

1. **Inside the block** (CV-06.3, D12). When an import without positions of its own is applied or opened (every format but ours), its parsed objects are laid out as Reset all positions lays out a diagram of them alone, with the session's view and the same `snap_step`. The parse and its fixtures stay as they are: its grid is the start order. Our own files keep their positions.
2. **Beside the linked tables** (CV-06.1, D13). With links: the box around the linked canvas tables, and the block's own box (tables, groups and notes, with the heights they will have). Try right, below, left, above, each 80 units away; right and left are level with the linked box's top, below and above with its left edge. Take the first side where the block's box overlaps no table, group or note that stays, by `index_entry_for`. None free: as without links.
   Without links: right of everything, level with its top, as now (CV-06.2).
3. **On the grid:** the offset is a multiple of `snap_step`, rounded away from what the block stands beside, so the space is 80 or up to one step more and nothing touches. `import.apply` takes an optional `snap_step` as `layout.auto` does, and the app sends the same value it sends there; without one, whole units.
4. **An empty diagram** (CV-06.2, D14): the block starts where Reset all positions starts, so a reset right after the import moves nothing (a test).
5. A `position` in the request wins, as now. The import is still one undo step, and a redo gives the same places.
6. **Speed:** one pass over the canvas for the boxes. Time the 1 MiB case of the tests with and without the layout and write both in Handoff; CI's `performance` job decides. If it misses its budget, find what is slow in the layout before anything else; never widen a budget.
7. **Tests**, titles by criterion, in both cores from the shared cases: links to one and to three tables; each of the four sides taken in turn, by a table, a group and a note; all four taken; a linked table inside a group; Override of a linked table's neighbor; 1, 10 and 200 imported tables with no overlap and every position on the grid; our own file beside a full diagram, its inner positions unchanged; an SQL import with a foreign key cycle. The positions in `import-our-files` and `import-links` cases change: write them again and check that nothing but positions differs.
8. **Size:** as part 2, reuse what is there and write the sizes in Handoff; the owner raised the budgets on 2026-12-23 (#911: `core.wasm` 400,000, `import.wasm` 820,000, both 1,220,000). CI builds this branch merged with `develop`, so the `js` job passes once #911 is there; red for the old numbers before that is not this part's fault.
9. `09-core-interface.md`: where an import goes. No CHANGELOG line: part 4 adds it.

## Steps

1. `git pull` on `feat/import-into-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every criterion of CV-06 has a test in both cores.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; an import into an empty diagram gives what it gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
