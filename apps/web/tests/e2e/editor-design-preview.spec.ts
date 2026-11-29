import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

// The editor's design preview on sample data: the layout, panels, menus and theme choice. The
// acceptance tests for NV-01, NV-02, NV-05 and TH-01 come with the real editor in Phase 1.
test.describe("editor design preview", () => {
  test("a diagram on the list opens in the editor with its tables", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await page.getByRole("link", { name: /Online shop/ }).click();
    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
    await expect(page.locator("[data-table-node]")).toHaveCount(6);
    await expect(
      page.getByRole("button", { name: "Table users, 5 columns, 1 relationship" }),
    ).toBeVisible();
  });

  test("clicking a table in the Tables panel selects it and the Inspector shows it", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tablesPanel = page.getByRole("tabpanel", { name: "Tables" });
    await tablesPanel.getByRole("button", { name: /^products/ }).click();
    await expect(page.locator('[data-table-node="products"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.getByRole("tab", { name: "Inspector" }).click();
    const inspector = page.getByRole("tabpanel", { name: "Inspector" });
    await expect(inspector.getByRole("heading", { name: "products" })).toBeVisible();
    await expect(
      inspector.getByRole("textbox", { name: "Name of column category_id" }),
    ).toHaveValue("category_id");
  });

  test("the left panel toggles with Ctrl+Shift+\\ and stays closed after a reload", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tabs = page.getByRole("tablist", { name: "Left panel" });
    await expect(tabs).toBeVisible();
    await page.keyboard.press("Control+Shift+Backslash");
    await expect(tabs).toBeHidden();
    await page.reload();
    await expect(page.getByTestId("editor-title")).toBeVisible();
    await expect(tabs).toBeHidden();
  });

  test("menus show shortcuts and disable what is not available", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const undo = page.getByRole("menuitem", { name: /Undo/ });
    await expect(undo).toHaveAttribute("aria-disabled", "true");
    await expect(undo).toContainText(/Ctrl\+Z|⌘Z/);
    await expect(page.getByRole("menuitem", { name: /Delete/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  test("View > Theme switches to dark and the choice is remembered", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(`${basePath}/d/online-shop`);
    const html = page.locator("html");
    await expect(html).not.toHaveClass(/dark/);
    await page.getByRole("button", { name: "View", exact: true }).click();
    await page.getByRole("menuitem", { name: "Theme" }).click();
    await page.getByRole("menuitemradio", { name: "Dark" }).click();
    await expect(html).toHaveClass(/dark/);
    await page.reload();
    await expect(html).toHaveClass(/dark/);
  });

  test("on a phone the canvas fills the screen and the panels open over it", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await page.goto(`${basePath}/d/online-shop`);
    const tabs = page.getByRole("tablist", { name: "Left panel" });
    await expect(tabs).toBeHidden();
    await page.getByRole("button", { name: "Toggle the left panel" }).click();
    await expect(tabs).toBeVisible();
    const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(pageWidth).toBeLessThanOrEqual(360);
  });
});
