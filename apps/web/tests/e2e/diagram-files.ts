// Opening the blog fixture and the shop SQL dump in the app, shared by the end-to-end specs.
import { readFileSync } from "node:fs";

import { expect, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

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

/** Firefox and Safari have no File System Access API: Open uses a file input, Save to file downloads. */
export async function withoutFileSystemAccess(page: Page) {
  await page.addInitScript(() => {
    for (const name of ["showOpenFilePicker", "showSaveFilePicker"]) {
      Object.defineProperty(window, name, { value: undefined, configurable: true });
    }
  });
}

export async function openBlogFromTheList(page: Page) {
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (await chooser).setFiles(blogFile);
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${blogId}$`));
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
}

export async function chooseFileMenuItem(page: Page, itemName: string) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: itemName }).click();
}

/** Renames the open diagram through File > Diagram settings: a real, unsaved change. */
export async function renameDiagram(page: Page, diagramName: string) {
  await chooseFileMenuItem(page, "Diagram settings");
  const dialog = page.getByRole("dialog", { name: "Diagram settings" });
  await dialog.getByRole("textbox", { name: "Name" }).fill(diagramName);
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
}

export async function saveInBrowser(page: Page) {
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByText("Saved in this browser")).toBeVisible();
}

/** Drops a file on the page the way the browser does, with a DataTransfer holding it. */
export async function dropFile(page: Page, file: { name: string; text: string }) {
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
  await page.dispatchEvent("body", "drop", { dataTransfer });
}
