// File > Make a copy (DM-04.1, DM-04.2): the dialog offers a new diagram or another diagram saved
// in this browser, with the name clash choices of import (IM-03: keep both or override). The
// dialog runs on both the design preview and the real editor; what the real editor writes to
// browser storage runs there.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import type { DiagramSummary } from "../../src/lib/storage/storage-adapter.ts";

import { minutesAgo, readSavedDocumentText, saveDiagramsInBrowser } from "./browser-storage";
import { sides, type Side } from "./canvas-behavior-pages";
import { blogFileText } from "./diagram-files";
import { chooseMenuItem, openSavedShopEditor, savedShopId } from "./saving-editor-pages";

// Every saved diagram holds the blog fixture (`users` and `posts`), so each table name clashes.
const savedDiagrams: DiagramSummary[] = [
  { id: "old", name: "Inventory", dialect: "mysql", tableCount: 1, savedAt: minutesAgo(3 * 60) },
  { id: "new", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
];

const blogTableIds = (
  JSON.parse(blogFileText) as { schema: { tables: { id: string }[] } }
).schema.tables.map((table) => table.id);

const makeCopyDialog = (page: Page) => page.getByRole("dialog", { name: "Make a copy" });

/** Saves Inventory and Blog in this browser from the diagram list, then opens the editor. */
async function openEditorWithSavedDiagrams(page: Page, side: Side) {
  await page.goto(`${basePath}/`);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDiagramsInBrowser(page, savedDiagrams);
  await openSavedShopEditor(page, side);
}

/** File > Make a copy, Add to a saved diagram, the diagram and the clash choice, then Make a copy. */
async function addToSavedDiagram(
  page: Page,
  diagramId: string,
  clashChoice: "Keep both" | "Override existing",
) {
  await chooseMenuItem(page, "File", /^Make a copy/);
  const dialog = makeCopyDialog(page);
  await dialog.getByText("Add to a saved diagram", { exact: true }).click();
  await dialog.getByLabel("Diagram", { exact: true }).selectOption(diagramId);
  await dialog.getByText(clashChoice, { exact: true }).click();
  await dialog.getByRole("button", { name: "Make a copy" }).click();
  await expect(dialog).toBeHidden();
}

/** The tables of a diagram saved in this browser, read straight from browser storage. */
async function savedTables(page: Page, diagramId: string): Promise<{ id: string; name: string }[]> {
  const savedText = await readSavedDocumentText(page, diagramId);
  const document = JSON.parse(savedText ?? "{}") as {
    schema?: { tables?: { id: string; name: string }[] };
  };
  return document.schema?.tables ?? [];
}

for (const side of sides) {
  test(`DM-04.2 Make a copy offers a new diagram or a saved one with name clash choices (${side})`, async ({
    page,
  }) => {
    await openEditorWithSavedDiagrams(page, side);
    await chooseMenuItem(page, "File", /^Make a copy/);
    const dialog = makeCopyDialog(page);
    await expect(dialog).toContainText('Copy the tables, groups and notes of "Online shop".');
    await expect(dialog.getByRole("radio", { name: /^A new diagram/ })).toBeChecked();
    await expect(dialog).toContainText("Named Copy of Online shop");
    await expect(dialog.getByLabel("Diagram", { exact: true })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();

    await chooseMenuItem(page, "File", /^Make a copy/);
    await dialog.getByText("Add to a saved diagram", { exact: true }).click();
    const target = dialog.getByLabel("Diagram", { exact: true });
    // The open diagram is never offered as the place to copy into.
    await expect(target.locator("option")).toHaveText(["Blog (3 tables)", "Inventory (1 table)"]);
    await expect(
      dialog.getByRole("heading", { name: "When a table name is already used" }),
    ).toBeVisible();
    await expect(dialog.getByRole("radio", { name: /^Keep both/ })).toBeChecked();
    await expect(dialog.getByRole("radio", { name: /^Override existing/ })).not.toBeChecked();
    await target.selectOption("old");
    await dialog.getByText("Override existing", { exact: true }).click();
    await expect(dialog.getByRole("radio", { name: /^Override existing/ })).toBeChecked();
    await dialog.getByRole("button", { name: "Make a copy" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Added to Inventory", { exact: true })).toBeVisible();
  });
}

test.describe("Make a copy on the real editor", () => {
  test("DM-04.2 Add to a saved diagram puts the tables into it and stays here", async ({
    page,
  }) => {
    await openEditorWithSavedDiagrams(page, "real");
    await addToSavedDiagram(page, "old", "Keep both");

    await expect(page.getByText("Added to Inventory", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/${savedShopId}$`));
    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
    const inventoryTables = await savedTables(page, "old");
    expect(inventoryTables.map((table) => table.name).sort()).toEqual([
      "posts",
      "posts_copy",
      "users",
      "users_copy",
    ]);
    // Inventory's own tables stay as they were.
    for (const tableId of blogTableIds) {
      expect(inventoryTables.some((table) => table.id === tableId)).toBe(true);
    }

    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    const inventoryCard = page
      .getByRole("list", { name: "Your diagrams" })
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name: "Inventory" }) });
    await expect(inventoryCard).toContainText("4 tables");
    // The summary now follows the saved document, whose dialect (the blog fixture's) stays.
    await expect(inventoryCard).toContainText("PostgreSQL");
  });

  test("DM-04.2 Override replaces the saved diagram's table with the same name", async ({
    page,
  }) => {
    await openEditorWithSavedDiagrams(page, "real");
    await addToSavedDiagram(page, "old", "Override existing");

    await expect(page.getByText("Added to Inventory", { exact: true })).toBeVisible();
    const inventoryTables = await savedTables(page, "old");
    expect(inventoryTables.map((table) => table.name).sort()).toEqual(["posts", "users"]);
    // Inventory's tables were replaced by the copied ones, which have new ids.
    for (const tableId of blogTableIds) {
      expect(inventoryTables.some((table) => table.id === tableId)).toBe(false);
    }
  });

  test("DM-04.1 A new diagram still makes a copy and opens it", async ({ page }) => {
    await openEditorWithSavedDiagrams(page, "real");
    await chooseMenuItem(page, "File", /^Make a copy/);
    const dialog = makeCopyDialog(page);
    await expect(dialog.getByRole("radio", { name: /^A new diagram/ })).toBeChecked();
    await dialog.getByRole("button", { name: "Make a copy" }).click();

    await expect(page.getByTestId("editor-title")).toHaveText("Copy of Online shop");
    await expect(page).not.toHaveURL(new RegExp(`/d/${savedShopId}$`));
    await expect(
      page.getByText("Copy made and saved in this browser", { exact: true }),
    ).toBeVisible();
  });
});
