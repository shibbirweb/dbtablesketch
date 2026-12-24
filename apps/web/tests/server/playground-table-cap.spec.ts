// The playground's optional table cap (PG-02) on the server build against the real binary: every
// way to add a table over it is refused with Save to account, every way to open more tables than it
// opens nothing, and without it nothing is counted.
import type { Page } from "@playwright/test";

import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { generateDiagram, tableNode, waitForCanvas } from "../e2e/canvas-diagrams";
import {
  blogFile,
  blogId,
  openBlogFromTheList,
  saveInBrowser,
  shopSqlFile,
  withoutFileSystemAccess,
} from "../e2e/diagram-files";
import { linkChanges, linkHash, linkSql } from "../e2e/diagram-links-pages";
import {
  expectTablesInStatusBar,
  importButton,
  importReading,
  readPastedSql,
  showReview,
  undoLastChange,
} from "../e2e/import-dialog-pages";
import { createDiagramButton, toolCounts, toolText } from "../e2e/tools-pages";
import { admin, openInstanceSettings, setUpThroughApi, signInPage } from "./account-steps";
import { setPlaygroundTableCap } from "./playground-pages";
import { expect, test } from "./server-fixture";

const capText = (tables: string) =>
  `This instance allows ${tables} per diagram in the playground. Save it to an account to add more.`;
const capMessage = (page: Page, tables = "3 tables") =>
  page.getByText(capText(tables), { exact: true });
/** The message's own button, not the top bar's. */
const saveToAccountInMessage = (page: Page) =>
  page
    .locator("[data-sonner-toast]")
    .filter({ hasText: capText("3 tables") })
    .getByRole("button", { name: "Save to account" });

/** Opens the blog, two tables, in the playground's editor. */
async function openBlog(page: Page): Promise<void> {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, playgroundDiagrams);
  await waitForCanvas(page);
  await expectTablesInStatusBar(page, 2);
}

async function duplicatePosts(page: Page): Promise<void> {
  await tableNode(page, "posts").locator(".table-header").click();
  await page.keyboard.press("ControlOrMeta+d");
}

async function importOneTable(page: Page): Promise<void> {
  const dialog = await readPastedSql(page, "CREATE TABLE coupons (id bigint PRIMARY KEY);");
  await showReview(dialog);
  await importButton(dialog).click();
  await expect(dialog).toBeHidden();
}

/** Each way to add a table, from the page with nothing in focus. */
const waysToAdd: { name: string; add: (page: Page) => Promise<void> }[] = [
  {
    name: "the toolbar",
    add: (page) =>
      page
        .getByRole("toolbar", { name: "Canvas tools" })
        .getByRole("button", { name: "Table", exact: true })
        .click(),
  },
  { name: "the T shortcut", add: (page) => page.locator("body").press("t") },
  {
    name: "paste",
    add: async (page) => {
      await tableNode(page, "posts").locator(".table-header").click();
      await page.keyboard.press("ControlOrMeta+c");
      await page.keyboard.press("ControlOrMeta+v");
    },
  },
  { name: "duplicate", add: duplicatePosts },
  { name: "import", add: importOneTable },
];

for (const { name, add } of waysToAdd) {
  test(`PG-02.2 with a cap of 3, a fourth table from ${name} is refused`, async ({
    page,
    request,
  }) => {
    await setUpThroughApi(request);
    await setPlaygroundTableCap(request, 3);
    await openBlog(page);
    await duplicatePosts(page);
    await expect(tableNode(page, "posts_copy")).toBeVisible();
    await expectTablesInStatusBar(page, 3);
    await expect(capMessage(page)).toHaveCount(0);

    await add(page);
    await expect(capMessage(page)).toBeVisible();
    await expect(saveToAccountInMessage(page)).toBeVisible();
    await expectTablesInStatusBar(page, 3);

    // Nothing was changed: the first undo takes the third table away again.
    await undoLastChange(page);
    await expect(tableNode(page, "posts_copy")).toHaveCount(0);
    await expectTablesInStatusBar(page, 2);
  });
}

test("PG-02.2 PG-02.4 the message's Save to account moves the diagram, which then has no cap", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await setPlaygroundTableCap(request, 3);
  await signInPage(page, admin);
  await openBlog(page);
  await duplicatePosts(page);
  await expectTablesInStatusBar(page, 3);
  await page.locator("body").press("t");

  await saveToAccountInMessage(page).click();
  await expect(page).toHaveURL(`/d/${blogId}`);
  await waitForCanvas(page);
  await expectTablesInStatusBar(page, 3);
  await page.locator("body").press("t");
  await expectTablesInStatusBar(page, 4);
});

for (const file of [blogFile, shopSqlFile]) {
  test(`PG-02.3 the file ${file.name} with more tables than the cap opens nothing`, async ({
    page,
    request,
  }) => {
    await setUpThroughApi(request);
    await setPlaygroundTableCap(request, 1);
    await withoutFileSystemAccess(page);
    await page.goto("/draw");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Open file" }).click();
    await (await chooser).setFiles(file);

    await expect(capMessage(page, "1 table")).toBeVisible();
    await expect(page).toHaveURL(/\/draw$/);
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  });
}

for (const [key, text] of [
  ["ddl", linkSql],
  ["patch", linkChanges],
] as const) {
  test(`PG-02.3 a #${key}= link with more tables than the cap opens nothing`, async ({
    page,
    request,
  }) => {
    await setUpThroughApi(request);
    await setPlaygroundTableCap(request, 1);
    await page.goto(`/draw${linkHash(key, text)}`);

    await expect(page.locator("[data-link-problem]")).toHaveText(capText("1 table"));
    await expect(page).toHaveURL(/\/draw$/);
  });
}

test("PG-02.3 a tools page's text with more tables than the cap makes no diagram", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await setPlaygroundTableCap(request, 1);
  await page.goto("/tools/sql-to-diagram");
  await toolText(page).fill(linkSql);
  await expect(toolCounts(page)).toContainText("2 tables");
  await createDiagramButton(page).click();

  await expect(capMessage(page, "1 table")).toBeVisible();
  await expect(page).toHaveURL(/\/tools\/sql-to-diagram$/);
  await expect(toolText(page)).toHaveValue(linkSql);
});

test("PG-02.3 a diagram already in this browser with more tables opens, and takes no more", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openBlog(page);
  await saveInBrowser(page);
  await setPlaygroundTableCap(request, 1);

  await page.goto(playgroundDiagrams.diagramAddress(blogId));
  await waitForCanvas(page);
  await expectTablesInStatusBar(page, 2);
  await page.locator("body").press("t");
  await expect(capMessage(page, "1 table")).toBeVisible();
  await expectTablesInStatusBar(page, 2);
});

test("PG-02.4 without a cap a diagram of 500 tables opens, adds and imports", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const diagram = generateDiagram(500);
  await withoutFileSystemAccess(page);
  await page.goto("/draw");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (
    await chooser
  ).setFiles({
    name: "large.dbts.json",
    mimeType: "application/json",
    buffer: Buffer.from(diagram.text),
  });
  await expect(page).toHaveURL(playgroundDiagrams.diagramAddress(diagram.id));
  await waitForCanvas(page);
  await expectTablesInStatusBar(page, 500);

  await page.locator("body").press("t");
  await expectTablesInStatusBar(page, 501);
  // The new table's name field has the focus.
  await page.keyboard.press("Enter");
  await importReading(await readPastedSql(page, "CREATE TABLE coupons (id bigint PRIMARY KEY);"));
  await expectTablesInStatusBar(page, 502);
  await expect(page.getByText(/^This instance allows/)).toHaveCount(0);
});

test("PG-02.1 the admin sets the cap on the settings page, and takes it off", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await openInstanceSettings(page);
  const capField = page.getByRole("textbox", { name: "Tables per playground diagram" });
  const saveButton = page.getByRole("button", { name: "Save" });
  const savedNotice = page.getByTestId("settings-saved");
  const capProblem = page.locator('[data-field-error="playground_table_cap"]');
  await expect(capField).toHaveValue("");

  for (const refused of ["many", "0", "10001", "9".repeat(400)]) {
    await capField.fill(refused);
    await saveButton.click();
    await expect(capProblem).toHaveText(
      "Give a whole number from 1 to 10000, or nothing for no limit.",
    );
    await capField.fill("");
  }

  await capField.fill("3");
  await saveButton.click();
  await expect(savedNotice).toHaveText("Settings saved.");
  await expect(capProblem).toHaveCount(0);
  await page.reload();
  await expect(capField).toHaveValue("3");
  expect(await (await request.get("/api/playground")).json()).toEqual({ open: true, table_cap: 3 });

  await capField.fill("");
  await saveButton.click();
  await expect(savedNotice).toHaveText("Settings saved.");
  expect(await (await request.get("/api/playground")).json()).toEqual({
    open: true,
    table_cap: null,
  });
});
