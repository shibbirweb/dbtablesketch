// PF-01.6: zoomed out below 15% with 500 or more tables in view, the canvas draws the tables as
// rectangles on one canvas (no table nodes); zooming in brings the nodes back; a click on a
// rectangle selects its table and a double-click zooms to it (D3); the design preview's samples
// never switch.
import { expect, test, type Page } from "@playwright/test";

import { saveViewAt } from "../performance/canvas-speed-pages";
import { openSample, sides } from "./canvas-behavior-pages";
import { canvasViewport, generateDiagram, openDiagramFile, tableNode } from "./canvas-diagrams";

const sampleIds = ["online-shop", "blog"] as const;
const rectangles = (page: Page) => page.getByTestId("table-rectangles");
const tableNames = (page: Page) => page.getByTestId("table-name");

test("PF-01.6 below 15% with many tables in view the tables are rectangles and no table nodes", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const diagram = generateDiagram(2000);
  await saveViewAt(page, diagram.id, 2000, 0.1);
  await openDiagramFile(page, diagram);

  await expect(rectangles(page)).toBeVisible();
  expect(Number(await rectangles(page).getAttribute("data-drawn-tables"))).toBeGreaterThanOrEqual(
    500,
  );
  await expect(tableNames(page)).toHaveCount(0);
});

test("PF-01.6 zooming in past 15% brings the table nodes back", async ({ page }) => {
  test.setTimeout(120_000);
  const diagram = generateDiagram(2000);
  await saveViewAt(page, diagram.id, 2000, 0.1);
  await openDiagramFile(page, diagram);
  await expect(rectangles(page)).toBeVisible();

  await page.keyboard.press("=");

  await expect(rectangles(page)).toHaveCount(0);
  await expect(tableNames(page).first()).toBeVisible();
});

test("PF-01.6 a small diagram at 10% keeps its table nodes", async ({ page }) => {
  const diagram = generateDiagram(100);
  await saveViewAt(page, diagram.id, 100, 0.1);
  await openDiagramFile(page, diagram);

  await expect(rectangles(page)).toHaveCount(0);
  await expect(tableNames(page).first()).toBeVisible();
});

test("PF-01.6 a click on a rectangle selects its table and a double-click zooms to it", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const diagram = generateDiagram(2000);
  // The view puts the first table 100 px from the canvas's top left.
  const view = { x: 100, y: 100, zoom: 0.1 };
  await page.addInitScript(
    ({ key, savedView }) => localStorage.setItem(key, JSON.stringify(savedView)),
    {
      key: `dbtablesketch.viewport.${diagram.id}`,
      savedView: view,
    },
  );
  await openDiagramFile(page, diagram);
  await expect(rectangles(page)).toBeVisible();

  // table_0001 sits at 0, 0 and is 240 wide: its middle is 12 px right of the view's origin.
  const box = await rectangles(page).boundingBox();
  const point = { x: (box?.x ?? 0) + view.x + 12, y: (box?.y ?? 0) + view.y + 4 };
  await page.mouse.click(point.x, point.y);
  await expect(page.getByRole("region", { name: "Selected tables" })).toContainText("table_0001");

  await page.mouse.dblclick(point.x, point.y);
  await expect.poll(async () => (await canvasViewport(page)).zoom).toBeGreaterThanOrEqual(0.45);
  await expect(tableNode(page, "table_0001")).toBeVisible();
});

for (const side of sides) {
  for (const sampleId of sampleIds) {
    test(`PF-01.6 the design preview's samples never switch (${side}, ${sampleId})`, async ({
      page,
    }) => {
      await openSample(page, side, sampleId);
      for (let press = 0; press < 12 && (await canvasViewport(page)).zoom > 0.1001; press++) {
        await page.keyboard.press("-");
        await page.waitForTimeout(100);
      }
      expect((await canvasViewport(page)).zoom).toBeLessThanOrEqual(0.1001);
      await expect(rectangles(page)).toHaveCount(0);
    });
  }
}
