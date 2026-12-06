import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { withoutFileSystemAccess } from "./diagram-files";
import { fakeFolderWindow } from "./folder-window";

// File > Save as and the clickable save status on the design preview (PG-11.1 to PG-11.3,
// D3 of the saving plan). The preview pretends to save: nothing is written. The real editor
// gets the same dialog and status in part 7, and these steps then run on both pages.

/** Opens the editor and waits for the canvas, so window shortcuts are listened to. */
async function openEditor(page: Page) {
  await page.goto(`${basePath}/d/online-shop`);
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
}

const saveAsDialog = (page: Page) => page.getByRole("dialog", { name: "Save as" });
const saveStatus = (page: Page) => page.getByTestId("saved-state");

async function chooseMenuItem(page: Page, menuName: string, itemName: RegExp) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: menuName })
    .click();
  await page.getByRole("menuitem", { name: itemName }).click();
}

/** The radio card of a save place, by its label. */
const placeChoice = (page: Page, placeName: string) =>
  saveAsDialog(page).getByRole("radio", { name: new RegExp(`^${placeName}`) });

/** Chooses a save place by clicking its card, as a person would. */
async function choosePlace(page: Page, placeName: string) {
  await saveAsDialog(page).getByText(placeName, { exact: true }).click();
}

test.describe("Save as on the design preview", () => {
  test("PG-11.1 File > Save as and Mod+Shift+S open the Save as dialog with the diagram's name", async ({
    page,
  }) => {
    await openEditor(page);
    await chooseMenuItem(page, "File", /^Save as/);
    const dialog = saveAsDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("File name")).toHaveValue("Online shop");
    await expect(dialog.locator("[data-save-as-extension]")).toHaveText(".dbts.json");
    await expect(dialog.getByLabel("Format")).toContainText("DBTableSketch diagram (.dbts.json)");
    await expect(placeChoice(page, "This device")).toBeChecked();
    await expect(placeChoice(page, "Browser")).not.toBeChecked();
    await expect(placeChoice(page, "Download")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();

    await page.keyboard.press("ControlOrMeta+Shift+s");
    await expect(saveAsDialog(page)).toBeVisible();
    await expect(saveAsDialog(page).getByLabel("File name")).toHaveValue("Online shop");
    // Save as replaces Save to file on the preview.
    await page.keyboard.press("Escape");
    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "File" })
      .click();
    await expect(page.getByRole("menuitem", { name: /^Save to file/ })).toHaveCount(0);
  });

  test("PG-11.1 without the File System Access API Download replaces This device", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openEditor(page);
    await page.keyboard.press("ControlOrMeta+Shift+s");
    await expect(saveAsDialog(page)).toBeVisible();
    await expect(placeChoice(page, "This device")).toHaveCount(0);
    await expect(placeChoice(page, "Browser")).toBeChecked();
    await expect(placeChoice(page, "Download")).toBeVisible();
    await choosePlace(page, "Download");
    await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
    await expect(saveAsDialog(page)).toBeHidden();
    await expect(page.getByText("Downloaded Online shop.dbts.json", { exact: true })).toBeVisible();
    await expect(saveStatus(page)).toHaveText("saved now · in this browser and downloaded");
  });

  test("PG-11.2 the place used last is selected the next time", async ({ page }) => {
    await fakeFolderWindow(page, { folderName: "Projects" });
    await openEditor(page);
    await page.keyboard.press("ControlOrMeta+Shift+s");
    const dialog = saveAsDialog(page);
    await choosePlace(page, "Browser");
    // Browser storage needs no file name.
    await expect(dialog.getByLabel("File name")).toHaveCount(0);
    await choosePlace(page, "This device");
    await dialog.getByLabel("File name").fill("orders");
    await dialog.getByLabel("File name").press("Enter");
    await expect(dialog).toBeHidden();
    await expect(saveStatus(page)).toHaveText("saved now");
    await expect(page.getByTestId("linked-file")).toHaveText("Projects/orders.dbts.json");

    await page.keyboard.press("ControlOrMeta+Shift+s");
    await choosePlace(page, "Browser");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(saveStatus(page)).toHaveText("saved now · in this browser");

    await page.keyboard.press("ControlOrMeta+Shift+s");
    await expect(placeChoice(page, "Browser")).toBeChecked();
  });

  test("PG-11.3 an edit shows unsaved changes and a click on the status saves", async ({
    page,
  }) => {
    await openEditor(page);
    await expect(saveStatus(page)).toHaveText("saved 2 minutes ago · in this browser");
    // Autosave would save a second after the edit.
    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "File" })
      .click();
    await page.getByRole("menuitemcheckbox", { name: "Autosave" }).click();
    await page.keyboard.press("Escape");
    await chooseMenuItem(page, "Edit", /^Add table/);
    await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
    await saveStatus(page).click();
    await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
    await expect(saveStatus(page)).toHaveText("saved now · in this browser");
  });

  test("axe finds no accessibility violations in the Save as dialog in light and dark", async ({
    page,
  }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await openEditor(page);
      await page.keyboard.press("ControlOrMeta+Shift+s");
      await expect(saveAsDialog(page)).toBeVisible();
      const results = await new AxeBuilder({ page }).include("[data-save-as-dialog]").analyze();
      expect(results.violations).toEqual([]);
    }
  });
});
