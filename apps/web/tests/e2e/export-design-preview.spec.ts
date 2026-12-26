import { readFile } from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

/** Opens the editor and waits for the canvas, so window shortcuts are listened to. */
async function openEditor(page: Page) {
  await page.goto(`${basePath}/d/online-shop`);
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
}

// File > Export and the export dialog in the design preview (EX-01, EX-11). The acceptance tests
// for EX-01 and the formats come with the real editor and its core generators in Phase 1.
test.describe("export design preview", () => {
  test("File > Export lists every format by group and opens the dialog on the one picked", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.getByRole("menuitem", { name: "Export", exact: true }).click();

    const exportWithLastFormat = page.getByRole("menuitem", { name: /^Export\.\.\./ });
    await expect(exportWithLastFormat).toContainText(/Ctrl\+E|⌘E/);
    for (const groupName of ["SQL", "Image", "Code", "Docs"]) {
      await expect(page.getByRole("group", { name: groupName })).toBeVisible();
    }
    await expect(page.getByRole("group", { name: "Image" }).getByRole("menuitem")).toHaveText([
      "WebP",
      "PNG",
      "JPG",
      "SVG",
    ]);
    await expect(page.getByRole("group", { name: "SQL" }).getByRole("menuitem")).toHaveCount(5);
    await expect(page.getByRole("group", { name: "Code" }).getByRole("menuitem")).toHaveCount(5);
    await expect(page.getByRole("group", { name: "Docs" }).getByRole("menuitem")).toHaveCount(2);

    await page.getByRole("menuitem", { name: "Laravel Blueprint" }).click();
    const dialog = page.getByRole("dialog", { name: "Export" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("radio", { name: "Laravel Blueprint" })).toBeChecked();
    await expect(dialog.getByRole("radio", { name: "Whole diagram" })).toBeChecked();
    await expect(dialog.locator("[data-export-file-name]")).toHaveText("draft.yaml");
    await expect(dialog.getByRole("button", { name: "Download" })).toBeDisabled();
    await expect(dialog).toContainText("Laravel Blueprint export comes with the editor");
  });

  test("the submenu and the dialog work from the keyboard", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page.getByRole("button", { name: "File", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: "New diagram" })).toBeFocused();
    // Past Open, Switch diagram and Import.
    for (let step = 0; step < 4; step += 1) {
      await page.keyboard.press("ArrowDown");
    }
    await expect(page.getByRole("menuitem", { name: "Export", exact: true })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("menuitem", { name: /^Export\.\.\./ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: "MySQL" })).toBeFocused();
    await page.keyboard.press("Enter");

    const dialog = page.getByRole("dialog", { name: "Export" });
    await expect(dialog.getByRole("radio", { name: "MySQL" })).toBeChecked();
    // Arrow keys move through the formats like any radio group.
    await dialog.getByRole("radio", { name: "MySQL" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(dialog.getByRole("radio", { name: "MariaDB" })).toBeChecked();
    await expect(dialog.locator("[data-export-file-name]")).toHaveText("online-shop-mariadb.sql");
    await expect(dialog.getByRole("checkbox", { name: /Wrap everything/ })).toHaveCount(0);
    await page.keyboard.press("ArrowRight");
    await expect(dialog.getByRole("checkbox", { name: /Wrap everything/ })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("Mod+E opens the dialog on the last format used, and JSON downloads the chosen group", async ({
    page,
  }) => {
    await openEditor(page);
    await page.keyboard.press("ControlOrMeta+e");
    const dialog = page.getByRole("dialog", { name: "Export" });
    await expect(dialog.getByRole("radio", { name: "PostgreSQL" })).toBeChecked();
    await expect(dialog.getByRole("radio", { name: "Selected tables" })).toBeDisabled();
    await dialog.getByText("JSON", { exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await openEditor(page);
    await page.keyboard.press("ControlOrMeta+e");
    await expect(dialog.getByRole("radio", { name: "JSON" })).toBeChecked();
    await dialog.getByText("A group", { exact: true }).click();
    await dialog.getByRole("combobox", { name: "Group to export" }).selectOption("sales");

    const downloadPromise = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "Download" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("online-shop.json");
    const exported = JSON.parse(await readFile(await download.path(), "utf8")) as {
      preview_export: boolean;
      tables: { name: string }[];
      relationships: unknown[];
      groups: { name: string }[];
      notes: unknown[];
    };
    expect(exported.preview_export).toBe(true);
    expect(exported.tables.map((table) => table.name)).toEqual(["orders", "order_items"]);
    expect(exported.groups.map((group) => group.name)).toEqual(["Sales"]);
    expect(exported.relationships).toHaveLength(1);
    expect(exported.notes).toHaveLength(0);
    await expect(dialog).toBeHidden();
  });

  test("image formats show their own options and the estimated size", async ({ page }) => {
    await openEditor(page);
    await page.keyboard.press("ControlOrMeta+e");
    const dialog = page.getByRole("dialog", { name: "Export" });

    await dialog.getByText("WebP", { exact: true }).click();
    await expect(dialog.getByRole("group", { name: "Quality" })).toBeVisible();
    const imageSize = dialog.locator("[data-export-image-size]");
    const standardSize = await imageSize.textContent();
    await dialog.getByText("Large (2x)").click();
    await expect(imageSize).not.toHaveText(standardSize ?? "");

    // PNG is lossless: no quality, but a transparent background.
    await dialog.getByText("PNG", { exact: true }).click();
    await expect(dialog.getByRole("group", { name: "Quality" })).toHaveCount(0);
    const background = dialog.getByRole("group", { name: "Background" });
    await expect(background.getByRole("radio")).toHaveCount(2);
    await expect(background.getByRole("radio", { name: "Transparent" })).toBeAttached();

    await dialog.getByText("SVG", { exact: true }).click();
    await expect(dialog.getByRole("group", { name: "Scale" })).toHaveCount(0);
    await expect(background.getByRole("radio", { name: "White", exact: true })).toBeAttached();
  });

  test("axe finds no accessibility violations in the export dialog in light and dark", async ({
    page,
  }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await openEditor(page);
      await page.keyboard.press("ControlOrMeta+e");
      await expect(page.getByRole("dialog", { name: "Export" })).toBeVisible();
      const results = await new AxeBuilder({ page }).include("[data-export-dialog]").analyze();
      expect(results.violations).toEqual([]);
    }
  });
});
