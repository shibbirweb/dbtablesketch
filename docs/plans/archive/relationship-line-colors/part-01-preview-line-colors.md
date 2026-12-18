# Part 1: line colors on the design preview

## Goal

The design preview's relationship popup offers Line color in its expanded details (Default and the 12 table colors, D4), and the preview draws a colored line in its color in every state (D3): RL-13.1 and RL-13.2 on the preview. Then the owner looks at the preview (D1) before part 2.

## Read first

1. This plan's README (Rules, D1 to D4, Handoff).
2. `docs/plans/acceptance/01-canvas-editor.md` RL-13, RL-03, RL-04, RL-10.3.
3. `apps/web/src/lib/features/canvas-ui/relationship-popup-view.svelte` (the shared popup: props, the expanded details at `isExpanded`, on delete and on update).
4. `apps/web/src/lib/features/canvas-ui/relationship-line.svelte` (the shared line: `text-blueprint` or `text-muted-foreground/70` on the `<g>`, `stroke="currentColor"` for the path and the ends).
5. `apps/web/src/lib/features/canvas-ui/group-settings.svelte` (the group color choice: a fieldset of round swatch radios with sr-only labels, the pattern to copy) and `group-colors.ts`; `apps/web/src/lib/features/canvas/table-colors.ts` (`tableColors`, `tableColorName`, `tableColorStyle`).
6. `apps/web/src/lib/features/design-preview/sample-schema.ts` (`SampleRelationship`, ~120), `preview-diagram.svelte.ts` (`setTableColor` ~315 for the change pattern, `reverseRelationshipFlow` ~1469), `canvas/relationship-popup.svelte` (~62 to ~130), `canvas/preview-canvas.svelte` (`<RelationshipLine` ~2093, and where the line's label is drawn with `lineLabelText`).

## Known facts

1. The core already has `relationship.color` (hex or null) and `relationship.update` takes `color` (D2); this part changes only the preview and the shared views.
2. The preview stores table colors by palette name (`TableColorName`), not hex; the real canvas stores hex and draws it with `tableColorStyle`. Both draw with the token `var(--table-<name>)`.
3. The popup and the line are shared views: the real canvas renders them too. New props must be optional or passed by both canvases with today's behavior, so the real canvas looks exactly as now until part 2.

## Code

Files: new `apps/web/src/lib/features/canvas-ui/line-colors.ts` and its test, `relationship-popup-view.svelte`, `relationship-line.svelte`, `apps/web/src/lib/features/design-preview/sample-schema.ts`, `preview-diagram.svelte.ts` and its test, `canvas/relationship-popup.svelte`, `canvas/preview-canvas.svelte`, `apps/web/src/lib/i18n/en.ts`, new `apps/web/tests/e2e/relationships-line-colors.spec.ts`, this README.

1. `line-colors.ts`: `lineColorChoices` built from `tableColorPalette` like `groupColorChoices` (`name`, `label` from `messages.tableColors`, `swatch: var(--table-<name>)`), and a `PopupLineColor` type (`TableColorName | null`, null for Default). Vitest: 12 choices in the palette's order (`test("RL-13.1 ...")`).
2. `relationship-popup-view.svelte`: optional props `lineColor?: string | null` (the palette name, or null) and `onLineColorChange?: (colorName: string | null) => void`. When `onLineColorChange` is given, the expanded details show a "Line color" fieldset under on delete and on update (D4): Default first (a swatch in today's muted line color with a diagonal slash; label "Default"), then the 12 swatches; radios named `relationship-line-color`, checked by `lineColor`, disabled when `isEditable` is false, each with an sr-only label and a `title`. Without the prop nothing changes.
3. `relationship-line.svelte`: an optional `color?: string` prop (a CSS color). When set, the `<g>` uses `style="color: <color>"` instead of the muted or blueprint text class in every state (D3); stroke width, dashes and dimming stay as now. The end labels and markers already use `currentColor`; check that the constraint or kind label (RL-10.3) and the crow's foot circle fill also follow, and make them follow if they do not.
4. Preview model: `SampleRelationship.color?: TableColorName`; `PreviewDiagram.setRelationshipColor(relationshipId, color: TableColorName | null)` through `this.change(...)` (one undo step, nothing when unchanged; null deletes the field). It survives copy and paste and snapshots as the other fields do. Vitest in the preview diagram's test: set, undo, redo, Default clears (`test("RL-13.1 ...")`).
5. Preview popup (`canvas/relationship-popup.svelte`): pass `lineColor={relationship.color ?? null}` and `onLineColorChange={(name) => diagram.setRelationshipColor(relationship.id, name)}`. Preview canvas: pass `color={line.relationship.color ? \`var(--table-${line.relationship.color})\` : undefined}` to `RelationshipLine`, and the same color to the line's label.
6. `messages`: `lineColor: "Line color"`, `defaultLineColor: "Default"`.
7. `relationships-line-colors.spec.ts`, preview only in this part (part 2 adds the real canvas to the same tests):
   - `RL-13.1 the relationship popup's options choose a line color, as one undo step`: open the online shop, click a line, open all options, pick Teal (or the palette's third color): the line's path has the teal token's computed color; Ctrl/Cmd+Z puts back the muted color; redo; Default clears it.
   - `RL-13.2 a colored line keeps its color when hovered and selected, in both themes`: color a line, hover it and select it: its stroke color stays the chosen one (compare to the swatch's computed color) and its width grows as before; switch to dark theme: the color is the dark token's value. An uncolored line still turns blueprint when selected.
8. Stop at the gate (D1): when CI on the head commit passes, tick this part and end; the adviser shows the owner the preview before part 2.

## Steps

1. `git pull` on `feat/relationship-line-colors`; `bun install` if `bun.lock` changed.
2. Follow the Code section; the app's Vitest for the changed files and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the RL-13.1 and RL-13.2 preview tests pass in CI and every check on the head commit passes except the two expanded popup parity comparisons (`design-parity.spec.ts`, a selected line's popup and RL-12.5's hand-shaped line popup and menu), which stay red until part 2 (D5).

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (what part 2 builds on, and the gate).
