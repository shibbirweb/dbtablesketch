// A column's attributes on the canvas and in the Tables list, the same steps on the design
// preview and on the real editor (CV-19): the AI and `=` badges and `unsigned` after a MySQL
// number type (CO-04.3), and which attributes the row offers for each type (CO-08.1).
import { expect, test, type Locator, type Page } from "@playwright/test";

import { card, openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const canvasRow = (page: Page, tableId: string, columnId: string) =>
  card(page, tableId).locator(`[data-column-row="${columnId}"]`);

/** Whether the element shows all its text, not cut with an ellipsis. */
async function showsWholeText(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => element.scrollWidth <= element.clientWidth);
}

/** Opens a column's attributes row in the Tables list, from a double-click on its canvas row. */
async function openAttributesRow(page: Page, tableId: string, columnId: string, name: string) {
  await canvasRow(page, tableId, columnId).dblclick();
  await page.locator(`[data-column-attributes-toggle="${columnId}"]`).click();
  const attributesRow = page.getByRole("group", { name: `Attributes of ${name}` });
  await expect(attributesRow).toBeVisible();
  return attributesRow;
}

/** Types a column's type in the Tables list and leaves the field, which keeps the text. */
async function typeColumnType(page: Page, columnId: string, typeText: string) {
  const typeField = page.locator(`[data-column-type="${columnId}"]`);
  await typeField.fill(typeText);
  await typeField.press("Tab");
}

for (const side of sides) {
  test.describe(`column attributes on the ${side} page`, () => {
    test(`CO-04.3 on MySQL the canvas shows the AI badge, the = badge with the default in its tooltip and unsigned after the type, the name keeping its room (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      const idRow = canvasRow(page, "users", "users.id");
      const autoIncrementBadge = idRow.locator("[data-auto-increment]");
      await expect(autoIncrementBadge).toHaveText("AI");
      await expect(autoIncrementBadge).toHaveAttribute("title", "Auto increment");
      await expect(idRow.locator("[data-default-value]")).toHaveCount(0);
      await expect(idRow.getByTestId("column-type")).toHaveText(/^int\s+unsigned$/);

      const createdAtRow = canvasRow(page, "users", "users.created_at");
      const defaultBadge = createdAtRow.locator("[data-default-value]");
      await expect(defaultBadge).toHaveText("=");
      await expect(defaultBadge).toHaveAttribute("title", "Default CURRENT_TIMESTAMP");
      await expect(createdAtRow.locator("[data-auto-increment]")).toHaveCount(0);
      // The badge is only a marker: the value is not written on the row, and the name is whole.
      await expect(createdAtRow).not.toContainText("CURRENT_TIMESTAMP");
      expect(await showsWholeText(createdAtRow.getByText("created_at", { exact: true }))).toBe(
        true,
      );
      await expect(
        canvasRow(page, "users", "users.role").locator("[data-default-value]"),
      ).toHaveAttribute("title", "Default 'reader'");
      await expect(
        canvasRow(page, "posts", "posts.view_count").getByTestId("column-type"),
      ).toHaveText(/^bigint\s+unsigned$/);

      // Unsigned set in the attributes row is written after the type, and undone in one step.
      const activeRow = canvasRow(page, "users", "users.is_active");
      await expect(activeRow.getByTestId("column-type")).toHaveText("tinyint(1)");
      const attributesRow = await openAttributesRow(page, "users", "users.is_active", "is_active");
      await attributesRow.getByRole("checkbox", { name: "Unsigned" }).check();
      await expect(activeRow.getByTestId("column-type")).toHaveText(/^tinyint\(1\)\s+unsigned$/);
      await page.locator("body").press("ControlOrMeta+z");
      await expect(activeRow.getByTestId("column-type")).toHaveText("tinyint(1)");
    });

    test(`CO-04.3 on PostgreSQL a default and identity set in the attributes row show as the = and AI badges, never unsigned (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const quantityRow = canvasRow(page, "order_items", "order_items.quantity");
      await expect(quantityRow.locator("[data-auto-increment]")).toHaveCount(0);
      await expect(quantityRow.locator("[data-default-value]")).toHaveCount(0);
      const attributesRow = await openAttributesRow(
        page,
        "order_items",
        "order_items.quantity",
        "quantity",
      );
      const defaultField = attributesRow.getByRole("textbox", { name: "Default" });
      await defaultField.fill("0");
      await defaultField.press("Enter");
      await expect(quantityRow.locator("[data-default-value]")).toHaveAttribute(
        "title",
        "Default 0",
      );
      await attributesRow.getByRole("checkbox", { name: "Identity (auto increment)" }).check();
      await expect(quantityRow.locator("[data-auto-increment]")).toHaveText("AI");
      await expect(quantityRow.getByTestId("column-type")).toHaveText("integer");
      expect(await showsWholeText(quantityRow.getByText("quantity", { exact: true }))).toBe(true);

      // Each badge goes with its own undo step.
      await page.locator("body").press("ControlOrMeta+z");
      await expect(quantityRow.locator("[data-auto-increment]")).toHaveCount(0);
      await expect(quantityRow.locator("[data-default-value]")).toHaveCount(1);
      await page.locator("body").press("ControlOrMeta+z");
      await expect(quantityRow.locator("[data-default-value]")).toHaveCount(0);
    });

    test(`CO-08.1 on MySQL auto increment is offered for an int only, unsigned for an int, a decimal and a float, neither for text (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      const attributesRow = await openAttributesRow(
        page,
        "users",
        "users.display_name",
        "display_name",
      );
      const autoIncrement = attributesRow.getByRole("checkbox", { name: "Auto increment" });
      const unsigned = attributesRow.getByRole("checkbox", { name: "Unsigned" });
      for (const [typeText, autoIncrementCount, unsignedCount] of [
        ["int", 1, 1],
        ["decimal", 0, 1],
        ["float", 0, 1],
        ["text", 0, 0],
      ] as const) {
        await typeColumnType(page, "users.display_name", typeText);
        await expect(autoIncrement, typeText).toHaveCount(autoIncrementCount);
        await expect(unsigned, typeText).toHaveCount(unsignedCount);
      }
    });

    test(`CO-08.1 on PostgreSQL identity is offered for an integer only, unsigned never (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const attributesRow = await openAttributesRow(page, "users", "users.email", "email");
      const identity = attributesRow.getByRole("checkbox", { name: "Identity (auto increment)" });
      const unsigned = attributesRow.getByRole("checkbox", { name: "Unsigned" });
      for (const [typeText, identityCount] of [
        ["integer", 1],
        ["decimal", 0],
        ["real", 0],
        ["text", 0],
      ] as const) {
        await typeColumnType(page, "users.email", typeText);
        await expect(identity, typeText).toHaveCount(identityCount);
        await expect(unsigned, typeText).toHaveCount(0);
      }
    });
  });
}
