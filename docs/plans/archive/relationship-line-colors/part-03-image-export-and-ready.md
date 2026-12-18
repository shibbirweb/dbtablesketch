# Part 3: line colors in image export, ready

## Goal

PNG and SVG image export draw each line, its ends and its label in its color, in the Online docs style (the theme's token values) and in Print (the print palette), as `imageTableColor` does for tables (RL-13.3). Then the CHANGELOG line and the pull request ready.

## Read first

1. This plan's README (Rules, D2, D3, Handoff).
2. `docs/plans/acceptance/01-canvas-editor.md` RL-13.3; `03-import-export.md` the image export criteria.
3. `apps/web/src/lib/features/canvas-ui/image-export/svg-lines.ts` (`relationshipSvg`, `relationshipLabelSvg`, `colors.lineMuted`), `image-colors.ts` (`imageTableColor`), `diagram-svg.ts` and `diagram-svg.test.ts`.

## Known facts

1. Parts 1 and 2 done: both canvases draw a colored line, its ends and its line label in `tableColorStyle(relationship.color)` at full strength in every state (D3); a line with no color stays muted. The canvas's `line-label.svelte` with a `color` sets the label's text color (check what it changes: text only, or the box border too) and the image matches that.
2. `svg-lines.ts`: `relationshipSvg` draws every line with `colors.lineMuted` at `lineOpacity` 0.7 (path, crow's foot marks, optional circles, Labels notation text); `relationshipLabelSvg` and `lineLabelSvg` draw the label text in `colors.mutedForeground`. `RelationshipRender` (`packages/core-protocol/src/generated/RelationshipRender.ts`) has `color`.
3. `image-colors.ts` `imageTableColor(color, colors)` gives the theme's value of a palette color (Online docs from the page's tokens, Print from `printColors.tableColors`), a color from elsewhere as it is: the same rule the canvas uses.
4. `diagram-svg.test.ts` needs the WASM core and fails locally in this worktree (no WASM build); CI runs it. Unit tests of `relationshipSvg` with a hand-built `RelationshipRender` and two `TableRender`s need no WASM.
5. PG-11.2 (`saving-save-as.spec.ts:77`, the Save as shortcut) failed twice in one attempt during part 2 and passed on re-run: treat it as a known flake (re-run once).

## Code

Files: `apps/web/src/lib/features/canvas-ui/image-export/svg-lines.ts`, a new `svg-lines.test.ts` beside it, `CHANGELOG.md`, this README.

1. `relationshipSvg`: when `relationship.color` is set, `lineColor = imageTableColor(relationship.color, colors)` and opacity 1 for the path, the marks, the optional circles' stroke and the Labels notation text; otherwise exactly as now (`colors.lineMuted`, 0.7). `relationshipLabelSvg` passes the color to `lineLabelSvg`, which uses it for the label text (and whatever else `line-label.svelte` colors) instead of `colors.mutedForeground`.
2. `svg-lines.test.ts` (Vitest, no WASM): build two `TableRender`s and a `RelationshipRender` side by side; tests named `RL-13.3 ...`: a teal line in Online docs colors (a `readImageColors`-like object or `printColors` with a changed `tableColors.teal`) draws its path, crow's foot marks and end labels with that theme value at full opacity; Print uses `printColors.tableColors.teal`; `#ff00aa` is drawn as it is; a line with no color is still `lineMuted` at 0.7; the line label's text takes the line color.
3. `CHANGELOG.md` under `## [Unreleased]` `### Added`, one line for users: each relationship line can have its own color, picked from the 12 table colors under the relationship popup's options (Default keeps today's color); the color is saved with the diagram and shows in PNG and SVG exports.
4. After CI on the head commit passes: `gh pr edit 840 --body-file <file>` with the three parts' results (#837 to #839), RL-13.1 to RL-13.3, D5 and the parity note (a colored line whose ends meet other lines differs from the preview by a few anti-aliased pixels, so the comparison colors a line with ends of its own), and the Test plan as plain bullets; no "Closes" line, no checkboxes. Then `gh pr ready 840`.

## Steps

1. `git pull` on `feat/relationship-line-colors`; `bun install` if `bun.lock` changed.
2. Follow the Code section; the app's Vitest for the changed files and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the RL-13.3 tests pass, the CHANGELOG line is in, every check on the head commit passes and the pull request is ready.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
