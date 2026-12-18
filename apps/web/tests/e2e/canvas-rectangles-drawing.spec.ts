// PF-01.6: zoomed out below 15% with 500 or more tables in view, the canvas draws the tables as
// rectangles on one canvas (no table nodes); zooming in brings the nodes back; a click on a
// rectangle selects its table and a double-click zooms to it (D3); the design preview's samples
// never switch. Only Optimized view draws rectangles (CV-25.3), so every test here switches it on.
import { expect, test, type Page } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import {
  canvasViewport,
  generateDiagram,
  openDiagramFile,
  tableNode,
  withOptimizedView,
} from "./canvas-diagrams";

const sampleIds = ["online-shop", "blog"] as const;
const rectangles = (page: Page) => page.getByTestId("table-rectangles");
// Table names are hidden this far out, so the nodes are found by their table attribute.
const tableNodes = (page: Page) => page.locator("[data-table-node]");

// A large view, so that 500 or more tables meet it at 10% (about 36 by 22 px for each table).
test.use({ viewport: { width: 1600, height: 1000 } });

test.beforeEach(async ({ page }) => {
  await withOptimizedView(page);
});

/** Saves the view the diagram opens at. */
async function saveView(
  page: Page,
  diagramId: string,
  view: { x: number; y: number; zoom: number },
) {
  await page.addInitScript(
    ({ key, savedView }) => localStorage.setItem(key, JSON.stringify(savedView)),
    { key: `dbtablesketch.viewport.${diagramId}`, savedView: view },
  );
}

test("PF-01.6 below 15% with many tables in view the tables are rectangles and no table nodes", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const diagram = generateDiagram(2000);
  await saveView(page, diagram.id, { x: 20, y: 20, zoom: 0.1 });
  await openDiagramFile(page, diagram);

  await expect(rectangles(page)).toBeVisible();
  expect(Number(await rectangles(page).getAttribute("data-drawn-tables"))).toBeGreaterThanOrEqual(
    500,
  );
  await expect(tableNodes(page)).toHaveCount(0);
});

test("PF-01.6 zooming in past 15% brings the table nodes back", async ({ page }) => {
  test.setTimeout(120_000);
  const diagram = generateDiagram(2000);
  await saveView(page, diagram.id, { x: 20, y: 20, zoom: 0.1 });
  await openDiagramFile(page, diagram);
  await expect(rectangles(page)).toBeVisible();

  await page.keyboard.press("=");

  await expect(rectangles(page)).toHaveCount(0);
  await expect(tableNodes(page).first()).toBeVisible();
});

test("PF-01.6 a small diagram at 10% keeps its table nodes", async ({ page }) => {
  const diagram = generateDiagram(100);
  await saveView(page, diagram.id, { x: 20, y: 20, zoom: 0.1 });
  await openDiagramFile(page, diagram);

  await expect(rectangles(page)).toHaveCount(0);
  await expect(tableNodes(page).first()).toBeVisible();
});

test("PF-01.6 a click on a rectangle selects its table and a double-click zooms to it", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const diagram = generateDiagram(2000);
  // The view puts the first table well clear of the toolbars in the canvas's corners.
  const view = { x: 300, y: 200, zoom: 0.1 };
  await saveView(page, diagram.id, view);
  await openDiagramFile(page, diagram);
  await expect(rectangles(page)).toBeVisible();

  // table_0001 sits at 0, 0 and is 240 wide: 24 px on screen, so 12 px in is on it. Below 15%
  // each rectangle is the table's 34 px header (D6), 3.4 px high, so 2 px down is on it.
  const box = await rectangles(page).boundingBox();
  const point = { x: (box?.x ?? 0) + view.x + 12, y: (box?.y ?? 0) + view.y + 2 };
  await page.mouse.click(point.x, point.y);
  await page.getByRole("tab", { name: "Inspector" }).click();
  await expect(page.getByRole("tabpanel", { name: "Inspector" })).toContainText("table_0001");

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
      // Down to the lowest zoom (10%): the key stops there.
      for (let press = 0; press < 12; press++) {
        await page.keyboard.press("-");
      }
      await page.waitForTimeout(500);
      await expect(rectangles(page)).toHaveCount(0);
    });
  }
}
