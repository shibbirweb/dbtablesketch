// A tour of the Phase 1 features on the real editor with the network gone once the app has loaded
// (PG-10.2, D3 of the offline and deep links plan): editing, undo, saving in this browser, Save as
// Download, opening files, import, export, presenting and the command palette. Every test opens
// its page online, waits for the app's prefetch, blocks the network and checks at the end that no
// request tried to leave.
import { readFileSync } from "node:fs";

import { expect, test, type Download, type Locator, type Page } from "@playwright/test";

import {
  centerOf,
  clickHeader,
  columnRowOnCanvas,
  dragFromColumn,
  openSample,
  tableCount,
} from "./canvas-behavior-pages";
import { openDiagramFile, tableNode } from "./canvas-diagrams";
import { readFixture } from "./design-parity-pages";
import {
  blogFileText,
  blogId,
  downloadWithSaveAs,
  dropFile,
  renameDiagram,
  saveInBrowser,
  shopSqlText,
} from "./diagram-files";
import { goOfflineAfterPrefetch } from "./offline-pages";

// The blog fixture's tables and columns (packages/file-format/fixtures/valid/blog.dbts.json).
const users = "01a2291d-7571-7137-9195-a41b879f8eca";
const usersEmail = "01a2291d-7571-7136-baea-0cf918346611";
const posts = "01a2291d-7571-713b-bbb7-9ca1f3ea590a";
const postsId = "01a2291d-7571-7138-8545-d1215b66fb7f";

const blogTableTotal = (JSON.parse(blogFileText) as { schema: { tables: unknown[] } }).schema.tables
  .length;
const onlineShopTableTotal = readFixture("online-shop").diagram.schema.tables.length;

const canvasTools = (page: Page) => page.getByRole("toolbar", { name: "Canvas tools" });
const relationshipEdges = (page: Page) => page.locator("[data-relationship-edge]");
const noteNodes = (page: Page) => page.locator("[data-note-node]");
const backToList = (page: Page) => page.getByRole("link", { name: "Back to your diagrams" });
const exportDialog = (page: Page) => page.getByRole("dialog", { name: "Export" });

async function expectTablesInStatusBar(page: Page, count: number) {
  await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${count} tables?`));
}

/** Clicks Download in the export dialog and returns the downloaded file's bytes. */
async function downloadExport(page: Page, dialog: Locator): Promise<Buffer> {
  const downloadPromise: Promise<Download> = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  return readFileSync(await download.path());
}

test.describe("offline feature tour", () => {
  test("PG-10.2 offline after load: tables, columns, lines, groups and notes are added and undo takes the last one back", async ({
    page,
  }) => {
    await openDiagramFile(page, { id: blogId, text: blogFileText }, "blog");
    const failedRequestUrls = await goOfflineAfterPrefetch(page);

    // A line from users.email to posts.id, drawn before anything new covers the tables.
    const linesBefore = await relationshipEdges(page).count();
    await dragFromColumn(
      page,
      users,
      usersEmail,
      await centerOf(columnRowOnCanvas(page, posts, postsId)),
    );
    await expect(relationshipEdges(page)).toHaveCount(linesBefore + 1);

    // Group wraps the selected table in a new group, selected.
    await clickHeader(page, users);
    await canvasTools(page).getByRole("button", { name: "Group", exact: true }).click();
    await expect(page.locator("[data-group-header][aria-pressed=true]")).toBeVisible();

    // Add column on users: the new column shows on the canvas.
    await tableNode(page, "users").locator(".table-header").click();
    const usersColumns = page.getByRole("list", { name: "Columns of users" });
    await expect(usersColumns).toBeVisible();
    await usersColumns.locator("..").getByRole("button", { name: "Add column" }).click();
    await expect(page.getByRole("textbox", { name: "Name of column column_3" })).toBeFocused();
    await page.keyboard.type("created_at");
    await page.keyboard.press("Enter");
    await expect(
      tableNode(page, "users").locator("[data-column-row]", {
        has: page.getByText("created_at", { exact: true }),
      }),
    ).toBeVisible();

    // The toolbar's Table adds a table.
    await canvasTools(page).getByRole("button", { name: "Table", exact: true }).click();
    await expectTablesInStatusBar(page, blogTableTotal + 1);

    // The toolbar's Note adds a note, and undo takes it back.
    const notesBefore = await noteNodes(page).count();
    await canvasTools(page).getByRole("button", { name: "Note" }).click();
    await expect(noteNodes(page)).toHaveCount(notesBefore + 1);
    // A new note opens for writing; Escape leaves the text field first.
    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(noteNodes(page)).toHaveCount(notesBefore);
    await expectTablesInStatusBar(page, blogTableTotal + 1);

    expect(failedRequestUrls).toEqual([]);
  });

  test("PG-10.2 offline after load: Save writes to this browser and the diagram opens again from the list", async ({
    page,
  }) => {
    await openSample(page, "real");
    const failedRequestUrls = await goOfflineAfterPrefetch(page);

    await renameDiagram(page, "Offline shop");
    await saveInBrowser(page);
    await backToList(page).click();
    const savedDiagrams = page.getByRole("list", { name: "Your diagrams" });
    await expect(savedDiagrams.getByRole("link", { name: "Offline shop" })).toBeVisible();

    await savedDiagrams.getByRole("link", { name: "Offline shop" }).click();
    await expect(page.getByTestId("editor-title")).toHaveText("Offline shop");
    await expectTablesInStatusBar(page, onlineShopTableTotal);
    await expect(page.locator("[data-table-node]").first()).toBeVisible();

    expect(failedRequestUrls).toEqual([]);
  });

  test("PG-10.2 offline after load: Save as Download and opening a .dbts.json and an .sql file work", async ({
    page,
  }) => {
    await openSample(page, "real");
    const failedRequestUrls = await goOfflineAfterPrefetch(page);

    const downloadedText = await downloadWithSaveAs(page);
    expect(
      (JSON.parse(downloadedText) as { format_version?: unknown }).format_version,
    ).toBeDefined();

    // A file dropped on the open editor goes to the import dialog, so each drop is on the list.
    await backToList(page).click();
    await expect(page.getByRole("button", { name: "Open file" })).toBeVisible();
    await dropFile(page, { name: "blog.dbts.json", text: blogFileText });
    await expect(page.getByTestId("editor-title")).toHaveText("Blog");
    await expectTablesInStatusBar(page, blogTableTotal);

    await backToList(page).click();
    await expect(page.getByRole("button", { name: "Open file" })).toBeVisible();
    await dropFile(page, { name: "shop.sql", text: shopSqlText });
    await expect(page.getByTestId("editor-title")).toHaveText("shop");
    await expectTablesInStatusBar(page, 3);

    expect(failedRequestUrls).toEqual([]);
  });

  test("PG-10.2 offline after load: the import dialog imports pasted SQL", async ({ page }) => {
    await openSample(page, "real");
    const failedRequestUrls = await goOfflineAfterPrefetch(page);

    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.getByRole("menuitem", { name: /^Import/ }).click();
    const dialog = page.getByRole("dialog", { name: "Import" });
    await expect(dialog).toBeVisible();
    await dialog
      .getByLabel("SQL, DBML, schema.rb or diagram file")
      .fill("CREATE TABLE gift_cards (id bigint PRIMARY KEY);");
    await dialog.getByRole("button", { name: "Read" }).click();
    await expect(dialog.locator("[data-import-counts]")).toBeVisible();
    await dialog.getByRole("button", { name: "Import", exact: true }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText("Imported 1 table")).toBeVisible();
    await expectTablesInStatusBar(page, onlineShopTableTotal + 1);

    expect(failedRequestUrls).toEqual([]);
  });

  test("PG-10.2 offline after load: SQL and PNG export download", async ({ page }) => {
    await openSample(page, "real");
    const failedRequestUrls = await goOfflineAfterPrefetch(page);

    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.getByRole("menuitem", { name: "Export", exact: true }).click();
    await page.getByRole("menuitem", { name: "PostgreSQL" }).click();
    await expect(exportDialog(page)).toBeVisible();
    const sql = (await downloadExport(page, exportDialog(page))).toString("utf8");
    expect(sql).toContain("CREATE TABLE");

    await expect(exportDialog(page)).toBeHidden();
    await page.keyboard.press("ControlOrMeta+e");
    await expect(exportDialog(page)).toBeVisible();
    await exportDialog(page).getByText("PNG", { exact: true }).click();
    await expect(exportDialog(page).getByRole("radio", { name: "PNG", exact: true })).toBeChecked();
    const png = await downloadExport(page, exportDialog(page));
    expect(png.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(true);

    expect(failedRequestUrls).toEqual([]);
  });

  test("PG-10.2 offline after load: presenting and the command palette work", async ({ page }) => {
    await openSample(page, "real");
    const failedRequestUrls = await goOfflineAfterPrefetch(page);

    const presentationBar = page.getByRole("toolbar", { name: "Presentation tools" });
    await page.getByRole("button", { name: "Present", exact: true }).click();
    await expect(presentationBar).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(presentationBar).toBeHidden();
    await expect(canvasTools(page)).toBeVisible();

    const palette = page.getByRole("dialog", { name: "Command palette" });
    await page.keyboard.press("ControlOrMeta+k");
    await expect(palette).toBeVisible();
    await expect(
      palette.getByRole("combobox", { name: "Search actions, tables and columns" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(palette).toHaveCount(0);

    expect(failedRequestUrls).toEqual([]);
  });
});
