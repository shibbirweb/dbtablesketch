// Check constraints in the Tables list (CO-20), shared by the behavior tests (columns-checks.spec.ts)
// and the pixel comparisons (design-parity-checks.spec.ts): the same steps on both pages.
import { expect, type Locator, type Page } from "@playwright/test";

import { card } from "./canvas-behavior-pages";

export const tablesList = (page: Page) => page.getByRole("tabpanel", { name: "Tables" });

export const canvasRow = (page: Page, tableId: string, columnId: string) =>
  card(page, tableId).locator(`[data-column-row="${columnId}"]`);

export const checkBadge = (page: Page, tableId: string, columnId: string) =>
  canvasRow(page, tableId, columnId).locator("[data-check-badge]");

export const attributesToggle = (page: Page, columnId: string) =>
  page.locator(`[data-column-attributes-toggle="${columnId}"]`);

export const checkSection = (page: Page, tableName: string) =>
  tablesList(page).getByRole("region", { name: `Checks of ${tableName}` });

/** Opens a column's attributes row, from a double-click on its canvas row. */
export async function openColumnChecks(page: Page, tableId: string, columnName: string) {
  const columnId = `${tableId}.${columnName}`;
  await canvasRow(page, tableId, columnId).dblclick();
  await attributesToggle(page, columnId).click();
  const attributesRow = page.getByRole("group", { name: `Attributes of ${columnName}` });
  await expect(
    attributesRow.getByRole("button", { name: `Add check to ${columnName}` }),
  ).toBeVisible();
  return attributesRow;
}

/** The fields of a check already made, by its place, and of the new one. */
export const expressionField = (scope: Locator, ownerName: string, position?: number) =>
  scope.getByRole("textbox", {
    name: `${position ? `Check ${position}` : "New check"} of ${ownerName}: expression`,
  });
export const nameField = (scope: Locator, ownerName: string, position?: number) =>
  scope.getByRole("textbox", {
    name: `${position ? `Check ${position}` : "New check"} of ${ownerName}: name`,
  });

/** Types a new check in the draft that is open and adds it with Enter. */
export async function enterCheck(
  scope: Locator,
  ownerName: string,
  position: number,
  expression: string,
  checkName?: string,
) {
  await expect(expressionField(scope, ownerName)).toBeFocused();
  await expressionField(scope, ownerName).fill(expression);
  if (checkName) {
    await nameField(scope, ownerName).fill(checkName);
    await nameField(scope, ownerName).press("Enter");
  } else {
    await expressionField(scope, ownerName).press("Enter");
  }
  await expect(expressionField(scope, ownerName, position)).toHaveValue(expression);
  await expect(expressionField(scope, ownerName)).toHaveCount(0);
}

/** Opens the new check of the table open in the Tables list, from its `...` menu. */
export async function openTableCheckDraft(page: Page, tableName: string) {
  await tablesList(page)
    .getByRole("button", { name: `More actions for ${tableName}`, exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Add check" }).click();
  await expect(expressionField(checkSection(page, tableName), tableName)).toBeFocused();
}
