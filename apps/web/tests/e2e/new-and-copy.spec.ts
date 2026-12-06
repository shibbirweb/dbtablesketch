// New diagram from the list (DB-01.1) and File > Make a copy, A new diagram (DM-04.1).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  blogId,
  chooseFileMenuItem,
  openBlogFromTheList,
  withoutFileSystemAccess,
} from "./diagram-files";

test.describe("new diagram", () => {
  test("DB-01.1 a new diagram asks for its dialect, MySQL by default, and the status bar shows it", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    await page.getByRole("button", { name: "New diagram" }).click();
    const dialog = page.getByRole("dialog", { name: "New diagram" });
    await expect(dialog.getByRole("radio", { name: "MySQL" })).toBeChecked();
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);

    await dialog.getByRole("textbox", { name: "Name" }).fill("Shop orders");
    await dialog.getByRole("radio", { name: "PostgreSQL" }).check();
    await dialog.getByRole("button", { name: "Create" }).click();

    await expect(page).toHaveURL(new RegExp(`${basePath}/d/[^/]+$`));
    await expect(page.getByTestId("editor-title")).toHaveText("Shop orders");
    await expect(page.getByTestId("status-bar")).toContainText("PostgreSQL");
    await expect(page.getByTestId("saved-state")).not.toContainText("unsaved changes");

    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    const savedDiagrams = page.getByRole("list", { name: "Your diagrams" });
    await expect(savedDiagrams.getByRole("heading")).toHaveText(["Shop orders"]);
    await expect(savedDiagrams).toContainText("PostgreSQL");
  });

  test("a new diagram keeps MySQL when the dialect is not changed", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await page.getByRole("button", { name: "New diagram" }).click();
    await page
      .getByRole("dialog", { name: "New diagram" })
      .getByRole("button", { name: "Create" })
      .click();
    await expect(page.getByTestId("editor-title")).toHaveText("Untitled diagram");
    await expect(page.getByTestId("status-bar")).toContainText("MySQL");
  });
});

test.describe("make a copy", () => {
  test("DM-04.1 File > Make a copy creates a new local diagram named Copy of ... with new ids, and opens it", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    const tableCount = await page.getByTestId("status-bar").textContent();

    await chooseFileMenuItem(page, "Make a copy");
    const dialog = page.getByRole("dialog", { name: "Make a copy" });
    await expect(dialog.getByRole("radio", { name: /^A new diagram/ })).toBeChecked();
    await dialog.getByRole("button", { name: "Make a copy" }).click();

    await expect(page.getByTestId("editor-title")).toHaveText("Copy of Blog");
    await expect(page).not.toHaveURL(new RegExp(`/d/${blogId}$`));
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/[^/]+$`));
    await expect(page.getByTestId("status-bar")).toHaveText(tableCount ?? "");
    await expect(page.getByTestId("saved-state")).not.toContainText("unsaved changes");

    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await expect(page.getByRole("list", { name: "Your diagrams" }).getByRole("heading")).toHaveText(
      ["Copy of Blog"],
    );
  });

  test("the sample diagram's Make a copy opens the copy dialog and writes nothing", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "File" })
      .click();
    await page.getByRole("menuitem", { name: /^Make a copy/ }).click();
    const dialog = page.getByRole("dialog", { name: "Make a copy" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/online-shop$`));
  });
});
