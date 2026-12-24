// The docs opened from the editor (DC-01.3, DC-07, CO-16), the same steps on the design preview and
// on a diagram saved in this browser: the ways in, what is not saved yet, and the ways back.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { staticBuildDiagrams } from "./browser-diagrams";
import { readSavedDocumentText } from "./browser-storage";
import {
  boxOf,
  card,
  centerOf,
  columnRowOnCanvas,
  header,
  sides,
  waitUntilStill,
  type Side,
} from "./canvas-behavior-pages";
import { docsTable, onlineShopDiagram, saveDocumentInBrowser } from "./docs-pages";
import { autosaveOffStorageState } from "./first-visit-answered";
import { allowClipboard, clipboardText, toastText } from "./manage-access-pages";
import { chooseMenuItem, saveStatus } from "./saving-editor-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const canvas = (page: Page) => page.getByRole("region", { name: "Diagram canvas" });
const docsButton = (page: Page) =>
  page.getByRole("banner").getByRole("link", { name: "Docs", exact: true });
const backToDiagram = (page: Page) => page.getByRole("link", { name: "Back to diagram" });
const pageHeading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const columnNameField = (page: Page, columnName: string) =>
  page.getByRole("textbox", { name: `Name of column ${columnName}`, exact: true });
const docsColumnRow = (page: Page, columnName: string) =>
  page.locator(`[id="column-${columnName}"]`);

/** Opens the online shop's editor on one side; returns its address. */
async function openEditor(page: Page, side: Side): Promise<string> {
  let address = `${basePath}/d/online-shop`;
  if (side === "real") {
    await page.goto(staticBuildDiagrams.listAddress);
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
    await saveDocumentInBrowser(page, onlineShopDiagram);
    address = `${basePath}/d/${onlineShopDiagram.id}`;
  }
  await page.goto(address);
  await expect(card(page, "orders")).toBeVisible();
  await waitUntilStill(card(page, "orders"));
  return address;
}

/** Renames orders.status to state in the Tables list, which its header's double-click opens. */
async function renameStatusColumn(page: Page): Promise<void> {
  await header(page, "orders").dblclick({ position: { x: 40, y: 12 } });
  await columnNameField(page, "status").fill("state");
  await columnNameField(page, "status").press("Tab");
  await expect(columnRowOnCanvas(page, "orders", "orders.status")).toContainText("state");
}

/** The table is selected and its middle is the canvas's, but for a few pixels, as CV-08's tests. */
async function expectLocated(page: Page, tableId: string): Promise<void> {
  await expect(card(page, tableId)).toHaveClass(/ring-2/);
  await expect
    .poll(async () => {
      const canvasMiddle = await centerOf(canvas(page));
      const tableMiddle = await centerOf(card(page, tableId));
      return Math.max(
        Math.abs(tableMiddle.x - canvasMiddle.x),
        Math.abs(tableMiddle.y - canvasMiddle.y),
      );
    })
    .toBeLessThan(24);
}

for (const side of sides) {
  test.describe(`with Autosave off, ${side}`, () => {
    test.use({ storageState: autosaveOffStorageState(appOrigin) });

    test(`DC-01.3 the docs show a rename that is not saved, and lead back to the same view, ${side}`, async ({
      page,
    }) => {
      const address = await openEditor(page, side);
      await renameStatusColumn(page);
      await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
      await waitUntilStill(card(page, "orders"));
      const boxBefore = await boxOf(card(page, "orders"));

      await docsButton(page).click();
      await expect(page).toHaveURL(`${address}/docs`);
      await expect(pageHeading(page, "Online shop")).toBeVisible();
      await expect(page).toHaveTitle("Online shop docs | DBTableSketch");
      // Nothing of the editor behind the docs is there for the pointer, the keyboard or a reader.
      await expect(canvas(page)).toHaveCount(0);
      const axeResults = await new AxeBuilder({ page }).analyze();
      expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);

      await docsTable(page, "orders").getByRole("link").click();
      await expect(docsColumnRow(page, "state")).toBeVisible();
      await expect(docsColumnRow(page, "status")).toHaveCount(0);
      // The editor's keys do nothing here: T would add a table, and undo take the rename back.
      await page.keyboard.press("t");
      await page.keyboard.press("ControlOrMeta+z");

      await backToDiagram(page).click();
      await expect(page).toHaveURL(address);
      await expect(page).toHaveTitle("Online shop | DBTableSketch");
      await expect(page.getByTestId("status-bar")).toContainText(/(^|\D)17 tables/);
      await expect(columnRowOnCanvas(page, "orders", "orders.status")).toContainText("state");
      expect(await boxOf(card(page, "orders"))).toEqual(boxBefore);
      await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");

      // The undo steps are still there too.
      await page.keyboard.press("ControlOrMeta+z");
      await expect(columnRowOnCanvas(page, "orders", "orders.status")).toContainText("status");
    });
  });

  test(`DC-01.3 a change saves itself while the docs show, ${side}`, async ({ page }) => {
    await openEditor(page, side);
    await renameStatusColumn(page);
    await docsButton(page).click();
    await expect(pageHeading(page, "Online shop")).toBeVisible();
    if (side === "real") {
      await expect
        .poll(() => readSavedDocumentText(page, onlineShopDiagram.id), { timeout: 10_000 })
        .toContain('"state"');
    }
    // The preview's pretended autosave takes about a second as well.
    await page.waitForTimeout(2_000);
    await backToDiagram(page).click();
    await expect(saveStatus(page)).toHaveText("saved now · in this browser");
  });

  test(`DC-07.1 Docs beside the view switch and View > Docs open the docs in the same tab, ${side}`, async ({
    page,
  }) => {
    const address = await openEditor(page, side);
    await docsButton(page).click();
    await expect(page).toHaveURL(`${address}/docs`);
    await expect(pageHeading(page, "Online shop")).toBeVisible();
    await backToDiagram(page).click();
    await expect(page).toHaveURL(address);
    await expect(card(page, "orders")).toBeVisible();

    await chooseMenuItem(page, "View", /^Docs$/);
    await expect(page).toHaveURL(`${address}/docs`);
    await expect(pageHeading(page, "Online shop")).toBeVisible();
    expect(page.context().pages()).toHaveLength(1);
    await page.goBack();
    await expect(page).toHaveURL(address);
    await expect(card(page, "orders")).toBeVisible();
  });

  test(`DC-07.2 View docs in a table's menu opens the table's page, ${side}`, async ({ page }) => {
    const address = await openEditor(page, side);
    await header(page, "orders").click({ button: "right", position: { x: 40, y: 12 } });
    await page.getByRole("menuitem", { name: "View docs" }).click();
    await expect(page).toHaveURL(`${address}/docs/orders`);
    await expect(pageHeading(page, "orders")).toBeVisible();
  });

  test(`DC-07.3 Show on canvas on a table's page selects and locates the table, ${side}`, async ({
    page,
  }) => {
    const address = await openEditor(page, side);
    await docsButton(page).click();
    await docsTable(page, "suppliers").getByRole("link").click();
    await page.getByRole("link", { name: "Show on canvas", exact: true }).click();
    await expectLocated(page, "suppliers");
    // A reload or Back does not ask for it again.
    await expect(page).toHaveURL(address);
  });

  test(`CO-16.2 Show on canvas on a column's row selects the column, ${side}`, async ({ page }) => {
    const address = await openEditor(page, side);
    // Docs opened on their own, so the editor opens with the column.
    await page.goto(`${address}/docs/shipments`);
    await docsColumnRow(page, "order_id").hover();
    await page.getByRole("link", { name: "Show order_id on canvas" }).click();
    await expectLocated(page, "shipments");
    await expect(columnRowOnCanvas(page, "shipments", "shipments.order_id")).toHaveClass(
      /outline-blueprint\/60/,
    );
    await expect(page.locator('[data-column-editor="shipments.order_id"]')).toHaveAttribute(
      "data-selected",
      "",
    );
    await expect(columnNameField(page, "order_id")).toBeFocused();
    await expect(page).toHaveURL(address);

    // And another one from the docs in front of the open editor.
    await docsButton(page).click();
    await docsTable(page, "reviews").getByRole("link").click();
    await docsColumnRow(page, "rating").hover();
    await page.getByRole("link", { name: "Show rating on canvas" }).click();
    await expectLocated(page, "reviews");
    await expect(columnRowOnCanvas(page, "reviews", "reviews.rating")).toHaveClass(
      /outline-blueprint\/60/,
    );
  });

  test(`CO-16.1 Copy link to column in the Tables list copies the docs' link, ${side}`, async ({
    page,
  }) => {
    await allowClipboard(page);
    const address = await openEditor(page, side);
    await header(page, "orders").dblclick({ position: { x: 40, y: 12 } });
    await page
      .getByRole("button", { name: "More actions for column user_id", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Copy link to column" }).click();
    await expect(toastText(page, "Link copied").first()).toBeVisible();
    const link = await clipboardText(page);
    expect(link).toBe(`${appOrigin}${address}/docs/orders#column-user_id`);

    await page.goto(link);
    await expect(docsColumnRow(page, "user_id")).toHaveAttribute("data-docs-linked", "");
    await docsColumnRow(page, "user_id").hover();
    await page.getByRole("button", { name: "Copy link to user_id", exact: true }).click();
    await expect(toastText(page, "Link copied").first()).toBeVisible();
    expect(await clipboardText(page)).toBe(link);
  });
}
