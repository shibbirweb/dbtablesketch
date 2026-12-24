// Opening the blog fixture and the shop SQL dump in the app, shared by the end-to-end specs.
import { readFileSync } from "node:fs";

import { expect, type Page } from "@playwright/test";

import { staticBuildDiagrams } from "./browser-diagrams";

export const blogFileText = readFileSync(
  new URL("../../../../packages/file-format/fixtures/valid/blog.dbts.json", import.meta.url),
  "utf8",
);
export const blogId = (JSON.parse(blogFileText) as { id: string }).id;
export const blogFile = {
  name: "blog.dbts.json",
  mimeType: "application/json",
  buffer: Buffer.from(blogFileText),
};

/**
 * The MySQL shop dump: three tables, plus an INSERT, a view, a trigger and a procedure the
 * import skips (four warnings).
 */
export const shopSqlText = readFileSync(
  new URL("../../src/lib/core/ts-core/import/sql/fixtures/shop-mysql.sql", import.meta.url),
  "utf8",
);
export const shopSqlFile = {
  name: "shop.sql",
  mimeType: "application/sql",
  buffer: Buffer.from(shopSqlText),
};

/**
 * Firefox and Safari have no File System Access API: Open uses a file input, and Save as offers
 * Download in place of This device (PG-11.1).
 */
export async function withoutFileSystemAccess(page: Page) {
  await page.addInitScript(() => {
    for (const name of ["showOpenFilePicker", "showSaveFilePicker", "showDirectoryPicker"]) {
      Object.defineProperty(window, name, { value: undefined, configurable: true });
    }
  });
}

export async function openBlogFromTheList(page: Page, diagrams = staticBuildDiagrams) {
  await page.goto(diagrams.listAddress);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (await chooser).setFiles(blogFile);
  await expect(page).toHaveURL(diagrams.diagramAddress(blogId));
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
}

/** New diagram on a diagram list: an empty PostgreSQL one, open in the editor; answers its id. */
export async function createEmptyDiagram(
  page: Page,
  { listAddress, diagramName }: { listAddress: string; diagramName: string },
): Promise<string> {
  await page.goto(listAddress);
  await page.getByRole("button", { name: "New diagram" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await dialog.getByRole("textbox", { name: "Name" }).fill(diagramName);
  await dialog.getByRole("radio", { name: "PostgreSQL" }).check();
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/d\/[^/?#]+$/);
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
  return decodeURIComponent(new URL(page.url()).pathname.split("/").at(-1)!);
}

export async function chooseFileMenuItem(page: Page, itemName: string) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: itemName }).click();
}

/** File > Open > This device... (PG-09.10): the file picker, or the open question first. */
export async function openFromThisDevice(page: Page) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: "Open", exact: true }).click();
  await page.getByRole("menuitem", { name: /^This device\.\.\./ }).click();
}

/** Renames the open diagram through File > Diagram settings: a real, unsaved change. */
export async function renameDiagram(page: Page, diagramName: string) {
  await chooseFileMenuItem(page, "Diagram settings");
  const dialog = page.getByRole("dialog", { name: "Diagram settings" });
  const name = dialog.getByRole("textbox", { name: "Name" });
  await name.fill(diagramName);
  // Enter applies without moving the pointer: a click on Apply would leave it over where the
  // next toast shows (bottom center), and a hovered toast never closes by itself.
  await name.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
}

export const saveAsDialog = (page: Page) => page.getByRole("dialog", { name: "Save as" });

/**
 * Save (Mod+S) in this browser. A diagram never saved opens Save as first (PG-11.3), where Browser
 * is chosen.
 */
export async function saveInBrowser(page: Page) {
  await page.keyboard.press("ControlOrMeta+s");
  const savedMessage = page.getByText("Saved in this browser", { exact: true });
  await expect(savedMessage.or(saveAsDialog(page)).first()).toBeVisible();
  if (await saveAsDialog(page).isVisible()) {
    await saveAsDialog(page).getByText("Browser", { exact: true }).click();
    await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
    await expect(saveAsDialog(page)).toBeHidden();
  }
  await expect(savedMessage.first()).toBeVisible();
}

/**
 * File > Save as... with Download, as in Firefox and Safari (open the page with
 * `withoutFileSystemAccess`); returns the downloaded file's text. Download then stays the
 * diagram's save place, kept in the browser too (D4).
 */
export async function downloadWithSaveAs(page: Page): Promise<string> {
  const downloading = page.waitForEvent("download");
  await chooseFileMenuItem(page, "Save as");
  await saveAsDialog(page).getByText("Download", { exact: true }).click();
  await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
  return readFileSync(await (await downloading).path(), "utf8");
}

/**
 * Drops a file on the page the way the browser does, with a DataTransfer holding it; with
 * `isShiftHeld` the drop has Shift held (PG-09.10).
 */
export async function dropFile(
  page: Page,
  file: { name: string; text: string },
  { isShiftHeld = false }: { isShiftHeld?: boolean } = {},
) {
  const dataTransfer = await page.evaluateHandle(({ name, text }) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], name, { type: "application/json" }));
    return transfer;
  }, file);
  // Until the page has started, nothing listens for the drag yet: enter again until it shows.
  await expect(async () => {
    await page.dispatchEvent("body", "dragenter", { dataTransfer });
    await expect(page.getByTestId("file-drop-target")).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.dispatchEvent("body", "dragover", { dataTransfer });
  await page.dispatchEvent("body", "drop", { dataTransfer, shiftKey: isShiftHeld });
}
