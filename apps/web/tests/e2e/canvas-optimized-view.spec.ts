// Optimized view (CV-25): a switch in Preferences, off by default and remembered in this browser,
// on the design preview and the real editor. With it off both canvases keep every row at every
// zoom and the real canvas never draws rectangles; with it on both draw the levels of detail
// (PF-01.2) and the real canvas the rectangles below 15% with 500 or more tables in view (PF-01.6),
// at once, without a reload. The preview has no rectangles, so those steps run on the real canvas.
import { expect, test, type Page } from "@playwright/test";

import { columnRowOnCanvas, openSample, sides } from "./canvas-behavior-pages";
import { generateDiagram, openDiagramFile } from "./canvas-diagrams";

const preferencesDialog = (page: Page) => page.getByRole("dialog", { name: "Preferences" });
const optimizedViewSwitch = (page: Page) =>
  preferencesDialog(page).getByRole("switch", { name: "Optimized view" });
const zoomLevel = (page: Page) => page.locator("[data-zoom-level]");

async function openPreferences(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: /^Preferences\.\.\./ }).click();
  await expect(preferencesDialog(page)).toBeVisible();
}

async function closePreferences(page: Page): Promise<void> {
  await preferencesDialog(page).getByRole("button", { name: "Done" }).click();
  await expect(preferencesDialog(page)).toBeHidden();
}

/** Zooms out with the canvas controls, one step at a time, until the readout is `percent` or less. */
async function zoomOutTo(page: Page, percent: number): Promise<void> {
  const zoomOut = page
    .getByRole("toolbar", { name: "Canvas controls" })
    .getByRole("button", { name: "Zoom out" });
  for (let press = 0; press < 12; press++) {
    const shownText = (await zoomLevel(page).textContent()) ?? "";
    if (Number.parseInt(shownText, 10) <= percent) {
      return;
    }
    await zoomOut.click();
    await expect(zoomLevel(page)).not.toHaveText(shownText);
  }
  throw new Error(`The zoom did not reach ${percent}%`);
}

/**
 * Opens a generated diagram of 600 tables at 10% on a large view, so every table, 500 or more, is
 * in view: the case where Optimized view draws rectangles (PF-01.6).
 */
async function openManyTablesAtTenPercent(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const diagram = generateDiagram(600);
  await page.addInitScript(
    ({ key, savedView }) => localStorage.setItem(key, JSON.stringify(savedView)),
    { key: `dbtablesketch.viewport.${diagram.id}`, savedView: { x: 20, y: 20, zoom: 0.1 } },
  );
  await openDiagramFile(page, diagram);
  await expect(zoomLevel(page)).toHaveText(/^10%/);
}

const rectangles = (page: Page) => page.getByTestId("table-rectangles");
const tableNodes = (page: Page) => page.locator("[data-table-node]");
const canvasDetail = (page: Page) => page.getByTestId("diagram-canvas");

/** The orders table's rows: `id` is its primary key, `user_id` a foreign key, `status` neither. */
const ordersRows = (page: Page) => ({
  primaryKey: columnRowOnCanvas(page, "orders", "orders.id"),
  foreignKey: columnRowOnCanvas(page, "orders", "orders.user_id"),
  plain: columnRowOnCanvas(page, "orders", "orders.status"),
});

for (const side of sides) {
  test(`CV-25.1 Preferences has a View section with Optimized view, off by default and remembered (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await openPreferences(page);
    await expect(preferencesDialog(page).getByRole("heading", { name: "View" })).toBeVisible();
    await expect(preferencesDialog(page)).toContainText(
      "Hides table rows when zoomed out, so very large diagrams stay fast.",
    );
    await expect(optimizedViewSwitch(page)).not.toBeChecked();

    await optimizedViewSwitch(page).check();
    await expect(optimizedViewSwitch(page)).toBeChecked();
    await closePreferences(page);

    await openSample(page, side);
    await openPreferences(page);
    await expect(optimizedViewSwitch(page)).toBeChecked();

    await optimizedViewSwitch(page).uncheck();
    await closePreferences(page);
    await openSample(page, side);
    await openPreferences(page);
    await expect(optimizedViewSwitch(page)).not.toBeChecked();
  });
}

for (const side of sides) {
  test(`CV-25.2 with Optimized view off the canvas keeps every row at every zoom (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    const rows = ordersRows(page);
    await expect(rows.plain).toBeVisible();

    await zoomOutTo(page, 33);
    await expect(rows.plain).toBeVisible();
    await zoomOutTo(page, 10);
    await expect(rows.primaryKey).toBeVisible();
    await expect(rows.foreignKey).toBeVisible();
    await expect(rows.plain).toBeVisible();
    if (side === "real") {
      await expect(canvasDetail(page)).toHaveAttribute("data-detail", "full");
    }
  });

  test(`CV-25.3 with Optimized view on the canvas hides rows when zoomed out, at once (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    const rows = ordersRows(page);

    // Below 50% the zoom draws key columns only, once the switch is on, without a reload.
    await zoomOutTo(page, 33);
    await expect(rows.plain).toBeVisible();
    await openPreferences(page);
    await optimizedViewSwitch(page).check();
    await closePreferences(page);
    await expect(rows.plain).toBeHidden();
    await expect(rows.primaryKey).toBeVisible();
    await expect(rows.foreignKey).toBeVisible();

    // Below 25% only the names.
    await zoomOutTo(page, 10);
    await expect(rows.primaryKey).toBeHidden();
    await expect(rows.foreignKey).toBeHidden();
    await expect(page.locator('[data-table-node="orders"]')).toBeVisible();

    // Turning it off brings every row back at once.
    await openPreferences(page);
    await optimizedViewSwitch(page).uncheck();
    await closePreferences(page);
    await expect(rows.plain).toBeVisible();
  });
}

test("CV-25.2 with Optimized view off 500 or more tables at 10% are table nodes, not rectangles", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openManyTablesAtTenPercent(page);
  await expect(tableNodes(page).first()).toBeVisible();
  await expect(rectangles(page)).toHaveCount(0);
  await expect(canvasDetail(page)).toHaveAttribute("data-detail", "full");
  // Full tables: each node draws its column rows.
  await expect(tableNodes(page).first().locator("[data-column-row]").first()).toBeAttached();
});

test("CV-25.3 turning Optimized view on draws 500 or more tables at 10% as rectangles at once, and off brings the nodes back", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openManyTablesAtTenPercent(page);
  await expect(tableNodes(page).first()).toBeVisible();
  await expect(rectangles(page)).toHaveCount(0);

  await openPreferences(page);
  await optimizedViewSwitch(page).check();
  await closePreferences(page);
  await expect(rectangles(page)).toBeVisible();
  expect(Number(await rectangles(page).getAttribute("data-drawn-tables"))).toBeGreaterThanOrEqual(
    500,
  );
  await expect(tableNodes(page)).toHaveCount(0);
  await expect(canvasDetail(page)).toHaveAttribute("data-detail", "compact");

  await openPreferences(page);
  await optimizedViewSwitch(page).uncheck();
  await closePreferences(page);
  await expect(rectangles(page)).toHaveCount(0);
  await expect(tableNodes(page).first()).toBeVisible();
  await expect(canvasDetail(page)).toHaveAttribute("data-detail", "full");
});
