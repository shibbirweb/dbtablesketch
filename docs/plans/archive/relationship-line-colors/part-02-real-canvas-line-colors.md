# Part 2: line colors on the real canvas

## Goal

The real canvas matches the preview: the popup's Line color choice changes `relationship.color` through `relationship.update` as one undo step, saved with the diagram, and every line the real canvas draws (Svelte Flow's lines and the plain lines layer) uses its color in every state (D3). The behavior tests of part 1 run on both pages, and a parity comparison covers a colored line (RL-13.1, RL-13.2).

## Read first

1. This plan's README (Rules, D1 to D4, Handoff: what part 1 built and the owner's answer at the gate).
2. `docs/plans/acceptance/01-canvas-editor.md` RL-13, CV-19.4.
3. `apps/web/src/lib/features/canvas/relationship-popup.svelte`, `edges/relationship-edge.svelte`, `plain-lines-layer.svelte`, `table-colors.ts`, `relationship-kinds.ts` (how popup changes become operations).
4. `apps/web/tests/e2e/relationships-line-colors.spec.ts` (part 1) and an existing small `design-parity-*.spec.ts` to copy.

## Known facts

1. The owner approved the preview on 2026-12-18 (D1 closed): the Line color row, Default first, the 12 colors, a colored line keeping its color when hovered or selected (D3, D4). The real canvas matches it exactly.
2. Part 1's shared views take the new props optionally: `relationship-popup-view.svelte` (`lineColor`: palette name or null, `onLineColorChange`), `relationship-line.svelte` and `line-label.svelte` (`color`: a CSS color; set, the `<g>` gets `style="color: ..."` and `data-line-color` instead of the muted or blueprint class). The real canvas passes none of them yet.
3. The real canvas stores colors as hex (`relationship.color`, D2) and draws them with `tableColorStyle` (`canvas/table-colors.ts`: the theme token for a palette hex, the hex itself otherwise); `tableColorName(hex)` gives the palette name for the popup. The palette's hex for a name comes from `tableColors` (`tableColorPalette`).
4. The two D5 parity comparisons in `design-parity.spec.ts` (~582 the selected line's popup, ~697 RL-12.5's hand-shaped line) fail until the real popup has the row; this part makes them pass again with no change to the comparisons.
5. `canvas-behavior.spec.ts` ~2857 `isLineHighlighted` reads the `text-blueprint` class; uncolored lines keep it, so the existing tests are unaffected. Use `data-line-color` or the computed stroke for colored lines.

## Code

Files: `apps/web/src/lib/commands/relationship-actions.svelte.ts` and its test, `apps/web/src/lib/features/canvas/relationship-popup.svelte`, `edges/relationship-edge.svelte`, `plain-lines-layer.svelte`, `apps/web/tests/e2e/relationships-line-colors.spec.ts`, new `apps/web/tests/e2e/design-parity-line-colors.spec.ts`, this README.

1. `RelationshipActions.setColor(relationship, color: string | null)`: nothing when unchanged (compare case-insensitively); otherwise `#apply(labels.change, [{ op: "relationship.update", id, set: { color } }])`, one undo step. Vitest beside the existing `setAction` tests (`test("RL-13.1 ...")`): sends the hex, null clears, unchanged sends nothing.
2. `canvas/relationship-popup.svelte`: pass `lineColor={tableColorName(relationship.color ?? null) ?? null}` and `onLineColorChange={(name) => relationship && void actions.setColor(relationship, name ? hexOf(name) : null)}`, where `hexOf` reads the palette's hex for a name from `tableColors` (put it in `table-colors.ts` as `tableColorHex(name)` with a unit test if none exists). A color outside the palette shows no swatch checked.
3. `edges/relationship-edge.svelte`: pass `color={data.relationship.color ? tableColorStyle(data.relationship.color) : undefined}` to `RelationshipLine` and the same to its `LineLabel` (~510).
4. `plain-lines-layer.svelte`: a colored plain line gets `style="color: ..."` on its `<path>` from `tableColorStyle` (the `<svg>` keeps the muted class for the others), so lines drawn with Optimized view on are colored too.
5. `relationships-line-colors.spec.ts`: `lineColorSides = ["preview", "real"]`; the real side opens the online shop sample in the real editor as the other two-page specs do. Add `RL-13.1 the line color is saved with the diagram`, real only: choose a color, save or let autosave run as the existing save specs do, reload, the line still has the color and the saved JSON's relationship has the palette hex. Add `RL-13.2 a colored line keeps its color in the plain lines layer`, real only, with Optimized view on and enough tables that plain lines are drawn, or skip it with a note if no existing spec setup draws plain lines cheaply.
6. `design-parity-line-colors.spec.ts`: copy a small `design-parity-*.spec.ts`; one comparison per theme, `RL-13.2 and CV-19.4 a colored line, selected, with its expanded popup, matches the design preview`, coloring the same line on both pages through the popup before comparing.

## Steps

1. `git pull` on `feat/relationship-line-colors`; `bun install` if `bun.lock` changed.
2. Follow the Code section; the app's Vitest for the changed files and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the RL-13.1 and RL-13.2 tests pass on both pages in CI, the new parity comparison passes and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
