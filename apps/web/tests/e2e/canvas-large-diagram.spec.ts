// Large diagrams on the real canvas (PF-01.1 to PF-01.3): only the tables meeting the view and
// its margin are in the page, before and after a pan, while the light index puts every table on
// the minimap; with Optimized view on (CV-25.3) the three levels of detail switch at 50% and 25%
// with the preview's card forms (full card, Keys only, Table names only); the command palette
// keeps at most 30 results with 5,000 tables.
import { expect, test, type Page } from "@playwright/test";

import {
  canvasViewport,
  generateDiagram,
  openDiagramFile,
  waitForCanvas,
  withOptimizedView,
} from "./canvas-diagrams";

test.use({ viewport: { width: 1600, height: 1000 } });

const modifier = process.platform === "darwin" ? "Meta" : "Control";

/** The level-of-detail node types (`flow-elements.ts`); stubs (`table-compact`) are not a level. */
const levelNodeTypes = ["table", "table-keys", "table-collapsed"] as const;

const levelNodes = (page: Page, nodeType: (typeof levelNodeTypes)[number]) =>
  page.locator(`.svelte-flow__node-${nodeType}`);

/** Saves the view the diagram opens at, so it does not fit (fit stops at 45%, CV-17.1). */
async function startAtView(
  page: Page,
  diagramId: string,
  view: { x: number; y: number; zoom: number },
) {
  await page.addInitScript(
    ({ key, savedView }) => localStorage.setItem(key, JSON.stringify(savedView)),
    { key: `dbtablesketch.viewport.${diagramId}`, savedView: view },
  );
}

/** Every table node lies in the view plus half a screen of margin on each side. */
async function expectNodesNearTheView(page: Page) {
  const canvasBox = (await page.getByTestId("diagram-canvas").boundingBox())!;
  const nodeBoxes = await page
    .locator(".svelte-flow__node")
    .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
  expect(nodeBoxes.length).toBeGreaterThan(0);
  for (const box of nodeBoxes) {
    expect(box.right).toBeGreaterThan(canvasBox.x - canvasBox.width / 2);
    expect(box.left).toBeLessThan(canvasBox.x + canvasBox.width * 1.5);
    expect(box.bottom).toBeGreaterThan(canvasBox.y - canvasBox.height / 2);
    expect(box.top).toBeLessThan(canvasBox.y + canvasBox.height * 1.5);
  }
  return nodeBoxes.length;
}

test("PF-01.1 with 2,000 tables only the tables meeting the view and its margin are in the page, after a pan too, and the light index puts every table on the minimap", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const diagram = generateDiagram(2000);
  await startAtView(page, diagram.id, { x: -2000, y: -3000, zoom: 1 });
  await openDiagramFile(page, diagram);
  await expect(page.locator("[data-minimap-table]")).toHaveCount(2000);
  expect(await expectNodesNearTheView(page)).toBeLessThan(100);

  // A pan of most of a screen brings other tables in and takes the old ones out.
  await page.getByRole("button", { name: "Pan", exact: true }).click();
  const canvasBox = (await page.getByTestId("diagram-canvas").boundingBox())!;
  const middle = { x: canvasBox.x + canvasBox.width / 2, y: canvasBox.y + canvasBox.height / 2 };
  const before = await canvasViewport(page);
  for (let stroke = 0; stroke < 3; stroke++) {
    await page.mouse.move(middle.x + 300, middle.y + 200);
    await page.mouse.down();
    await page.mouse.move(middle.x - 300, middle.y - 200, { steps: 15 });
    await page.mouse.up();
  }
  await expect.poll(async () => before.x - (await canvasViewport(page)).x).toBeGreaterThan(1500);
  await waitForCanvas(page);
  expect(await expectNodesNearTheView(page)).toBeLessThan(100);
  await expect(page.locator("[data-minimap-table]")).toHaveCount(2000);
});

test("PF-01.2 with Optimized view on the canvas draws full cards from 50%, key columns only from 25% and table names only below", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await withOptimizedView(page);
  // 200 tables, all of them in view at 10%, so no rectangles drawing (PF-01.6).
  const diagram = generateDiagram(200);
  await startAtView(page, diagram.id, { x: 40, y: 80, zoom: 1 });
  await openDiagramFile(page, diagram);
  const canvas = page.getByTestId("diagram-canvas");
  const levels = [
    { zoomPercent: "100%", zoomOutPresses: 0, detail: "full", nodeType: "table" },
    { zoomPercent: "33%", zoomOutPresses: 5, detail: "keys", nodeType: "table-keys" },
    { zoomPercent: "10%", zoomOutPresses: 7, detail: "compact", nodeType: "table-collapsed" },
  ] as const;
  for (const level of levels) {
    await page.keyboard.press(`${modifier}+0`);
    for (let press = 0; press < level.zoomOutPresses; press++) {
      await page.keyboard.press("-");
    }
    await expect(page.getByTestId("zoom-level")).toContainText(level.zoomPercent);
    await expect(canvas).toHaveAttribute("data-detail", level.detail);
    await expect(levelNodes(page, level.nodeType).first()).toBeVisible();
    for (const otherType of levelNodeTypes.filter((nodeType) => nodeType !== level.nodeType)) {
      await expect(levelNodes(page, otherType)).toHaveCount(0);
    }
  }
  // Name only: each table is its header card with its name, as the preview's Table names only.
  const header = levelNodes(page, "table-collapsed").first();
  await expect(header.locator('[data-collapsed="true"]')).toHaveCount(1);
  await expect(header.getByTestId("table-name")).toHaveCount(1);
});

test("PF-01.3 with 5,000 tables the command palette keeps at most 30 results in the page", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openDiagramFile(page, generateDiagram(5000));
  const palette = page.getByRole("dialog", { name: "Command palette" });
  const search = palette.getByRole("combobox", { name: "Search actions, tables and columns" });
  await page.keyboard.press(`${modifier}+k`);
  await expect(palette).toBeVisible();
  await expect(search).toBeFocused();
  for (const query of ["", "table", "id", "name"]) {
    await search.fill(query);
    await expect(palette.getByRole("option").first()).toBeVisible();
    expect(await palette.getByRole("option").count(), `results for "${query}"`).toBeLessThanOrEqual(
      30,
    );
  }
  // Every table can still be found: the last one by its name.
  await search.fill("table_5000");
  await expect(palette.getByRole("option", { name: /table_5000/ }).first()).toBeVisible();
});
