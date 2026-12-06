// A file from a newer format_version opens read-only with the core's warning in a banner
// (PG-09.4, CR-06.3): editing and saving stay off, viewing, search and export work. A current
// file opens editable without the banner. Only the real editor opens files (D4 of the plan).
import { readFileSync } from "node:fs";

import { expect, test, type Download, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { tableCount } from "./canvas-behavior-pages";
import { withoutFileSystemAccess } from "./diagram-files";

const fixturesFolder = new URL("../../../../packages/file-format/fixtures/", import.meta.url);
const newerBlogFileText = readFileSync(
  new URL("newer/blog-version-6.dbts.json", fixturesFolder),
  "utf8",
);
const currentBlogFileText = readFileSync(new URL("valid/blog.dbts.json", fixturesFolder), "utf8");

const newerFileBanner = (page: Page) =>
  page.getByRole("complementary", { name: "File from a newer version" });

/** Opens a diagram file from the start page's Open file button and waits for its tables. */
async function openDiagramFileText(page: Page, fileText: string): Promise<void> {
  const diagramId = (JSON.parse(fileText) as { id: string }).id;
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (
    await chooser
  ).setFiles({
    name: "blog.dbts.json",
    mimeType: "application/json",
    buffer: Buffer.from(fileText),
  });
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${diagramId}$`));
  await expect(page.locator(".svelte-flow__node[data-id]").first()).toBeVisible();
  await expect(page.getByTestId("drawing-progress")).toHaveCount(0);
}

/** File > Save; the item's name ends with its shortcut. */
const saveMenuItem = (page: Page) => page.getByRole("menuitem", { name: /^Save(?! as)/ });

async function openFileMenu(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
}

test("PG-09.4 a file from a newer format_version opens read-only with a warning", async ({
  page,
}) => {
  await openDiagramFileText(page, newerBlogFileText);

  const banner = newerFileBanner(page);
  await expect(banner).toContainText("newer version of DBTableSketch");
  await expect(banner).toContainText("read-only");
  await expect(page.locator("[data-table-node]")).toHaveCount(2);
  await expect(tableCount(page)).toContainText(/(^|\D)2 tables/);

  await openFileMenu(page);
  await expect(saveMenuItem(page)).toBeDisabled();
  await expect(page.getByRole("menuitem", { name: /^Save as/ })).toBeDisabled();
  await page.keyboard.press("Escape");

  const toolbar = page.getByRole("toolbar", { name: "Canvas tools" });
  await expect(toolbar.getByRole("button", { name: "Table", exact: true })).toBeDisabled();
  await expect(tableCount(page)).toContainText(/(^|\D)2 tables/);
});

test("PG-09.4 a read-only file still searches and exports", async ({ page }) => {
  await openDiagramFileText(page, newerBlogFileText);
  await expect(newerFileBanner(page)).toBeVisible();

  await page.getByRole("tab", { name: "Tables" }).click();
  const list = page.getByTestId("tables-list");
  await page.getByRole("searchbox", { name: "Search tables" }).fill("users");
  await expect(list.getByRole("button", { name: /^users/ })).toBeVisible();
  await expect(list.getByRole("button", { name: /^posts/ })).toHaveCount(0);

  await openFileMenu(page);
  await page.getByRole("menuitem", { name: "Export", exact: true }).click();
  await page.getByRole("menuitem", { name: "PostgreSQL" }).click();
  const exportDialog = page.getByRole("dialog", { name: "Export" });
  await expect(exportDialog).toBeVisible();
  const downloading: Promise<Download> = page.waitForEvent("download");
  await exportDialog.getByRole("button", { name: "Download" }).click();
  const sql = readFileSync(await (await downloading).path(), "utf8");
  expect(sql).toContain("CREATE TABLE");
});

test("PG-09.4 a current file opens editable without the warning", async ({ page }) => {
  await openDiagramFileText(page, currentBlogFileText);

  await expect(newerFileBanner(page)).toHaveCount(0);
  await expect(page.getByTestId("newer-file-banner")).toHaveCount(0);
  await openFileMenu(page);
  await expect(saveMenuItem(page)).toBeEnabled();
});
