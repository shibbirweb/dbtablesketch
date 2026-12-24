// Steps of a snapshot link from end to end (PG-07.1, PG-07.4), shared by the static build and a
// server's playground: a diagram is drawn, shared and drawn on, and the copy stays as it was.
import { expect, type Page } from "@playwright/test";

import { tableNode } from "./canvas-diagrams";
import { createEmptyDiagram } from "./diagram-files";
import { drawnTables } from "./version-pages";

/** Draws a table with the Table tool, under this name. */
export async function drawTable(page: Page, tableName: string): Promise<void> {
  await page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeFocused();
  await page.keyboard.type(tableName);
  await page.keyboard.press("Enter");
  await expect(tableNode(page, tableName)).toBeVisible();
}

/** A new diagram named Clinic with one table, patients, open in the editor. */
export async function drawClinic(page: Page, listAddress: string): Promise<void> {
  await createEmptyDiagram(page, { listAddress, diagramName: "Clinic" });
  await drawTable(page, "patients");
}

/** The page's canvas has these tables and no others. */
export async function expectOnlyTables(page: Page, tableNames: string[]): Promise<void> {
  for (const tableName of tableNames) {
    await expect(tableNode(page, tableName)).toBeVisible();
  }
  await expect(drawnTables(page)).toHaveCount(tableNames.length);
}
