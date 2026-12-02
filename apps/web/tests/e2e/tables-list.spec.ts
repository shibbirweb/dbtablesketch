// The Tables list with a large diagram (PF-01.3): it is virtualized, so 5,000 tables keep fewer
// than 100 rows in the page, while scrolling, search, opening a table and keyboard use still work.
import { expect, test, type Page } from "@playwright/test";

import { generateDiagram, openDiagramFile } from "./canvas-diagrams";

test.use({ viewport: { width: 1600, height: 1000 } });

const rowsInPage = (page: Page) =>
  page.getByTestId("tables-list").locator("[data-table-item], [data-group-folder]").count();

test("PF-01.3 with 5,000 tables the Tables list keeps fewer than 100 rows in the page while scrolling, searching and moving through it with the keyboard", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openDiagramFile(page, generateDiagram(5000, { groupSize: 100 }));
  await page.getByRole("tab", { name: "Tables" }).click();
  const list = page.getByTestId("tables-list");
  await expect(
    list.locator('[data-table-item="' + "00000000-0000-7000-8001-000000000000" + '"]'),
  ).toBeVisible();
  expect(await rowsInPage(page)).toBeLessThan(100);

  // Scrolling to the end draws the last tables, still fewer than 100 rows.
  await list.evaluate((element) => (element.scrollTop = element.scrollHeight));
  await expect(list.getByRole("button", { name: /^table_5000/ })).toBeVisible();
  expect(await rowsInPage(page)).toBeLessThan(100);

  // Search finds a table anywhere; clicking it selects it on the canvas.
  await list.evaluate((element) => (element.scrollTop = 0));
  await page.getByRole("searchbox", { name: "Search tables" }).fill("table_2500");
  await expect(list.getByRole("button", { name: /^table_2500/ })).toBeVisible();
  await list.getByRole("button", { name: /^table_2500/ }).click();
  await expect(page.getByRole("region", { name: "Edit table table_2500" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search tables" }).fill("");

  // Tab moves through the rows; the list follows the focus and draws the rows ahead of it.
  await list.evaluate((element) => (element.scrollTop = 0));
  await list.locator("[data-group-folder] button[aria-expanded]").first().focus();
  for (let press = 0; press < 80; press++) {
    await page.keyboard.press("Tab");
  }
  const focusedRow = await page.evaluate(
    () =>
      document.activeElement?.closest("[data-table-item]")?.getAttribute("data-table-item") ?? null,
  );
  expect(focusedRow).not.toBeNull();
  expect(await list.evaluate((element) => element.scrollTop)).toBeGreaterThan(200);
  expect(await rowsInPage(page)).toBeLessThan(100);
});
