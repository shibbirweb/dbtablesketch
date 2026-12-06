// Opening the app without a diagram link reopens the diagram open last (PG-08.9, D13 of the saving
// plan). Every test turns the reopening on; the other spec files keep it off.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { minutesAgo, saveDiagramsInBrowser } from "./browser-storage";
import { chooseFileMenuItem } from "./diagram-files";
import { reopenLastDiagramStorageState } from "./first-visit-answered";

test.use({ storageState: reopenLastDiagramStorageState(appOrigin) });

const savedDiagrams = [
  { id: "blog", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
  { id: "shop", name: "Shop", dialect: "mysql", tableCount: 6, savedAt: minutesAgo(10) },
] as const;

const savedDiagramList = (page: Page) => page.getByRole("list", { name: "Your diagrams" });

/** Saves the diagrams, then opens one, so the app remembers it. */
async function openDiagramFromList(page: Page, diagramName: string) {
  await page.goto(`${basePath}/`);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDiagramsInBrowser(page, [...savedDiagrams]);
  await page.reload();
  await savedDiagramList(page).getByRole("link", { name: diagramName }).click();
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
}

test.describe("reopen the last diagram", () => {
  test("PG-08.9 opening the app without a diagram link reopens the diagram open last", async ({
    page,
  }) => {
    await openDiagramFromList(page, "Shop");

    await page.goto(`${basePath}/`);

    await expect(page).toHaveURL(new RegExp(`${basePath}/d/shop$`));
    await expect(page.getByTestId("editor-title")).toHaveText("Shop");
  });

  test("PG-08.9 the logo and File > Close still go to the diagram list", async ({ page }) => {
    await openDiagramFromList(page, "Shop");

    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
    await expect(savedDiagramList(page)).toBeVisible();

    await savedDiagramList(page).getByRole("link", { name: "Blog" }).click();
    await expect(page.getByTestId("editor-title")).toHaveText("Blog");
    await expect(page.getByTestId("saved-state")).toBeVisible();
    await chooseFileMenuItem(page, "Close");
    await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
    await expect(savedDiagramList(page)).toBeVisible();
  });

  test("PG-08.9 a deleted diagram is not reopened and the list shows", async ({ page }) => {
    await openDiagramFromList(page, "Shop");
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await page.getByRole("button", { name: "Actions for Shop" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page
      .getByRole("dialog", { name: 'Delete "Shop"?' })
      .getByRole("button", { name: "Delete" })
      .click();
    await expect(savedDiagramList(page).getByRole("heading")).toHaveText(["Blog"]);

    await page.goto(`${basePath}/`);

    await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
    await expect(savedDiagramList(page).getByRole("heading")).toHaveText(["Blog"]);
  });

  test("PG-08.9 a diagram link opens that diagram, not the last one", async ({ page }) => {
    await openDiagramFromList(page, "Shop");

    await page.goto(`${basePath}/d/blog`);

    await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  });
});
