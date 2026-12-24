# Part 2: Compare mode in the design preview

## Goal

The design preview shows compare mode on the online shop pair (VH-05.2).

## Read first

1. This plan's README and part 1's Handoff.
2. VH-05 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The real canvas draws with `features/canvas/` and the design preview with `features/design-preview/canvas/`; both take the look of cards, rows and lines from `features/canvas-ui/`.
- `version-bar.svelte` is the bar above a version, and `shell/read-only-canvas.svelte` a canvas that edits nothing (D15 of version history).
- The preview is the owner's reference: this part adds to it and changes nothing that is there. Colors come from the design tokens, in both themes.
- The pair to draw is `online-shop.base.dbts.json` and `online-shop.other.dbts.json` in `packages/core-protocol/fixtures/document-diff/`. `readDiagramFile` and `knownDiagramParts` (`packages/file-format`) read a side as the core does.
- What the bar counts and steps through is D8. `column_order` marks the table and no row; a changed `group_id` is a change of the table.
- `core.wasm` has 787 bytes left: this task changes no Rust any more.

## Code

Files: `packages/file-format` (D4), `features/version-history/compare/` (new: `compare-bar.svelte`, `compare-marks.ts`), the shared card, row and line looks in `canvas-ui/`, the design preview's version pages and menu.

1. **The document of both sides** (D3, D4): a function of the two documents and the `diff` answer; removed tables, columns, relationships, groups and notes are put back at their old place, a removed column after the one it followed; a removed object whose id or name is taken again keeps an id of its own. Pure, tested on part 1's fixtures.
2. **The marks**: added green, changed amber, removed red with the name struck through, on a table's header and border, a column's row, a line, a group and a note. Never by color alone: a sign or a word goes with each, and a screen reader hears "added", "changed" or "removed". Contrast holds in both themes, also on tables with a color of their own, which compare mode leaves out.
3. **The bar**: what is compared, the legend, the counts ("3 added, 2 changed, 1 removed", which objects count said in Handoff: tables, columns and the rest of the list, layout never), Previous, Next and Exit compare. At 360 px it wraps and hides nothing.
4. **In the design preview** Compare with current is in a version's menu and on its page and opens the online shop pair; Previous and Next step, Exit leaves.
5. **Tests**: Vitest for the document of both sides and the counts; `version-compare-preview.spec.ts`; the bar and the canvas in `axe-every-screen.spec.ts` in both themes.

## Steps

1. `git pull` on `feat/compare-versions`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Compare mode can be looked at in the design preview in both themes, and passes axe.
- Nothing else in the design preview changed.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no color stands alone for a meaning.
- Tick this part in README Status and rewrite README Handoff.
