// Presenting keeps the diagram read-only on both canvases (CV-20.2): a press on a table never
// selects or moves it (with the laser pointer it pans the view, with a drawing tool it goes to
// the tool), double-click and right-click do nothing, editor shortcuts do nothing while the zoom
// and fit keys still work, and editing works again once presenting stops.
import { expect, test, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  emptyCanvasPoint,
  header,
  openSample,
  selectedTables,
  sides,
  tableCount,
  waitUntilStill,
} from "./canvas-behavior-pages";
import { readFixture } from "./design-parity-pages";

const presentButton = (page: Page) => page.getByRole("button", { name: "Present", exact: true });
const tool = (page: Page, name: string) =>
  page.getByRole("toolbar", { name: "Presentation tools" }).getByRole("radio", { name });
const modifier = process.platform === "darwin" ? "Meta" : "Control";
const tableTotal = readFixture("online-shop").diagram.schema.tables.length;

/** Starts presenting and waits until the fit has settled. */
async function present(page: Page) {
  await presentButton(page).click();
  await expect(page.getByRole("toolbar", { name: "Presentation tools" })).toBeVisible();
  await waitUntilStill(card(page, "users"));
}

/** Fits the diagram with Shift+1 and returns where the users table is once the view settles. */
async function fittedUsersBox(page: Page) {
  await page.keyboard.press("Shift+1");
  await waitUntilStill(card(page, "users"));
  return boxOf(card(page, "users"));
}

/** The middle of the users table's header, on screen. */
async function usersHeaderCenter(page: Page) {
  const box = await boxOf(header(page, "users"));
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Clicks the middle of the users table's header: at a fitted zoom the real card's header can be
 * shorter than the fixed offset `clickHeader` uses.
 */
async function clickUsersHeader(page: Page) {
  await header(page, "users").click();
}

/** Presses at a point and drags by an offset in small steps. */
async function dragBy(page: Page, from: { x: number; y: number }, by: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 8 });
  await page.mouse.up();
}

/** No table is selected: no several-tables panel and no selection ring on the users table. */
async function expectNothingSelected(page: Page) {
  await expect(selectedTables(page)).toHaveCount(0);
  await expect(card(page, "users")).not.toHaveClass(/ring-2/);
}

/** After stopping, the users table is where it was before presenting, under the same fit. */
async function expectUsersUnmoved(page: Page, boxBefore: { x: number; y: number }) {
  const boxAfter = await fittedUsersBox(page);
  expect(Math.abs(boxAfter.x - boxBefore.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(boxAfter.y - boxBefore.y)).toBeLessThanOrEqual(1);
}

for (const side of sides) {
  test.describe(`presentation read-only (${side})`, () => {
    test("CV-20.2 a press on a table never selects it, and a drag on a table pans the view", async ({
      page,
    }) => {
      await openSample(page, side);
      const boxBefore = await fittedUsersBox(page);
      await present(page);

      const center = await usersHeaderCenter(page);
      await page.mouse.click(center.x, center.y);
      await expectNothingSelected(page);

      const cardBefore = await boxOf(card(page, "users"));
      await dragBy(page, center, { x: 120, y: 80 });
      await expect
        .poll(async () => {
          const box = await boxOf(card(page, "users"));
          return (
            Math.abs(box.x - cardBefore.x - 120) <= 2 && Math.abs(box.y - cardBefore.y - 80) <= 2
          );
        })
        .toBe(true);

      await page.keyboard.press("Escape");
      await expectNothingSelected(page);
      await expectUsersUnmoved(page, boxBefore);
      await clickUsersHeader(page);
      await expect(card(page, "users")).toHaveClass(/ring-2/);
    });

    test("CV-20.2 with the Pen tool a press on a table does not select or move it", async ({
      page,
    }) => {
      await openSample(page, side);
      const boxBefore = await fittedUsersBox(page);
      await present(page);
      await tool(page, "Pen").click();
      await expect(tool(page, "Pen")).toBeChecked();

      const cardBefore = await boxOf(card(page, "users"));
      await dragBy(page, await usersHeaderCenter(page), { x: 120, y: 80 });
      const cardAfter = await boxOf(card(page, "users"));
      expect(Math.abs(cardAfter.x - cardBefore.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(cardAfter.y - cardBefore.y)).toBeLessThanOrEqual(1);

      await page.keyboard.press("Escape");
      await expectNothingSelected(page);
      await expectUsersUnmoved(page, boxBefore);
    });

    test("CV-20.2 double-click and right-click do nothing while presenting", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      const tables = page.locator("[data-table-node]");
      const countBefore = await tables.count();

      const point = await emptyCanvasPoint(page);
      await page.mouse.dblclick(point.x, point.y);
      await expect(tables).toHaveCount(countBefore);

      const center = await usersHeaderCenter(page);
      await page.mouse.click(center.x, center.y, { button: "right" });
      await expect(page.getByRole("menu")).toHaveCount(0);

      await page.keyboard.press("Escape");
      await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal} tables`));
      await expectNothingSelected(page);
    });

    test("CV-20.2 editor shortcuts do nothing while presenting, and the zoom keys still zoom", async ({
      page,
    }) => {
      await openSample(page, side);
      await present(page);
      const tables = page.locator("[data-table-node]");
      const countBefore = await tables.count();

      await page.keyboard.press(`${modifier}+a`);
      await page.keyboard.press("Delete");
      await page.keyboard.press(`${modifier}+d`);
      await expect(tables).toHaveCount(countBefore);

      const widthBefore = (await boxOf(card(page, "users"))).width;
      await page.keyboard.press("=");
      await expect
        .poll(async () => (await boxOf(card(page, "users"))).width)
        .toBeGreaterThan(widthBefore + 1);
      await waitUntilStill(card(page, "users"));
      const widthZoomedIn = (await boxOf(card(page, "users"))).width;
      // Zoom steps are not symmetric around a fitted zoom, so zooming out only has to shrink it.
      await page.keyboard.press("-");
      await expect
        .poll(async () => (await boxOf(card(page, "users"))).width)
        .toBeLessThan(widthZoomedIn - 1);

      await page.keyboard.press("Escape");
      await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal} tables`));
      await expectNothingSelected(page);
    });

    test("CV-20.2 Ctrl/Cmd+Z while presenting does not undo the diagram, and editing works after stopping", async ({
      page,
    }) => {
      await openSample(page, side);
      await page
        .getByRole("toolbar", { name: "Canvas tools" })
        .getByRole("button", { name: "Table", exact: true })
        .click();
      const countAfterAdding = new RegExp(`(^|\\D)${tableTotal + 1} tables`);
      await expect(tableCount(page)).toContainText(countAfterAdding);

      await present(page);
      await page.keyboard.press(`${modifier}+z`);
      await page.keyboard.press("Escape");
      await expect(tableCount(page)).toContainText(countAfterAdding);

      await clickUsersHeader(page);
      await expect(card(page, "users")).toHaveClass(/ring-2/);
    });
  });
}
