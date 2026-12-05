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

/** Draws one pen stroke on empty canvas and returns where it started. */
async function drawStroke(page: Page) {
  await pickTool(page, "Pen");
  const start = await emptyCanvasPoint(page);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 60, start.y + 30, { steps: 6 });
  await page.mouse.up();
  await expect(drawings(page)).toHaveCount(1);
  return start;
}

/** Draws one pen stroke and writes one text, the two kinds of drawing. */
async function drawStrokeAndText(page: Page) {
  const start = await drawStroke(page);
  await pickTool(page, "Text");
  await page.mouse.click(start.x, start.y + 80);
  await page.keyboard.type("Note");
  await page.keyboard.press("Enter");
  await expect(drawings(page)).toHaveCount(2);
}

function control(page: Page, barControl: { role: "radio" | "button"; name: string }): Locator {
  return bar(page).getByRole(barControl.role, { name: barControl.name, exact: true });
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
      // The real editor does not keep the opened file across a reload, so open it again.
      await openSample(page, side);
      await present(page);
      await expect(drawings(page)).toHaveCount(0);
    });

    test("CV-20.8 every bar button names itself in a tooltip on hover", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      // Undo and Clear all are disabled (no tooltip) until something is drawn.
      await drawStroke(page);
      for (const barControl of barControls) {
        await control(page, barControl).hover();
        await expect(tooltip(page).last()).toContainText(barControl.name);
      }
    });

    test("CV-20.8 every bar button names itself in a tooltip on keyboard focus", async ({
      page,
    }) => {
      await openSample(page, side);
      await present(page);
      await drawStroke(page);
      await page.mouse.move(0, 0);
      for (const barControl of barControls) {
        await control(page, barControl).focus();
        await expect(tooltip(page).last()).toContainText(barControl.name);
      }
    });
  });
}
