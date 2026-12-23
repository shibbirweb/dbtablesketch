// The steps the import specs share on the design preview and the real editor: the import dialog, and
// what an import changed as the Tables list and the status bar show it, since the real canvas draws
// only what is in view.
import { expect, type Locator, type Page } from "@playwright/test";

import { tableCount } from "./canvas-behavior-pages";

export const importDialog = (page: Page) => page.getByRole("dialog", { name: "Import" });

export const importButton = (dialog: Locator) =>
  dialog.getByRole("button", { name: "Import", exact: true });

const tablesList = (page: Page) => page.getByRole("tabpanel", { name: "Tables" });

/** The Tables list rows whose name starts with this text. */
export const tableRows = (page: Page, namePrefix: string) =>
  tablesList(page).getByRole("button", { name: new RegExp(`^${namePrefix}`) });

/** The canvas card of the table with this name. */
export const tableNamed = (page: Page, tableName: string) =>
  page.locator("[data-table-node]").filter({
    has: page.getByTestId("table-name").getByText(tableName, { exact: true }),
  });

/** One of the counts the status bar shows. */
async function countInStatusBar(page: Page, objectName: "tables" | "relationships") {
  const statusBarText = (await tableCount(page).textContent()) ?? "";
  const count = new RegExp(`(\\d+) ${objectName}`).exec(statusBarText)?.[1];
  expect(count).toBeDefined();
  return Number(count);
}

/** The table count the status bar shows. */
export const tablesInStatusBar = (page: Page): Promise<number> => countInStatusBar(page, "tables");

/** The relationship count the status bar shows. */
export const relationshipsInStatusBar = (page: Page): Promise<number> =>
  countInStatusBar(page, "relationships");

export async function expectTablesInStatusBar(page: Page, count: number) {
  await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${count} tables`));
}

export async function expectRelationshipsInStatusBar(page: Page, count: number) {
  await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${count} relationships`));
}

/** Shows the Tables list in the left panel. */
export async function showTablesList(page: Page) {
  await page.getByRole("tab", { name: "Tables" }).click();
  await expect(tablesList(page)).toBeVisible();
}

/** Opens the import dialog with Mod+I, pastes the text and chooses Read, whatever comes of it. */
export async function choosePastedText(page: Page, text: string) {
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("SQL, DBML, schema.rb or diagram file").fill(text);
  await dialog.getByRole("button", { name: "Read" }).click();
  return dialog;
}

/** Opens the import dialog with Mod+I, pastes the SQL and waits until it is read. */
export async function readPastedSql(page: Page, sql: string) {
  const dialog = await choosePastedText(page, sql);
  await expect(dialog.locator("[data-import-counts]")).toBeVisible();
  return dialog;
}

/** Opens the import dialog with Mod+I, uploads a file and waits until it is read. */
export async function readUploadedFile(page: Page, file: { name: string; text: string }) {
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByText("Upload a file", { exact: true }).click();
  const fileChooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choose file" }).click();
  await (
    await fileChooser
  ).setFiles({
    name: file.name,
    mimeType: "application/json",
    buffer: Buffer.from(file.text),
  });
  await expect(dialog.locator("[data-import-counts]")).toBeVisible();
  return dialog;
}

/** Imports what the dialog has read. */
export async function importReading(dialog: Locator) {
  await importButton(dialog).click();
  await expect(dialog).toBeHidden();
}

/** Undoes the last change with the keyboard, from outside any field. */
export async function undoLastChange(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ControlOrMeta+z");
}

/**
 * Searches the Tables list, so the rows and folders looked for are drawn: the real list draws only
 * the ones near its view.
 */
export async function searchTablesList(page: Page, search: string) {
  await showTablesList(page);
  await tablesList(page).getByRole("searchbox").fill(search);
}

/** A group's folder in the Tables list, named with its table count. */
export const groupFolder = (page: Page, groupName: string, tableTotal: number) =>
  tablesList(page).getByRole("region", {
    name: `Group ${groupName}, ${tableTotal} ${tableTotal === 1 ? "table" : "tables"}`,
    exact: true,
  });
