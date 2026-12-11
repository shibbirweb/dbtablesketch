// The open table's header in the Tables list, the same steps on the design preview and on the
// real editor (CV-19): Show comment fields shows a comment field under every column, remembered
// in this browser (CO-12.4); the link count shows only on a table with lines, and Show link
// details shows under each column the links it is an end of, each opening its relationship
// (RL-08.2). The online shop is PostgreSQL.
import { expect, test, type Page } from "@playwright/test";

import { card, openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const tablesPanel = (page: Page) => page.getByRole("tabpanel", { name: "Tables" });
const openTable = (page: Page, tableName: string) =>
  tablesPanel(page).getByRole("region", { name: `Edit table ${tableName}` });
const commentFieldsButton = (page: Page, tableName = "orders") =>
  openTable(page, tableName).getByRole("button", {
    name: "Show a comment field under every column",
  });
const linkDetailsButton = (page: Page, tableName = "orders") =>
  openTable(page, tableName).getByRole("button", {
    name: /^\d+ links?, show relationship details$/,
  });
const commentFields = (page: Page) =>
  openTable(page, "orders").getByRole("textbox", { name: /^Comment on / });
const commentField = (page: Page, columnName: string) =>
  openTable(page, "orders").getByRole("textbox", { name: `Comment on ${columnName}` });
const linksOf = (page: Page, columnName: string, tableName = "orders") =>
  openTable(page, tableName).getByRole("list", { name: `Links of ${columnName}` });
const linkPill = (page: Page, columnName: string, otherLabel: string, tableName = "orders") =>
  linksOf(page, columnName, tableName).getByRole("button").filter({ hasText: otherLabel });

/** Opens the table in the Tables list from one of its rows on the canvas. */
async function openTableFromCanvas(page: Page, tableId: string, columnId: string) {
  await card(page, tableId).locator(`[data-column-row="${columnId}"]`).dblclick();
  await expect(openTable(page, tableId)).toBeVisible();
}

for (const side of sides) {
  test.describe(`the open table's header on the ${side} page`, () => {
    test(`CO-12.4 Show comment fields shows a comment field under every column and typing saves the comment (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openTableFromCanvas(page, "orders", "orders.id");
      await expect(commentFieldsButton(page)).toHaveAttribute("aria-pressed", "false");
      await expect(commentFields(page)).toHaveCount(0);

      await commentFieldsButton(page).click();
      await expect(commentFieldsButton(page)).toHaveAttribute("aria-pressed", "true");
      await expect(commentFields(page)).toHaveCount(6);
      await expect(commentField(page, "status")).toHaveValue("pending, paid, shipped or cancelled");
      await expect(commentField(page, "id")).toHaveAttribute("placeholder", "Add a comment");
      // The row's own comment button is left out while every field is shown.
      await expect(
        openTable(page, "orders").getByRole("button", { name: "Edit the comment on status" }),
      ).toHaveCount(0);

      await commentField(page, "id").click();
      await page.keyboard.type("Order number");
      await page.keyboard.press("Enter");
      await expect(commentField(page, "user_id")).toBeFocused();

      // Hidden and shown again, the field reads the saved comment from the diagram.
      await commentFieldsButton(page).click();
      await expect(commentField(page, "id")).toHaveCount(0);
      await expect(
        openTable(page, "orders").getByRole("button", { name: "Edit the comment on id" }),
      ).toBeVisible();
      await commentFieldsButton(page).click();
      await expect(commentField(page, "id")).toHaveValue("Order number");
    });

    test(`CO-12.4 Show comment fields is remembered (${side})`, async ({ page }) => {
      await openSample(page, side);
      await openTableFromCanvas(page, "orders", "orders.id");
      await commentFieldsButton(page).click();
      await expect(commentFieldsButton(page)).toHaveAttribute("aria-pressed", "true");

      // Remembered in this browser: the sample opened again shows the comment fields.
      const again = await page.context().newPage();
      await openSample(again, side);
      await openTableFromCanvas(again, "orders", "orders.id");
      await expect(commentFieldsButton(again)).toHaveAttribute("aria-pressed", "true");
      await expect(commentField(again, "status")).toBeVisible();
      await again.close();
    });

    test(`RL-08.2 the link count shows only on a table with lines (${side})`, async ({ page }) => {
      await openSample(page, side);
      await openTableFromCanvas(page, "orders", "orders.id");
      await expect(linkDetailsButton(page)).toHaveAccessibleName(
        "4 links, show relationship details",
      );
      await expect(linkDetailsButton(page)).toHaveText("4");
      await expect(linkDetailsButton(page)).toHaveAttribute("aria-pressed", "false");

      await openTableFromCanvas(page, "audit_events", "audit_events.id");
      await expect(commentFieldsButton(page, "audit_events")).toBeVisible();
      await expect(linkDetailsButton(page, "audit_events")).toHaveCount(0);
    });

    test(`RL-08.2 Show link details shows each column's links with their kind and actions (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openTableFromCanvas(page, "orders", "orders.id");
      await expect(linksOf(page, "user_id")).toHaveCount(0);
      await linkDetailsButton(page).click();
      await expect(linkDetailsButton(page)).toHaveAttribute("aria-pressed", "true");

      // The foreign key points out (→), N:1 from its side, with its on delete action.
      const toUsers = linkPill(page, "user_id", "users.id");
      await expect(toUsers).toContainText("→");
      await expect(toUsers).toContainText("N:1");
      await expect(toUsers).toContainText("delete: restrict");
      await expect(toUsers).not.toContainText("update:");
      await expect(toUsers).not.toContainText("optional");

      // The key lists the three lines that end on it (←), 1:N from its side.
      await expect(linksOf(page, "id").getByRole("button")).toHaveCount(3);
      const fromShipments = linkPill(page, "id", "shipments.order_id");
      await expect(fromShipments).toContainText("←");
      await expect(fromShipments).toContainText("1:N");
      await expect(fromShipments).toContainText("delete: cascade");
      await expect(fromShipments).toContainText("update: cascade");
      await expect(linkPill(page, "id", "order_items.order_id")).toContainText("delete: cascade");
      await expect(linkPill(page, "id", "payments.order_id")).toContainText("delete: restrict");

      // A column that is no line's end has no links row.
      await expect(linksOf(page, "status")).toHaveCount(0);

      // An optional foreign key says so, with set null on delete.
      await openTableFromCanvas(page, "products", "products.category_id");
      const toCategories = linkPill(page, "category_id", "categories.id", "products");
      await expect(toCategories).toContainText("N:1");
      await expect(toCategories).toContainText("optional");
      await expect(toCategories).toContainText("delete: set null");

      // Remembered in this browser, like the comment fields.
      const again = await page.context().newPage();
      await openSample(again, side);
      await openTableFromCanvas(again, "orders", "orders.id");
      await expect(linkDetailsButton(again)).toHaveAttribute("aria-pressed", "true");
      await expect(linkPill(again, "user_id", "users.id")).toBeVisible();
      await again.close();
    });

    test(`RL-08.2 a link pill opens its relationship (${side})`, async ({ page }) => {
      await openSample(page, side);
      await openTableFromCanvas(page, "orders", "orders.user_id");
      await linkDetailsButton(page).click();
      const toUsers = linkPill(page, "user_id", "users.id");
      await expect(toUsers).toHaveAttribute("title", "Edit link to users.id");
      await toUsers.click();
      await expect(page.getByRole("dialog", { name: /^Relationship between/ })).toBeVisible();
    });
  });
}
