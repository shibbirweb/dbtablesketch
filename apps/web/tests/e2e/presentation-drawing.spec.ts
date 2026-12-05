// Drawing while presenting on both canvases (CV-20.3, CV-20.6): pen, highlighter, arrow and box
// draw in the chosen color and size, the drawings move and zoom with the diagram, the eraser
// removes a whole stroke, Clear all removes every drawing, Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo
// and redo drawing steps only, and a press with another button than the main one pans.
import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  emptyCanvasPoint,
  openSample,
  sides,
  tableCount,
  waitUntilStill,
} from "./canvas-behavior-pages";
import { readFixture } from "./design-parity-pages";

const presentButton = (page: Page) => page.getByRole("button", { name: "Present", exact: true });
const bar = (page: Page) => page.getByRole("toolbar", { name: "Presentation tools" });
const pickTool = (page: Page, name: string) =>
  bar(page).getByRole("radio", { name, exact: true }).click();
const pickColor = (page: Page, name: string) =>
  bar(page).getByRole("radio", { name, exact: true }).click();
const pickSize = (page: Page, name: string) =>
  bar(page).getByRole("radio", { name, exact: true }).click();
const drawings = (page: Page, kind?: string) =>
  page.locator(
    kind
      ? `[data-presentation-drawings] [data-drawing="${kind}"]`
      : "[data-presentation-drawings] [data-drawing]",
  );
const modifier = process.platform === "darwin" ? "Meta" : "Control";
const tableTotal = readFixture("online-shop").diagram.schema.tables.length;

/** Starts presenting and waits until the fit has settled. */
async function present(page: Page) {
  await presentButton(page).click();
  await expect(bar(page)).toBeVisible();
  await waitUntilStill(card(page, "users"));
}

/** Drags from a point on empty canvas by (dx, dy) in small steps. */
async function dragFrom(page: Page, start: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + dx / 2, start.y + dy / 2, { steps: 6 });
  await page.mouse.move(start.x + dx, start.y + dy, { steps: 6 });
  await page.mouse.up();
}

/** The stroke and stroke-width of a drawing (the arrow keeps them on its group). */
async function strokeOf(locator: Locator) {
  return locator.evaluate((element) => ({
    color: element.getAttribute("stroke"),
    width: Number(element.getAttribute("stroke-width")),
  }));
}

/** The middle of an element's box on screen. */
async function centerOf(locator: Locator) {
  const box = await boxOf(locator);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Waits until an element's box moved by about (dx, dy) from where it was. */
async function expectMovedBy(
  locator: Locator,
  before: { x: number; y: number },
  dx: number,
  dy: number,
) {
  await expect
    .poll(async () => {
      const box = await boxOf(locator);
      return Math.abs(box.x - before.x - dx) <= 2 && Math.abs(box.y - before.y - dy) <= 2;
    })
    .toBe(true);
}

for (const side of sides) {
  test.describe(`presentation drawing (${side})`, () => {
    test("CV-20.3 pen, highlighter, arrow and box each draw on the canvas", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      const start = await emptyCanvasPoint(page);
      const tools: [toolName: string, kind: string][] = [
        ["Pen", "pen"],
        ["Highlighter", "highlighter"],
        ["Arrow", "arrow"],
        ["Box", "box"],
      ];
      for (const [index, [toolName, kind]] of tools.entries()) {
        await pickTool(page, toolName);
        await dragFrom(page, { x: start.x, y: start.y + index * 30 }, 80, 40);
        await expect(drawings(page, kind)).toHaveCount(1);
      }
      await expect(drawings(page)).toHaveCount(4);
    });

    test("CV-20.3 the chosen color and size change the stroke", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      await pickTool(page, "Pen");
      const start = await emptyCanvasPoint(page);
      await dragFrom(page, start, 80, 40);
      await expect(drawings(page, "pen")).toHaveCount(1);
      const first = await strokeOf(drawings(page, "pen").first());

      await pickColor(page, "Blue");
      await pickSize(page, "Thick");
      await dragFrom(page, { x: start.x, y: start.y + 60 }, 80, 40);
      await expect(drawings(page, "pen")).toHaveCount(2);
      const second = await strokeOf(drawings(page, "pen").nth(1));

      expect(second.color).not.toBe(first.color);
      expect(second.width).toBeGreaterThan(first.width);
    });

    test("CV-20.3 drawings move and zoom with the diagram", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      await pickTool(page, "Pen");
      const start = await emptyCanvasPoint(page);
      await dragFrom(page, start, 80, 40);
      const stroke = drawings(page, "pen").first();
      await expect(stroke).toHaveCount(1);
      const usersCard = card(page, "users");
      const strokeBefore = await boxOf(stroke);
      const cardBefore = await boxOf(usersCard);

      await pickTool(page, "Pan");
      await dragFrom(page, await emptyCanvasPoint(page), 100, 60);
      await expectMovedBy(stroke, strokeBefore, 100, 60);
      await expectMovedBy(usersCard, cardBefore, 100, 60);

      // Zooming scales the distance between the stroke and the table with the diagram.
      const strokeCenter = await centerOf(stroke);
      const cardCenter = await centerOf(usersCard);
      const distanceBefore = Math.hypot(
        strokeCenter.x - cardCenter.x,
        strokeCenter.y - cardCenter.y,
      );
      await page.keyboard.press("=");
      await waitUntilStill(usersCard);
      await expect
        .poll(async () => {
          const strokeNow = await centerOf(stroke);
          const cardNow = await centerOf(usersCard);
          return Math.hypot(strokeNow.x - cardNow.x, strokeNow.y - cardNow.y);
        })
        .toBeGreaterThan(distanceBefore + 2);
    });

    test("CV-20.6 the eraser removes a whole stroke, and Clear all removes every drawing", async ({
      page,
    }) => {
      await openSample(page, side);
      await present(page);
      await pickTool(page, "Pen");
      const start = await emptyCanvasPoint(page);
      await dragFrom(page, start, 80, 40);
      await dragFrom(page, { x: start.x, y: start.y + 120 }, 80, 40);
      await expect(drawings(page)).toHaveCount(2);

      // The eraser goes straight down through the middle of the first stroke as drawn, from
      // above it to below it, so it crosses the stroke even if the view moved while drawing.
      const firstStrokeBox = await boxOf(drawings(page).first());
      await pickTool(page, "Eraser");
      await dragFrom(
        page,
        { x: firstStrokeBox.x + firstStrokeBox.width / 2, y: firstStrokeBox.y - 10 },
        0,
        firstStrokeBox.height + 20,
      );
      await expect(drawings(page)).toHaveCount(1);

      await bar(page).getByRole("button", { name: "Clear all drawings" }).click();
      await expect(drawings(page)).toHaveCount(0);
    });

    test("CV-20.6 Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo drawing steps only", async ({
      page,
    }) => {
      await openSample(page, side);
      const countBefore = new RegExp(`(^|\\D)${tableTotal} tables`);
      await expect(tableCount(page)).toContainText(countBefore);
      await present(page);
      await pickTool(page, "Pen");
      await dragFrom(page, await emptyCanvasPoint(page), 80, 40);
      await expect(drawings(page)).toHaveCount(1);

      await page.keyboard.press(`${modifier}+z`);
      await expect(drawings(page)).toHaveCount(0);
      await page.keyboard.press(`${modifier}+Shift+z`);
      await expect(drawings(page)).toHaveCount(1);

      await bar(page).getByRole("button", { name: "Clear all drawings" }).click();
      await expect(drawings(page)).toHaveCount(0);
      await page.keyboard.press(`${modifier}+z`);
      await expect(drawings(page)).toHaveCount(1);

      await page.keyboard.press("Escape");
      await expect(bar(page)).toHaveCount(0);
      await expect(tableCount(page)).toContainText(countBefore);
    });

    test("CV-20.3 a right-button drag pans with a drawing tool", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      await pickTool(page, "Pen");
      const usersCard = card(page, "users");
      const cardBefore = await boxOf(usersCard);

      const start = await emptyCanvasPoint(page);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down({ button: "right" });
      await page.mouse.move(start.x + 40, start.y + 20, { steps: 6 });
      await page.mouse.move(start.x + 80, start.y + 40, { steps: 6 });
      await page.mouse.up({ button: "right" });

      await expectMovedBy(usersCard, cardBefore, 80, 40);
      await expect(drawings(page)).toHaveCount(0);
      await expect(page.getByRole("menu")).toHaveCount(0);
    });
  });
}
