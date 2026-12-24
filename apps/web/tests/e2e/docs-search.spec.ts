// The docs' search (DC-03) and going back through the pages it opened, in the static build, of the
// design preview's sample and of a diagram saved in this browser.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { sides } from "./canvas-behavior-pages";
import { generateDiagram } from "./canvas-diagrams";
import { docsTable, onlineShopDiagram, openOnlineShopDocs, openSavedDocs } from "./docs-pages";

const searchDialog = (page: Page) => page.getByRole("dialog", { name: "Search the docs" });
const searchField = (page: Page) =>
  page.getByRole("combobox", { name: "Search tables and columns" });
const results = (page: Page, groupName: string) =>
  page.getByRole("group", { name: groupName }).getByRole("option");
const pageHeading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const linkedRows = (page: Page) => page.locator("[data-docs-linked]");
const scrollPosition = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

for (const side of sides) {
  test(`DC-03.1 the shortcut and the button open a search of tables and columns, ${side}`, async ({
    page,
  }) => {
    const address = await openOnlineShopDocs(page, side);
    await page.keyboard.press("ControlOrMeta+k");
    await expect(searchDialog(page)).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(searchField(page)).toBeFocused();
    await searchField(page).fill("email");
    await expect(results(page, "Tables")).toHaveCount(0);
    await expect(results(page, "Columns").first()).toHaveText(/^\s*email\s*users\s*$/);
    await page.keyboard.press("Enter");
    await expect(searchDialog(page)).toHaveCount(0);
    await expect(page).toHaveURL(`${address}/users#column-email`);
    await expect(pageHeading(page, "users")).toBeVisible();
    await expect(linkedRows(page)).toHaveAttribute("id", "column-email");

    await page.getByRole("banner").getByRole("button", { name: "Search" }).click();
    await expect(searchField(page)).toHaveValue("");
    await searchField(page).fill("ORDERS");
    await expect(results(page, "Tables")).toHaveText(["orders", "archived_orders"]);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${address}/orders`);
    await expect(pageHeading(page, "orders")).toBeVisible();

    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.press("Escape");
    await expect(searchDialog(page)).toHaveCount(0);
    await expect(page).toHaveURL(`${address}/orders`);
  });

  test(`DC-03.1 the arrow keys and the pointer choose a result, ${side}`, async ({ page }) => {
    const address = await openOnlineShopDocs(page, side);
    await page.keyboard.press("ControlOrMeta+k");
    await searchField(page).fill("shipment");
    await expect(results(page, "Tables")).toHaveText(["shipment_events", "shipments"]);
    await expect(results(page, "Tables").first()).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowDown");
    const chosen = results(page, "Tables").nth(1);
    await expect(chosen).toHaveAttribute("aria-selected", "true");
    await expect(searchField(page)).toHaveAttribute(
      "aria-activedescendant",
      (await chosen.getAttribute("id"))!,
    );
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${address}/shipments`);

    await page.keyboard.press("ControlOrMeta+k");
    await searchField(page).fill("shipment_id");
    await results(page, "Columns").filter({ hasText: "shipment_events" }).click();
    await expect(page).toHaveURL(`${address}/shipment_events#column-shipment_id`);
    await expect(linkedRows(page)).toHaveAttribute("id", "column-shipment_id");

    // The same column again, after a click has taken its mark.
    await pageHeading(page, "shipment_events").click();
    await expect(linkedRows(page)).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+k");
    await searchField(page).fill("shipment_events.shipment_id");
    await expect(results(page, "Columns")).toHaveCount(1);
    await page.keyboard.press("Enter");
    await expect(linkedRows(page)).toHaveAttribute("id", "column-shipment_id");
  });

  test(`DC-03.2 a search that finds nothing says so, ${side}`, async ({ page }) => {
    await openOnlineShopDocs(page, side);
    await page.keyboard.press("ControlOrMeta+k");
    await searchField(page).fill("no such name");
    await expect(searchDialog(page).getByRole("status")).toHaveText("Nothing matches.");
    await expect(page.getByRole("option")).toHaveCount(0);
    await expect(searchField(page)).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    await expect(searchDialog(page)).toBeVisible();
  });

  test(`DC-03.3 Back returns to the page before and its place, ${side}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 400 });
    const address = await openOnlineShopDocs(page, side);
    await docsTable(page, "shipments").scrollIntoViewIfNeeded();
    const overviewPosition = await scrollPosition(page);
    expect(overviewPosition).toBeGreaterThan(0);
    await docsTable(page, "shipments").getByRole("link").click();
    await expect(pageHeading(page, "shipments")).toBeVisible();
    expect(await scrollPosition(page)).toBe(0);

    // The key's own cell leads to the column, which is a visit of its own.
    await page
      .locator('[id="column-order_id"]')
      .getByRole("link", { name: "FK to orders.id" })
      .click();
    await expect(page).toHaveURL(`${address}/orders#column-id`);
    await expect(linkedRows(page)).toHaveAttribute("id", "column-id");
    await page.keyboard.press("ControlOrMeta+k");
    await searchField(page).fill("orders.user_id");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${address}/orders#column-user_id`);

    await page.goBack();
    await expect(page).toHaveURL(`${address}/orders#column-id`);
    await page.goBack();
    await expect(page).toHaveURL(`${address}/shipments`);
    await expect(pageHeading(page, "shipments")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(address);
    await expect.poll(() => scrollPosition(page)).toBe(overviewPosition);
    await page.goForward();
    await expect(pageHeading(page, "shipments")).toBeVisible();
  });

  for (const width of [1280, 360]) {
    test(`TH-04.4 DC-03.1 axe finds nothing in the search, ${side}, ${width} px wide`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await openOnlineShopDocs(page, side);
      await page.getByRole("banner").getByRole("button", { name: "Search" }).click();
      await searchField(page).fill("order");
      await expect(results(page, "Tables").first()).toBeVisible();
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        const axeResults = await new AxeBuilder({ page }).analyze();
        expect(axeResults.violations, `${colorScheme}, ${width} px`).toEqual([]);
      }
    });
  }
}

test("DC-03.1 the editor's command palette is not in the docs", async ({ page }) => {
  await openSavedDocs(page, onlineShopDiagram);
  await page.keyboard.press("ControlOrMeta+k");
  await searchField(page).fill("collapse");
  await expect(page.getByRole("dialog", { name: "Command palette" })).toHaveCount(0);
  await expect(page.getByRole("option")).toHaveCount(0);
});

test("DC-03.3 Back returns to a place far down a list that is drawn in steps", async ({ page }) => {
  const { text } = generateDiagram(600, { groupSize: 200 });
  await openSavedDocs(page, JSON.parse(text));
  // Everything is in the page in the end, so the browser's own search finds it.
  await expect(page.locator("[data-docs-undrawn]")).toHaveCount(0);
  await expect(page.locator("[data-docs-table]")).toHaveCount(600);
  const link = page.locator("[data-docs-table]").getByRole("link", { name: "table_0450" });
  await link.scrollIntoViewIfNeeded();
  const position = await scrollPosition(page);
  expect(position).toBeGreaterThan(10_000);
  await link.click();
  await expect(pageHeading(page, "table_0450")).toBeVisible();
  await page.goBack();
  await expect(link).toBeInViewport();
  await expect(page.locator("[data-docs-undrawn]")).toHaveCount(0);
  expect(Math.abs((await scrollPosition(page)) - position)).toBeLessThanOrEqual(2);
  await expect(link).toBeInViewport();
});
