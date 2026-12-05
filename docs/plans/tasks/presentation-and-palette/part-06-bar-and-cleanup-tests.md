# Part 6: Bar and cleanup tests

## Goal

One new spec, `apps/web/tests/e2e/presentation-bar.spec.ts`, covering on both pages: drawings are never saved and are gone when presenting stops (CV-20.7), and every presentation bar button shows its name in a tooltip on hover and on keyboard focus (CV-20.8). CV-20.9 is already covered by `presentation-start-stop.spec.ts:108`, so this part adds nothing for it. This part writes tests only; app code changes only if a test fails on the real side alone, and then only to match the preview.

## Read first

- `README.md`, and Handoff from part 5.
- `apps/web/tests/e2e/presentation-laser-text.spec.ts` lines 1 to 45 (the helpers this spec copies).
- Nothing else unless a test fails.

## Known facts

- Checked 2026-12-05 at `fdf287d`.
- `canvas-behavior-pages.ts` exports `card`, `emptyCanvasPoint`, `openSample`, `sides`, `waitUntilStill` (used by `presentation-laser-text.spec.ts:8` to `:15`).
- The bar is `getByRole("toolbar", { name: "Presentation tools" })`. Its controls (all with `aria-label`): tool radios Pan, Pen, Highlighter, Laser pointer, Arrow, Box, Text, Eraser; color radios Red, Blue, Green, Amber, Ink; size radios Thin, Medium, Thick; buttons "Undo drawing", "Clear all drawings", "Full screen", "Stop presenting".
- Each control's tooltip is `[data-slot=tooltip-content]`, rendered inside the bar (`canvas-ui/presentation/bar-tooltip.svelte`), opening after 300 ms (`presentation-bar.svelte:73`) on hover and on keyboard focus. The tooltip text contains the control's name ("Stop presenting (Escape)" for Stop presenting).
- Drawings live only in memory (`PresentationDrawing` on `LayoutState`); `stopPresenting()` resets them (`state/layout-state.svelte.ts:238`).

## Code

Write this file as it stands (it follows the project's spec style); fix only what fails.

```ts
// The presentation bar and what presenting leaves behind on both canvases (CV-20.7, CV-20.8):
// drawings are never saved and are gone when presenting stops, also after a reload; every bar
// button shows its name in a tooltip on hover and on keyboard focus. Full screen (CV-20.9) is in
// presentation-start-stop.spec.ts.
import { expect, test, type Locator, type Page } from "@playwright/test";

import { card, emptyCanvasPoint, openSample, sides, waitUntilStill } from "./canvas-behavior-pages";

const presentButton = (page: Page) => page.getByRole("button", { name: "Present", exact: true });
const bar = (page: Page) => page.getByRole("toolbar", { name: "Presentation tools" });
const pickTool = (page: Page, name: string) =>
  bar(page).getByRole("radio", { name, exact: true }).click();
const drawings = (page: Page) => page.locator("[data-presentation-drawings] [data-drawing]");
const tooltip = (page: Page) => bar(page).locator("[data-slot=tooltip-content]");

/** Every control of the bar, by its accessible name, in the bar's order. */
const barControls: { role: "radio" | "button"; name: string }[] = [
  ...["Pan", "Pen", "Highlighter", "Laser pointer", "Arrow", "Box", "Text", "Eraser"].map(
    (name) => ({ role: "radio" as const, name }),
  ),
  ...["Red", "Blue", "Green", "Amber", "Ink"].map((name) => ({ role: "radio" as const, name })),
  ...["Thin", "Medium", "Thick"].map((name) => ({ role: "radio" as const, name })),
  ...["Undo drawing", "Clear all drawings", "Full screen", "Stop presenting"].map((name) => ({
    role: "button" as const,
    name,
  })),
];

/** Starts presenting and waits until the fit has settled. */
async function present(page: Page) {
  await presentButton(page).click();
  await expect(bar(page)).toBeVisible();
  await waitUntilStill(card(page, "users"));
}

/** Draws one pen stroke on empty canvas and writes one text, the two kinds of drawing. */
async function drawStrokeAndText(page: Page) {
  await pickTool(page, "Pen");
  const start = await emptyCanvasPoint(page);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 60, start.y + 30, { steps: 6 });
  await page.mouse.up();
  await pickTool(page, "Text");
  await page.mouse.click(start.x, start.y + 80);
  await page.keyboard.type("Note");
  await page.keyboard.press("Enter");
  await expect(drawings(page)).toHaveCount(2);
}

function control(page: Page, entry: { role: "radio" | "button"; name: string }): Locator {
  return bar(page).getByRole(entry.role, { name: entry.name, exact: true });
}

for (const side of sides) {
  test.describe(`presentation bar and cleanup (${side})`, () => {
    test("CV-20.7 drawings are gone when presenting stops and starts again", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      await drawStrokeAndText(page);
      await page.keyboard.press("Escape");
      await expect(bar(page)).toHaveCount(0);
      await present(page);
      await expect(drawings(page)).toHaveCount(0);
    });

    test("CV-20.7 drawings are never saved: none after a reload", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      await drawStrokeAndText(page);
      await bar(page).getByRole("button", { name: "Stop presenting", exact: true }).click();
      await page.reload();
      await waitUntilStill(card(page, "users"));
      await present(page);
      await expect(drawings(page)).toHaveCount(0);
    });

    test("CV-20.8 every bar button names itself in a tooltip on hover", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      for (const entry of barControls) {
        await control(page, entry).hover();
        await expect(tooltip(page)).toContainText(entry.name);
      }
    });

    test("CV-20.8 every bar button names itself in a tooltip on keyboard focus", async ({
      page,
    }) => {
      await openSample(page, side);
      await present(page);
      await page.mouse.move(0, 0);
      for (const entry of barControls) {
        await control(page, entry).focus();
        await expect(tooltip(page)).toContainText(entry.name);
      }
    });
  });
}
```

Notes for fixing failures, in this order:

- If `waitUntilStill` after `page.reload()` times out on the real side because the page needs the diagram to load first, wait for `card(page, "users")` to be visible before `waitUntilStill`.
- If more than one tooltip is in the DOM at once (the previous one still closing), assert with `tooltip(page).last()` or wait for `tooltip(page)` to have count 1 before reading it.
- If the size radios are named differently while the Text tool is picked, keep the test as written (Laser pointer is the tool after `present`, so the names are Thin, Medium, Thick).
- If `focus()` on a radio inside a radiogroup does not open the tooltip on one side only, compare with the other side: the preview is the reference; fix the real side only if the preview passes.

## Steps

1. `git pull`.
2. Create `apps/web/tests/e2e/presentation-bar.spec.ts` with the Code above.
3. `bun run check` (prettier may reformat; run `bunx --bun prettier --write apps/web/tests/e2e/presentation-bar.spec.ts` if the check names this file).
4. Commit `test:[#388] presentation bar tooltips and drawings never saved, on both canvases`, push, wait for CI (`gh pr checks 445 --watch`). If this spec fails, read the failing job's log (`gh run view --job <id> --log-failed`), apply the notes above, push again.

## Done when

- `presentation-bar.spec.ts` has the four tests above and they pass on both sides in CI, with the other shards green.

## Review before ending

- Every test title names its criterion; no test depends on another.
- Tick this part in README Status (with the date) and rewrite README Handoff: the full CV-20 coverage (criterion to spec file) for part 8's pull request description.
