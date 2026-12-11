import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { minutesAgo, readSavedDocumentText, saveDiagramsInBrowser } from "./browser-storage";

const emptyListText = "No diagrams in this browser yet";

/** Opens the list on an empty browser storage, then saves the diagrams and reloads. */
async function openListWithDiagrams(
  page: Page,
  diagrams: Parameters<typeof saveDiagramsInBrowser>[1],
) {
  await page.goto(`${basePath}/`);
  await expect(page.getByText(emptyListText)).toBeVisible();
  await saveDiagramsInBrowser(page, diagrams);
  await page.reload();
}

function savedDiagramList(page: Page) {
  return page.getByRole("list", { name: "Your diagrams" });
}

test.describe("diagram list", () => {
  test("PG-08.2 shows every saved diagram with name, dialect, table count and last saved time, the most recently saved first", async ({
    page,
  }) => {
    await openListWithDiagrams(page, [
      {
        id: "old",
        name: "Inventory",
        dialect: "mysql",
        tableCount: 1,
        savedAt: minutesAgo(3 * 60),
      },
      { id: "new", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
      { id: "mid", name: "Billing", dialect: "sqlite", tableCount: 12, savedAt: minutesAgo(45) },
    ]);

    const cards = savedDiagramList(page).getByRole("article");
    await expect(cards).toHaveCount(3);
    await expect(cards.getByRole("heading")).toHaveText(["Blog", "Billing", "Inventory"]);
    await expect(cards.nth(0)).toContainText("PostgreSQL");
    await expect(cards.nth(0)).toContainText("3 tables · saved 5 minutes ago");
    await expect(cards.nth(1)).toContainText("SQLite");
    await expect(cards.nth(1)).toContainText("12 tables · saved 45 minutes ago");
    await expect(cards.nth(2)).toContainText("MySQL");
    await expect(cards.nth(2)).toContainText("1 table · saved 3 hours ago");

    await cards.getByRole("link", { name: "Billing" }).click();
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/mid$`));
  });

  test("PG-08.2 renaming a diagram from the list changes its name in storage, also after a reload", async ({
    page,
  }) => {
    await openListWithDiagrams(page, [
      { id: "blog", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
    ]);

    await page.getByRole("button", { name: "Actions for Blog" }).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    const dialog = page.getByRole("dialog", { name: "Rename diagram" });
    const nameField = dialog.getByRole("textbox", { name: "Name" });
    await expect(nameField).toHaveValue("Blog");
    await nameField.fill("Company blog");
    await nameField.press("Enter");

    await expect(dialog).toBeHidden();
    const list = savedDiagramList(page);
    await expect(list.getByRole("heading")).toHaveText(["Company blog"]);
    await page.reload();
    await expect(list.getByRole("heading")).toHaveText(["Company blog"]);
    const documentText = await readSavedDocumentText(page, "blog");
    expect(JSON.parse(documentText ?? "{}").name).toBe("Company blog");
  });

  test("PG-08.2 deleting a diagram asks for confirmation first", async ({ page }) => {
    await openListWithDiagrams(page, [
      { id: "blog", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
      { id: "shop", name: "Shop", dialect: "mysql", tableCount: 6, savedAt: minutesAgo(10) },
    ]);
    const list = savedDiagramList(page);

    await page.getByRole("button", { name: "Actions for Blog" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const confirmation = page.getByRole("dialog", { name: 'Delete "Blog"?' });
    await expect(confirmation).toContainText("This cannot be undone");
    await confirmation.getByRole("button", { name: "Cancel" }).click();
    await expect(confirmation).toBeHidden();
    await expect(list.getByRole("heading")).toHaveText(["Blog", "Shop"]);

    await page.getByRole("button", { name: "Actions for Blog" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await confirmation.getByRole("button", { name: "Delete" }).click();
    await expect(list.getByRole("heading")).toHaveText(["Shop"]);
    await page.reload();
    await expect(list.getByRole("heading")).toHaveText(["Shop"]);
    expect(await readSavedDocumentText(page, "blog")).toBeNull();
  });

  test("an empty browser shows that no diagram is saved yet, and the design previews", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    await expect(page.getByText(emptyListText)).toBeVisible();
    const previews = page.getByRole("list", { name: "Design previews" });
    await expect(page.getByRole("heading", { name: "Design previews" })).toBeVisible();
    await expect(
      page.getByText(
        "Demos of the full editor as it is being designed, with sample data. They show features that are not built yet",
      ),
    ).toBeVisible();
    // Every demo card says it is a preview.
    const cards = previews.getByRole("link");
    await expect(cards).toHaveCount(2);
    await expect(previews.getByTestId("design-preview-badge")).toHaveCount(2);
    await expect(previews.getByTestId("design-preview-badge").first()).toHaveText("Preview");
    await previews.getByRole("link", { name: /Online shop/ }).click();
    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  });

  test("TH-04.4 axe finds no accessibility violations on a filled list and its dialogs, in light and dark", async ({
    page,
  }) => {
    await openListWithDiagrams(page, [
      { id: "blog", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
    ]);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(savedDiagramList(page).getByRole("article")).toHaveCount(1);
      await expect(page.getByRole("menu")).toHaveCount(0);
      const listResults = await new AxeBuilder({ page }).analyze();
      expect(listResults.violations, JSON.stringify(listResults.violations, null, 2)).toEqual([]);

      await page.getByRole("button", { name: "Actions for Blog" }).click();
      await page.getByRole("menuitem", { name: "Rename" }).click();
      const dialog = page.getByRole("dialog", { name: "Rename diagram" });
      await expect(dialog).toBeVisible();
      // The actions menu has to be gone, not just closing, or axe sees it outside a landmark.
      await expect(page.locator("[data-bits-floating-content-wrapper]")).toHaveCount(0);
      const dialogResults = await new AxeBuilder({ page }).analyze();
      expect(dialogResults.violations, JSON.stringify(dialogResults.violations, null, 2)).toEqual(
        [],
      );
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    }
  });

  test("a browser that blocks storage says so on the list", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", { value: undefined, configurable: true });
    });
    await page.goto(`${basePath}/`);
    const problem = page.getByTestId("storage-problem");
    await expect(problem).toContainText("Your saved diagrams cannot be shown");
    await expect(problem).toContainText("does not let DBTableSketch store anything");
  });
});
