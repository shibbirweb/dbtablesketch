// The laser pointer and the Text tool while presenting on both canvases (CV-20.4, CV-20.5):
// presenting starts with the laser, which shows a dot with a short fading trail in the chosen
// color and leaves nothing behind; the Text tool writes text where the canvas is clicked, Enter
// saves, Shift+Enter adds a line, Escape cancels without stopping presenting, and double-clicking
// a text edits it whatever the tool.
import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  emptyCanvasPoint,
  openSample,
  sides,
  waitUntilStill,
} from "./canvas-behavior-pages";

const presentButton = (page: Page) => page.getByRole("button", { name: "Present", exact: true });
const bar = (page: Page) => page.getByRole("toolbar", { name: "Presentation tools" });
const pickTool = (page: Page, name: string) =>
  bar(page).getByRole("radio", { name, exact: true }).click();
const pickColor = (page: Page, name: string) =>
  bar(page).getByRole("radio", { name, exact: true }).click();
const drawings = (page: Page, kind?: string) =>
  page.locator(
    kind
      ? `[data-presentation-drawings] [data-drawing="${kind}"]`
      : "[data-presentation-drawings] [data-drawing]",
  );
const laserDot = (page: Page) => page.locator("[data-presentation-drawings] [data-laser-dot]");
const laserTrail = (page: Page) => page.locator("[data-presentation-drawings] line");
const textDraft = (page: Page) => page.locator("[data-text-draft]");
const modifier = process.platform === "darwin" ? "Meta" : "Control";

/** Starts presenting and waits until the fit has settled. */
async function present(page: Page) {
  await presentButton(page).click();
  await expect(bar(page)).toBeVisible();
  await waitUntilStill(card(page, "users"));
}

/** The middle of an element's box on screen. */
async function centerOf(locator: Locator) {
  const box = await boxOf(locator);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Clicks with the Text tool, types the lines (Shift+Enter between them) and saves with Enter. */
async function writeText(page: Page, point: { x: number; y: number }, lines: string[]) {
  await page.mouse.click(point.x, point.y);
  await expect(textDraft(page)).toBeFocused();
  for (const [lineIndex, line] of lines.entries()) {
    if (lineIndex > 0) {
      await page.keyboard.press("Shift+Enter");
    }
    await page.keyboard.type(line);
  }
  await page.keyboard.press("Enter");
}

for (const side of sides) {
  test.describe(`presentation laser and text (${side})`, () => {
    test("CV-20.4 presenting starts with the laser pointer", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      await expect(bar(page).getByRole("radio", { name: "Laser pointer" })).toHaveAttribute(
        "aria-checked",
        "true",
      );
    });

    test("CV-20.4 the laser shows a dot and a fading trail and leaves nothing behind", async ({
      page,
    }) => {
      await openSample(page, side);
      await present(page);
      const start = await emptyCanvasPoint(page);
      await page.mouse.move(start.x, start.y);
      await page.mouse.move(start.x + 120, start.y + 40, { steps: 10 });
      // Read both at once, right after the move: the dot and its trail fade within 600 ms.
      const laserNow = await page.evaluate(() => ({
        hasDot: document.querySelector("[data-presentation-drawings] [data-laser-dot]") !== null,
        trailLength: document.querySelectorAll("[data-presentation-drawings] line").length,
      }));
      expect(laserNow.hasDot).toBe(true);
      expect(laserNow.trailLength).toBeGreaterThan(0);
      // The trail and the dot fade on their own once the pointer stops.
      await expect.poll(() => laserTrail(page).count(), { timeout: 3000 }).toBe(0);
      await expect(laserDot(page)).toHaveCount(0);
      await expect(drawings(page)).toHaveCount(0);
    });

    test("CV-20.4 the laser takes the chosen color", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      await pickColor(page, "Blue");
      const start = await emptyCanvasPoint(page);
      await page.mouse.move(start.x, start.y);
      await page.mouse.move(start.x + 60, start.y + 20, { steps: 4 });
      await expect(laserDot(page)).toHaveAttribute("data-laser-color", "blue");
    });

    test("CV-20.5 a click with the Text tool opens a text box; Enter saves the text", async ({
      page,
    }) => {
      await openSample(page, side);
      await present(page);
      await pickTool(page, "Text");
      const start = await emptyCanvasPoint(page);
      await page.mouse.click(start.x, start.y);
      await expect(textDraft(page)).toBeFocused();
      await page.keyboard.type("Hello");
      await page.keyboard.press("Enter");
      await expect(textDraft(page)).toHaveCount(0);
      await expect(drawings(page, "text")).toHaveCount(1);
      await expect(drawings(page, "text")).toHaveText("Hello");
    });

    test("CV-20.5 Shift+Enter adds a line, and Escape cancels without stopping presenting", async ({
      page,
    }) => {
      await openSample(page, side);
      await present(page);
      await pickTool(page, "Text");
      const start = await emptyCanvasPoint(page);
      await writeText(page, start, ["One", "Two"]);
      const writtenText = drawings(page, "text");
      await expect(writtenText).toHaveCount(1);
      // Each line is a tspan of its own.
      await expect(writtenText.locator("tspan")).toHaveText(["One", "Two"]);

      await page.mouse.click(start.x, start.y + 150);
      await expect(textDraft(page)).toBeFocused();
      await page.keyboard.type("Gone");
      await page.keyboard.press("Escape");
      await expect(textDraft(page)).toHaveCount(0);
      await expect(writtenText).toHaveCount(1);
      await expect(bar(page)).toBeVisible();
    });

    test("CV-20.5 double-clicking a text edits it, whatever the tool", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      await pickTool(page, "Text");
      await writeText(page, await emptyCanvasPoint(page), ["Hello"]);
      const writtenText = drawings(page, "text");
      await expect(writtenText).toHaveCount(1);

      await pickTool(page, "Pen");
      const textCenter = await centerOf(writtenText);
      await page.mouse.dblclick(textCenter.x, textCenter.y);
      await expect(textDraft(page)).toBeFocused();
      await expect(textDraft(page)).toHaveValue("Hello");
      await expect(bar(page).getByRole("radio", { name: "Text", exact: true })).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await page.keyboard.press(`${modifier}+a`);
      await page.keyboard.type("Bye");
      await page.keyboard.press("Enter");
      await expect(textDraft(page)).toHaveCount(0);
      await expect(writtenText).toHaveCount(1);
      await expect(writtenText).toHaveText("Bye");
    });
  });
}
