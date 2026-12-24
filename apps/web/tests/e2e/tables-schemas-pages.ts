// Schemas in the Inspector (DB-09), shared by the behavior tests (tables-schemas.spec.ts) and the
// pixel comparisons (design-parity-schemas.spec.ts): the same steps on both pages.
import { expect, type Page } from "@playwright/test";

import { card } from "./canvas-behavior-pages";
import { tablesList } from "./columns-checks-pages";

export const schemaField = (page: Page) => page.locator("[data-schema-field]");
export const schemaChoice = (page: Page) =>
  schemaField(page).getByRole("combobox", { name: "Schema" });
export const schemaNameField = (page: Page) => schemaField(page).getByRole("textbox");
export const schemaButton = (page: Page, name: string) =>
  schemaField(page).getByRole("button", { name, exact: true });

/** The schema before a table's name on the canvas. */
export const canvasPrefix = (page: Page, tableId: string) =>
  card(page, tableId).locator("[data-schema-prefix]");

export const tableListItem = (page: Page, tableId: string) =>
  tablesList(page).locator(`[data-table-item="${tableId}"]`);

/** The name of the schema the field shows as chosen. */
export const chosenSchema = (page: Page) => schemaChoice(page).locator("option:checked");

export async function showInspector(page: Page) {
  await page.getByRole("tab", { name: "Inspector" }).click();
  await expect(schemaChoice(page)).toBeVisible();
}

/** Adds a schema for the selected tables with New schema and Enter. */
export async function addSchema(page: Page, schemaName: string) {
  await schemaButton(page, "New schema").click();
  await expect(schemaNameField(page)).toBeFocused();
  await schemaNameField(page).fill(schemaName);
  await schemaNameField(page).press("Enter");
  await expect(chosenSchema(page)).toHaveText(schemaName);
  await expect(schemaNameField(page)).toHaveCount(0);
}
