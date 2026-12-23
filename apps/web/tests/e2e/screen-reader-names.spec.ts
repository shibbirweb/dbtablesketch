// Names and announcements for screen readers (TH-04.3, D6), the same steps on the design preview
// and on the real editor: a table on the canvas is a button named by its name, column count and
// relationship count, pressed while selected; group headers and notes are named buttons; and the
// editor's one live region says each change by its undo label (a nudge run once), the richer
// wording of an added column, and "Undone: <label>" after an undo.
import { expect, test, type Page } from "@playwright/test";

import {
  card,
  clickHeader,
  openSample,
  sides,
  uncoverLowerRightTables,
} from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

/** The editor's one live region: a visually hidden paragraph on both pages. */
const liveRegion = (page: Page) => page.locator("p.sr-only[aria-live=polite]");
const tablesList = (page: Page) => page.getByRole("tabpanel", { name: "Tables" });

/** Opens orders in the Tables list, its columns ready to edit. */
async function openOrdersInTablesList(page: Page) {
  await page.getByRole("tab", { name: "Tables" }).click();
  await tablesList(page)
    .getByRole("button", { name: /^orders/ })
    .click();
  await expect(tablesList(page).getByRole("list", { name: "Columns of orders" })).toBeVisible();
}

for (const side of sides) {
  test.describe(`screen reader names on the ${side} page`, () => {
    test(`TH-04.3 a table is a button named by its name, column count and relationship count (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const users = page.getByRole("button", {
        name: "Table users, 5 columns, 2 relationships",
        exact: true,
      });
      await expect(users).toHaveCount(1);
      await expect(users).toHaveAttribute("aria-pressed", "false");
      await expect(
        page.getByRole("button", { name: "Table orders, 6 columns, 4 relationships", exact: true }),
      ).toHaveCount(1);

      await clickHeader(page, "users");
      await expect(users).toHaveAttribute("aria-pressed", "true");
    });

    test(`TH-04.3 groups and notes are named (${side})`, async ({ page }) => {
      await openSample(page, side);
      await expect(
        page.getByRole("button", { name: "Group Catalog, 3 tables", exact: true }),
      ).toHaveCount(1);
      await expect(
        page.getByRole("button", {
          name: "Note: Tables in no group sit on their own.",
          exact: true,
        }),
      ).toHaveCount(1);
    });

    test(`TH-04.3 adding a column announces Column <name> added to <table> (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openOrdersInTablesList(page);
      await tablesList(page).getByRole("button", { name: "Add column" }).click();
      await expect(card(page, "orders").locator("[data-column-row]")).toHaveCount(7);
      await expect(liveRegion(page)).toHaveText("Column column_7 added to orders");
    });

    test(`TH-04.3 a rename, a nudge and undo are announced (${side})`, async ({ page }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      await openOrdersInTablesList(page);
      const nameField = tablesList(page).getByRole("textbox", { name: "Name of column note" });
      await nameField.fill("order_note");
      await nameField.press("Tab");
      await expect(liveRegion(page)).toHaveText("Column orders.note changed");

      // Out of the field, then a run of nudges: said once by its undo label.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press("Escape");
      await clickHeader(page, "products");
      await page.keyboard.press("ArrowRight");
      await expect(liveRegion(page)).toHaveText("Table products moved");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowDown");
      await expect(liveRegion(page)).toHaveText("Table products moved");

      await page.locator("body").press("ControlOrMeta+z");
      await expect(liveRegion(page)).toHaveText("Undone: Table products moved");
      await page.locator("body").press("ControlOrMeta+Shift+z");
      await expect(liveRegion(page)).toHaveText("Redone: Table products moved");
    });
  });
}
