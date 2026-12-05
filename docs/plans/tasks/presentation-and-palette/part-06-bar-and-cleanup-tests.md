# Part 6: Bar and cleanup tests

## Goal

Tests on both pages for: drawings are never saved and are gone when presenting stops (CV-20.7); every presentation bar button shows its name in a tooltip on hover and on keyboard focus (CV-20.8); the full screen toggle, if part 2 did not already cover it fully (CV-20.9). This part writes tests only; it changes app code only if a test shows the real editor differs from the preview, and then only to match the preview.

## Read first

- `README.md`, and Handoff from part 5.
- `apps/web/tests/e2e/presentation-start-stop.spec.ts` (part 2's file, for the steps and locators to reuse).
- The preview's test steps: `apps/web/tests/e2e/editor-design-preview.spec.ts` lines 1106 to 1200.
- `features/canvas-ui/presentation/presentation-bar.svelte` (button names and tooltips).

## Known facts

- The bar is `page.getByRole("toolbar", { name: "Presentation tools" })` and the start button `page.getByRole("button", { name: "Present" })` (`editor-design-preview.spec.ts:1110` to `:1111`, checked 2026-12-05).
- Drawings live only in memory (`PresentationDrawing`); the diagram file and browser storage never hold them.

## Steps

1. Create `apps/web/tests/e2e/presentation-bar.spec.ts`, looping over `sides`.
2. CV-20.7: present, draw a pen stroke and write a text, stop presenting, present again: no drawings. Also on the real side, reload the page after stopping and present again: no drawings (the diagram's saved content has none).
3. CV-20.8: for every button in the bar, hover it and check a tooltip with its name; then focus it with Tab and check the same tooltip.
4. CV-20.9: only if `presentation-start-stop.spec.ts` lacks it, toggle full screen on and off from the bar and check `document.fullscreenElement`; stop presenting while in full screen and check it is left.
5. Run `bun run check`; push and wait for CI. If a test fails on the real side only, compare with the preview and fix the real side to match; if both sides fail, the test is wrong.

## Done when

- `presentation-bar.spec.ts` covers CV-20.7, CV-20.8 (and CV-20.9 if added) on both sides and passes in CI.

## Review before ending

- Every test title names its criterion; no test depends on another test.
- Tick this part in README Status and rewrite README Handoff, listing which spec file covers each CV-20 criterion.
