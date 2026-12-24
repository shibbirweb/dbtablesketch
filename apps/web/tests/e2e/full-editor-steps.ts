// What the editor on browser storage does from end to end (PG-01.2, PG-01.3, PG-06), as steps with
// their checks: the static build and a server's playground run the same ones, so they give the same
// results. Every step starts on a page of its own.
import { readFileSync } from "node:fs";

import { expect, type Page } from "@playwright/test";

import type { BrowserDiagrams } from "./browser-diagrams";
import { hasRecoveryDraft, readSavedDocumentText } from "./browser-storage";
import { centerOf, columnRowOnCanvas, dragFromColumn } from "./canvas-behavior-pages";
import { tableNode, waitForCanvas } from "./canvas-diagrams";
import { readDeviceFile, useDeviceFiles } from "./device-files";
import {
  blogId,
  downloadWithSaveAs,
  openBlogFromTheList,
  renameDiagram,
  saveAsDialog,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import {
  chooseUploadedFile,
  expectRelationshipsInStatusBar,
  expectStep,
  expectTablesInStatusBar,
  importDialog,
  importReading,
  nextButton,
  readPastedSql,
  undoLastChange,
} from "./import-dialog-pages";
import { enterGithubAddress } from "./import-github-pages";
import {
  chooseMenuItem,
  fileMenuButton,
  openSavedShopEditor,
  savedShopId,
  saveStatus,
} from "./saving-editor-pages";

// The blog fixture's tables and columns (packages/file-format/fixtures/valid/blog.dbts.json).
const users = "01a2291d-7571-7137-9195-a41b879f8eca";
const usersEmail = "01a2291d-7571-7136-baea-0cf918346611";
const posts = "01a2291d-7571-713b-bbb7-9ca1f3ea590a";
const postsId = "01a2291d-7571-7138-8545-d1215b66fb7f";

type SavedDiagram = {
  name: string;
  schema: {
    tables: { name: string; columns: { name: string }[] }[];
    relationships: unknown[];
  };
};

async function readSavedDiagram(
  page: Page,
  diagramId: string,
  diagrams: BrowserDiagrams,
): Promise<SavedDiagram> {
  return JSON.parse(
    (await readSavedDocumentText(page, diagramId, diagrams)) ?? "null",
  ) as SavedDiagram;
}

async function openBlog(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, diagrams);
  await waitForCanvas(page);
}

/** Switches File > Autosave, which is on by default (PG-17.2). */
async function switchAutosave(page: Page): Promise<void> {
  await fileMenuButton(page).click();
  await page.getByRole("menuitemcheckbox", { name: "Autosave" }).click();
  await page.keyboard.press("Escape");
}

/** PG-01.2: a relationship, undo and redo, a column, a table and Save. */
export async function drawAndSave(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  await openBlog(page, diagrams);
  await expectRelationshipsInStatusBar(page, 1);
  await dragFromColumn(
    page,
    users,
    usersEmail,
    await centerOf(columnRowOnCanvas(page, posts, postsId)),
  );
  await expectRelationshipsInStatusBar(page, 2);
  await undoLastChange(page);
  await expectRelationshipsInStatusBar(page, 1);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expectRelationshipsInStatusBar(page, 2);

  await tableNode(page, "users").locator(".table-header").click();
  const usersColumns = page.getByRole("list", { name: "Columns of users" });
  await usersColumns.locator("..").getByRole("button", { name: "Add column" }).click();
  await expect(page.getByRole("textbox", { name: "Name of column column_3" })).toBeFocused();
  await page.keyboard.type("created_at");
  await page.keyboard.press("Enter");
  await expect(tableNode(page, "users").locator("[data-column-row]")).toHaveCount(3);

  await page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeFocused();
  await page.keyboard.type("comments");
  await page.keyboard.press("Enter");
  await expect(tableNode(page, "comments")).toBeVisible();

  await saveInBrowser(page);
  await expect(saveStatus(page)).toHaveText("saved now · in this browser");
  const { schema } = await readSavedDiagram(page, blogId, diagrams);
  expect(schema.tables.map((table) => table.name).sort()).toEqual(["comments", "posts", "users"]);
  const savedUsers = schema.tables.find((table) => table.name === "users");
  expect(savedUsers?.columns.map((column) => column.name)).toEqual(["id", "email", "created_at"]);
  expect(schema.relationships).toHaveLength(2);
}

/** PG-01.2: pasted SQL goes into the diagram, and the whole diagram comes out as SQL. */
export async function importAndExportSql(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  await openBlog(page, diagrams);
  const dialog = await readPastedSql(page, "CREATE TABLE gift_cards (id bigint PRIMARY KEY);");
  await importReading(dialog);
  await expect(page.getByText("Imported 1 table")).toBeVisible();
  await expectTablesInStatusBar(page, 3);

  await fileMenuButton(page).click();
  await page.getByRole("menuitem", { name: "Export", exact: true }).click();
  await page.getByRole("menuitem", { name: "PostgreSQL" }).click();
  const exportDialog = page.getByRole("dialog", { name: "Export" });
  const downloading = page.waitForEvent("download");
  await exportDialog.getByRole("button", { name: "Download" }).click();
  const sql = readFileSync(await (await downloading).path(), "utf8");
  for (const tableName of ["users", "posts", "gift_cards"]) {
    expect(sql).toMatch(new RegExp(`CREATE TABLE [^\\s(]*${tableName}`));
  }
}

/** PG-01.3: the first visit asks where new diagrams go. Needs a browser that never answered. */
export async function answerTheFirstVisit(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  await page.goto(diagrams.listAddress);
  const question = page.getByRole("dialog", { name: "Where should new diagrams be saved?" });
  await expect(question).toBeVisible();
  await question.getByText("Browser", { exact: true }).click();
  await question.getByRole("button", { name: "Save choice" }).click();
  await expect(question).toBeHidden();

  await page.getByRole("button", { name: "New diagram" }).click();
  const newDiagram = page.getByRole("dialog", { name: "New diagram" });
  await newDiagram.getByRole("textbox", { name: "Name" }).fill("Shop orders");
  await newDiagram.getByRole("button", { name: "Create" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Shop orders");
  await expect(saveStatus(page)).toHaveText("saved now · in this browser");

  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect(page).toHaveURL(diagrams.listAddress);
  await expect(page.getByRole("list", { name: "Your diagrams" }).getByRole("heading")).toHaveText([
    "Shop orders",
  ]);
  await page.reload();
  await expect(page.getByRole("link", { name: "Shop orders" })).toBeVisible();
  await expect(question).toHaveCount(0);
}

/** PG-01.3: with Autosave off, Save writes the change to this browser. */
export async function saveByHand(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  await openSavedShopEditor(page, "real", diagrams);
  await switchAutosave(page);
  await chooseMenuItem(page, "Edit", /^Add table/);
  await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
  await page.keyboard.press("Escape");
  await saveInBrowser(page);
  await expect(saveStatus(page)).toHaveText("saved now · in this browser");
  expect((await readSavedDiagram(page, savedShopId, diagrams)).schema.tables).toHaveLength(3);
}

/** PG-01.3: Save as writes a file on this device, then only this browser. */
export async function saveAsDeviceAndBrowser(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  // The folder window answers a "Projects" folder on this device.
  await useDeviceFiles(page);
  await openSavedShopEditor(page, "real", diagrams);
  const dialog = saveAsDialog(page);
  await page.keyboard.press("ControlOrMeta+Shift+s");
  await dialog.getByText("This device", { exact: true }).click();
  await dialog.getByLabel("File name").fill("orders");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("linked-file")).toHaveText("Projects/orders.dbts.json");
  await expect(saveStatus(page)).toHaveText("saved now");
  const fileText = await readDeviceFile(page, "Projects/orders.dbts.json");
  expect(fileText).toContain('"name": "Online shop"');
  expect(await readSavedDocumentText(page, savedShopId, diagrams)).toBe(fileText);

  await page.keyboard.press("ControlOrMeta+Shift+s");
  await dialog.getByText("Browser", { exact: true }).click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("linked-file")).toHaveCount(0);
  await expect(saveStatus(page)).toHaveText("saved now · in this browser");
}

/** PG-01.3: without the File System Access API, Save as downloads the file. */
export async function saveAsDownload(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  await withoutFileSystemAccess(page);
  await openSavedShopEditor(page, "real", diagrams);
  const fileText = await downloadWithSaveAs(page);
  expect(fileText).toContain('"name": "Online shop"');
  await expect(saveStatus(page)).toHaveText("saved now · in this browser and downloaded");
  expect(await readSavedDocumentText(page, savedShopId, diagrams)).toBe(fileText);
}

/** PG-01.3: an edit saves itself about a second later. */
export async function autosaveAnEdit(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  await openSavedShopEditor(page, "real", diagrams);
  await expect(saveStatus(page)).toHaveText("saved 2 minutes ago · in this browser");
  await chooseMenuItem(page, "Edit", /^Add table/);
  await expect(saveStatus(page)).toHaveText("saved now · in this browser");
  await expect
    .poll(async () => (await readSavedDiagram(page, savedShopId, diagrams)).schema.tables.length)
    .toBe(3);
}

/** PG-01.3: a change not saved before the page closed is offered back from the list. */
export async function recoverAnUnsavedChange(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  await openSavedShopEditor(page, "real", diagrams);
  await switchAutosave(page);
  await renameDiagram(page, "Company shop");
  await expect.poll(() => hasRecoveryDraft(page, savedShopId, diagrams)).toBe(true);
  const context = page.context();
  await page.close({ runBeforeUnload: false });

  const reopenedPage = await context.newPage();
  await reopenedPage.goto(diagrams.listAddress);
  // The list also has a sample diagram of this name.
  await reopenedPage
    .getByRole("list", { name: "Your diagrams" })
    .getByRole("link", { name: "Online shop" })
    .click();
  await expect(reopenedPage.getByTestId("editor-title")).toHaveText("Online shop");
  const offer = reopenedPage.getByTestId("recovery-offer");
  await offer.getByRole("button", { name: "Restore changes" }).click();
  await expect(offer).toBeHidden();
  await expect(reopenedPage.getByTestId("editor-title")).toHaveText("Company shop");
  await expect(saveStatus(reopenedPage)).toContainText("unsaved changes");
}

/** GitHub's answer for `importFromEverySource`, for `answerGithub`. */
export const githubFilesToImport = {
  "octocat/shop/HEAD/db/structure.sql": "CREATE TABLE invoices (id serial PRIMARY KEY);",
};

/** PG-06: pasted text, an uploaded file and a GitHub repository each add a table to the blog. */
export async function importFromEverySource(page: Page): Promise<void> {
  await importReading(await readPastedSql(page, "CREATE TABLE coupons (id bigint PRIMARY KEY);"));
  await expectTablesInStatusBar(page, 3);

  const dialog = importDialog(page);
  await page.keyboard.press("ControlOrMeta+i");
  await chooseUploadedFile(page, dialog, {
    name: "gift-cards.sql",
    content: "CREATE TABLE gift_cards (id bigint PRIMARY KEY);",
  });
  await nextButton(dialog).click();
  await expectStep(dialog, "Options");
  await importReading(dialog);
  await expectTablesInStatusBar(page, 4);

  await page.keyboard.press("ControlOrMeta+i");
  await enterGithubAddress(dialog, "https://github.com/octocat/shop");
  await expectStep(dialog, "Options");
  await importReading(dialog);
  await expectTablesInStatusBar(page, 5);
}

/** Saves the blog that `importFromEverySource` added to and checks its tables in this browser. */
export async function expectImportedTablesSaved(
  page: Page,
  diagrams: BrowserDiagrams,
): Promise<void> {
  await saveInBrowser(page);
  const { schema } = await readSavedDiagram(page, blogId, diagrams);
  expect(schema.tables.map((table) => table.name).sort()).toEqual([
    "coupons",
    "gift_cards",
    "invoices",
    "posts",
    "users",
  ]);
}
