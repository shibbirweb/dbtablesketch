// SQL Server's identity columns in the Tables list (CO-07), shared by the behavior tests
// (columns-identity.spec.ts) and the pixel comparison (design-parity-identity.spec.ts): the same
// steps on both pages. The blog's MySQL keys become identity columns with a switch to SQL Server.
import { expect, type Locator, type Page } from "@playwright/test";

import { card } from "./canvas-behavior-pages";

export const canvasRow = (page: Page, tableId: string, columnId: string) =>
  card(page, tableId).locator(`[data-column-row="${columnId}"]`);

export const autoIncrementBadge = (page: Page, tableId: string, columnId: string) =>
  canvasRow(page, tableId, columnId).locator("[data-auto-increment]");

/** Picks the other dialect from the status bar's menu. */
export async function switchDialect(page: Page, fromName: string, toName: string) {
  const menuButton = (dialectName: string) =>
    page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` });
  await menuButton(fromName).click();
  await page.getByRole("menuitemradio", { name: toName }).click();
  await expect(menuButton(toName)).toBeVisible();
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** Opens a column's attributes row in the Tables list, from a double-click on its canvas row. */
export async function openAttributesRow(page: Page, tableId: string, columnName: string) {
  const columnId = `${tableId}.${columnName}`;
  await canvasRow(page, tableId, columnId).dblclick();
  await page.locator(`[data-column-attributes-toggle="${columnId}"]`).click();
  const attributesRow = page.getByRole("group", {
    name: `Attributes of ${columnName}`,
    exact: true,
  });
  await expect(attributesRow).toBeVisible();
  return attributesRow;
}

export const identityCheckbox = (attributesRow: Locator) =>
  attributesRow.getByRole("checkbox", { name: "Identity (auto increment)" });

/** The `(1,1)` that opens the two fields. */
export const numbersButton = (attributesRow: Locator) =>
  attributesRow.getByRole("button", { name: /Change the seed and increment of/ });

export const seedField = (attributesRow: Locator) =>
  attributesRow.getByRole("textbox", { name: "Seed" });
export const incrementField = (attributesRow: Locator) =>
  attributesRow.getByRole("textbox", { name: "Increment" });

/** Types a column's type in the Tables list and leaves the field, which keeps the text. */
export async function typeColumnType(page: Page, columnId: string, typeText: string) {
  const typeField = page.locator(`[data-column-type="${columnId}"]`);
  await typeField.fill(typeText);
  await typeField.press("Tab");
}
