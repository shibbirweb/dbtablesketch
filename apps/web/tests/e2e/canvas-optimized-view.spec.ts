// Optimized view (CV-25): a switch in Preferences, off by default and remembered in this browser,
// on the design preview and the real editor. With it off the preview keeps every row at every
// zoom; with it on the preview draws the real canvas's levels of detail (PF-01.2) at once. The real
// canvas follows the switch in part 3 of the canvas-lines-and-detail plan, so the zoom steps run
// on the preview here.
import { expect, test, type Page } from "@playwright/test";

import { columnRowOnCanvas, openSample, sides } from "./canvas-behavior-pages";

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

test("CV-25.2 with Optimized view off the preview keeps every row at every zoom", async ({
  page,
}) => {
  await openSample(page, "preview");
  const rows = ordersRows(page);
  await expect(rows.plain).toBeVisible();

  await zoomOutTo(page, 33);
  await expect(rows.plain).toBeVisible();
  await zoomOutTo(page, 10);
  await expect(rows.primaryKey).toBeVisible();
  await expect(rows.foreignKey).toBeVisible();
  await expect(rows.plain).toBeVisible();
});

test("CV-25.3 with Optimized view on the preview hides rows when zoomed out, at once", async ({
  page,
}) => {
  await openSample(page, "preview");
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
