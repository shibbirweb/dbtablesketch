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

export type ImportStepName = "Source" | "Options" | "Review";

export const nextButton = (dialog: Locator) =>
  dialog.getByRole("button", { name: "Next", exact: true });

export const backButton = (dialog: Locator) =>
  dialog.getByRole("button", { name: "Back", exact: true });

/** The Source step's text field. */
export const pasteField = (dialog: Locator) =>
  dialog.getByLabel("SQL, DBML, schema.rb or diagram file");

/** The step the indicator marks as the open one. */
export const openStep = (dialog: Locator) =>
  dialog.getByRole("list", { name: "Steps" }).locator('[aria-current="step"]');

export async function expectStep(dialog: Locator, stepName: ImportStepName) {
  await expect(openStep(dialog)).toHaveCount(1);
  await expect(openStep(dialog)).toContainText(stepName);
}

/** Pastes the text on the Source step and chooses Next, whatever comes of it. */
export async function pasteAndGoNext(dialog: Locator, text: string) {
  await pasteField(dialog).fill(text);
  await nextButton(dialog).click();
}

/** Chooses a file on the Source step and waits until its name shows; Next reads it. */
export async function chooseUploadedFile(
  page: Page,
  dialog: Locator,
  file: { name: string; content: string | Buffer },
) {
  await dialog.getByText("Upload a file", { exact: true }).click();
  const fileChooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choose file" }).click();
  await (
    await fileChooser
  ).setFiles({
    name: file.name,
    mimeType: "application/octet-stream",
    buffer: Buffer.from(file.content),
  });
  await expect(dialog.locator("[data-import-file-name]")).toHaveText(file.name);
}

/** Goes on from Options, once the input is read, to the counts and the log on Review. */
export async function showReview(dialog: Locator) {
  await expect(openStep(dialog)).toContainText(/Options|Review/);
  if (((await openStep(dialog).textContent()) ?? "").includes("Options")) {
    await nextButton(dialog).click();
  }
  await expectStep(dialog, "Review");
  await expect(dialog.locator("[data-import-counts]")).toBeVisible();
}

/** Goes back from Review to the format, the dialect and the name clashes. */
export async function backToOptions(dialog: Locator) {
  await backButton(dialog).click();
  await expectStep(dialog, "Options");
}

/** Opens the import dialog with Mod+I, pastes the text and chooses Next, whatever comes of it. */
export async function choosePastedText(page: Page, text: string) {
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(page);
  await expect(dialog).toBeVisible();
  await pasteAndGoNext(dialog, text);
  return dialog;
}

/** Opens the import dialog with Mod+I and reads the pasted SQL, which opens Options. */
export async function readPastedSql(page: Page, sql: string) {
  const dialog = await choosePastedText(page, sql);
  await expectStep(dialog, "Options");
  return dialog;
}

/** Opens the import dialog with Mod+I and reads an uploaded file, which opens Options. */
export async function readUploadedFile(page: Page, file: { name: string; text: string }) {
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(page);
  await expect(dialog).toBeVisible();
  await chooseUploadedFile(page, dialog, { name: file.name, content: file.text });
  await nextButton(dialog).click();
  await expectStep(dialog, "Options");
  return dialog;
}

/** Imports what the dialog has read, from Options or Review. */
export async function importReading(dialog: Locator) {
  await showReview(dialog);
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
