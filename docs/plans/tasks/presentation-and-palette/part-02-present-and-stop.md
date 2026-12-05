# Part 2: Present and stop

## Goal

On the real editor, Present (beside Canvas, Code and Split) shows the canvas alone with the presentation bar, the selection cleared and the diagram fitted; Escape or Stop presenting returns to the editor as it was; the bar's full screen toggle works and stopping leaves full screen (CV-20.1, CV-20.9). Drawing on the real canvas comes in parts 3 to 5.

## Read first

- `README.md`, and Handoff for the bar's props from part 1.
- `docs/plans/acceptance/01-canvas-editor.md` lines 150 to 162 (CV-20).
- Preview: `design-preview/preview-editor.svelte` lines 325 to 370 (presentation shortcuts) and 555 to 605 (Present button, hidden panels and status bar); `editor-preview-state.svelte.ts` lines 45 to 55 and 150 to 170.
- Real: `features/shell/diagram-editor.svelte` lines 480 to 664; `features/shell/editor-top-bar.svelte` (the `afterViewSwitch` slot, line 93); `features/canvas/diagram-canvas.svelte` lines 195 to 234 (tips, minimap, controls).
- The preview's presentation e2e tests: `apps/web/tests/e2e/editor-design-preview.spec.ts` lines 1100 to 1240 (steps to reuse).

## Known facts

- The real editor renders `EditorTopBar` at `diagram-editor.svelte:564`, the left panel at `:594`, the right panel at `:609` and the status bar at `:619`; shortcuts go through `handleShortcut` (`:491`) to `commands.runShortcut` (checked 2026-12-05).
- The preview's `startPresenting` clears the selection, sets `isPresenting` and fits to view after `tick()`; `stopPresenting` resets the drawing and leaves full screen (`editor-preview-state.svelte.ts:153` to `:167`).

## Steps

1. Add the presenting state to the real editor where its layout state lives (`isPresenting` plus one `PresentationDrawing`), with start and stop that do what the preview's do (clear the selection, fit after the layout updates, reset drawings and leave full screen on stop).
2. Render the Present button in `EditorTopBar`'s `afterViewSwitch` slot exactly like the preview's (icon, label, title, classes).
3. While presenting, hide what the preview hides: the top bar, both panels, the status bar and the canvas toolbars (controls, minimap, tips; check the preview for each), and render the presentation bar on the real canvas with the props from part 1.
4. Escape stops presenting (unless typing in a presentation text, which parts 5 handles) and so does the bar's Stop presenting button; the editor returns as it was (panels open or closed as before, the same view switch).
5. Write `apps/web/tests/e2e/presentation-start-stop.spec.ts`: for both sides, CV-20.1 (Present hides the top bar, panels, status bar and toolbars, clears the selection, fits the diagram; Escape and Stop presenting each return to the editor as it was) and CV-20.9 (the full screen toggle enters and leaves full screen; stopping leaves it). Reuse the preview test's steps and locators.
6. Run `bun run check` and the unit tests you touched; push and wait for CI.

## Done when

- Present, Stop presenting, Escape and full screen work on the real editor as on the preview.
- `presentation-start-stop.spec.ts` passes on both sides in CI, with every other check this part could affect.

## Review before ending

- Open `/d/online-shop` and a real diagram side by side in the test steps: the same elements are hidden on both.
- Add a CHANGELOG.md line under Unreleased for presentation mode.
- Tick this part in README Status and rewrite README Handoff (where the presenting state lives, how the canvas reads it).
