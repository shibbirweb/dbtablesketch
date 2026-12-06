import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { fakeFolderWindow, folderWindowOpenCount } from "./folder-window";

// The linked folder and file on the design preview (PG-09.8, D9 and D10 of the saving plan):
// Save as > This device asks for a folder, the top bar shows the folder and file name, the File
// menu heading names them, and a name already in the folder asks Replace or Cancel. The preview
// pretends to save: nothing is written. Part 7 runs these steps on both pages.

/** Opens the editor and waits for the canvas, so window shortcuts are listened to. */
async function openEditor(page: Page, query = "") {
  await page.goto(`${basePath}/d/online-shop${query}`);
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
}

const saveAsDialog = (page: Page) => page.getByRole("dialog", { name: "Save as" });
const replaceDialog = (page: Page, fileName: string) =>
  page.getByRole("dialog", { name: `Replace ${fileName}?` });
const saveStatus = (page: Page) => page.getByTestId("saved-state");
const linkedFileBadge = (page: Page) => page.getByTestId("linked-file");
const fileMenuButton = (page: Page) =>
  page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "File" });

/** Save as with This device (selected first where the folder window exists) and a file name. */
async function saveAsToThisDevice(page: Page, fileName: string) {
  await page.keyboard.press("ControlOrMeta+Shift+s");
  await expect(saveAsDialog(page).getByRole("radio", { name: /^This device/ })).toBeChecked();
  await saveAsDialog(page).getByLabel("File name").fill(fileName);
  await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
}

test.describe("linked folder on the design preview", () => {
  test("PG-09.8 Save as to This device shows the folder and file name in the top bar", async ({
    page,
  }) => {
    await fakeFolderWindow(page, { folderName: "Projects" });
    await openEditor(page);
    await expect(linkedFileBadge(page)).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+Shift+s");
    await expect(saveAsDialog(page)).toContainText(
      "You pick a folder next; Save writes the file there each time",
    );
    await page.keyboard.press("Escape");

    await saveAsToThisDevice(page, "orders");
    await expect(saveAsDialog(page)).toBeHidden();
    expect(await folderWindowOpenCount(page)).toBe(1);
    await expect(page.getByText("Saved to orders.dbts.json", { exact: true })).toBeVisible();

    const badge = linkedFileBadge(page);
    await expect(badge).toHaveText("Projects/orders.dbts.json");
    await expect(badge).toHaveAccessibleName("Linked file: Projects/orders.dbts.json");
    await expect(badge.locator('[data-icon="folder"]')).toBeVisible();
    await expect(badge.locator('[data-icon="file"]')).toHaveCount(0);
    // The badge shows where, so the status leaves the place out.
    await expect(saveStatus(page)).toHaveText("saved now");

    // Keyboard users reach the badge; its tooltip says what Save writes.
    await badge.focus();
    await expect(badge).toHaveAccessibleDescription(
      "Save writes orders.dbts.json in the folder Projects on this computer. Browsers do not show the folder's full path.",
    );
  });

  test("PG-09.8 a file name already in the folder asks Replace or Cancel", async ({ page }) => {
    await fakeFolderWindow(page, {
      folderName: "Projects",
      existingFileNames: ["orders.dbts.json"],
    });
    await openEditor(page);

    await saveAsToThisDevice(page, "orders");
    const question = replaceDialog(page, "orders.dbts.json");
    await expect(question).toContainText(
      "A file with this name is already in Projects. Replacing it writes this diagram over it.",
    );
    await expect(question.getByRole("button")).toContainText(["Cancel", "Replace"]);

    // Cancel goes back to Save as and changes nothing.
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toBeHidden();
    await expect(saveAsDialog(page)).toBeVisible();
    await expect(linkedFileBadge(page)).toHaveCount(0);
    await expect(saveStatus(page)).toHaveText("saved 2 minutes ago · in this browser");

    // Another name is not in the folder: saved without asking.
    await saveAsDialog(page).getByLabel("File name").fill("shop");
    await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
    await expect(replaceDialog(page, "shop.dbts.json")).toHaveCount(0);
    await expect(linkedFileBadge(page)).toHaveText("Projects/shop.dbts.json");

    await saveAsToThisDevice(page, "orders");
    await replaceDialog(page, "orders.dbts.json").getByRole("button", { name: "Replace" }).click();
    await expect(replaceDialog(page, "orders.dbts.json")).toBeHidden();
    await expect(saveAsDialog(page)).toBeHidden();
    await expect(page.getByText("Saved to orders.dbts.json", { exact: true })).toBeVisible();
    await expect(linkedFileBadge(page)).toHaveText("Projects/orders.dbts.json");
  });

  test("PG-09.8 a cancelled folder window leaves Save as open and the diagram as it was", async ({
    page,
  }) => {
    await fakeFolderWindow(page, { folderName: "Projects", isCancelled: true });
    await openEditor(page);
    await saveAsToThisDevice(page, "orders");
    await expect.poll(() => folderWindowOpenCount(page)).toBe(1);
    await expect(saveAsDialog(page)).toBeVisible();
    await expect(linkedFileBadge(page)).toHaveCount(0);
    await expect(saveStatus(page)).toHaveText("saved 2 minutes ago · in this browser");
  });

  test("PG-09.8 the File menu heading names the folder and file", async ({ page }) => {
    await fakeFolderWindow(page, { folderName: "Projects" });
    await openEditor(page);
    await saveAsToThisDevice(page, "orders");
    await expect(linkedFileBadge(page)).toBeVisible();

    await fileMenuButton(page).click();
    await expect(page.locator("[data-linked-file]")).toHaveText(
      "Linked to Projects/orders.dbts.json",
    );
    await page.getByRole("menuitem", { name: "Unlink file" }).click();
    await expect(linkedFileBadge(page)).toHaveCount(0);
    await expect(saveStatus(page)).toHaveText("saved now · in this browser");
  });

  test("PG-09.8 an opened file shows its file name with a file icon", async ({ page }) => {
    await openEditor(page, "?show=opened-file");
    const badge = linkedFileBadge(page);
    await expect(badge).toHaveText("orders.dbts.json");
    await expect(badge.locator('[data-icon="file"]')).toBeVisible();
    await expect(badge.locator('[data-icon="folder"]')).toHaveCount(0);
    await expect(saveStatus(page)).toHaveText("saved 2 minutes ago");

    await badge.focus();
    await expect(badge).toHaveAccessibleDescription(
      "Save writes orders.dbts.json on this computer. Browsers do not show where an opened file is; Save as > This device puts it in a folder you choose.",
    );
    await fileMenuButton(page).click();
    await expect(page.locator("[data-linked-file]")).toHaveText("Linked to orders.dbts.json");
  });

  test("axe finds no accessibility violations in the linked file badge and the Replace question in light and dark", async ({
    page,
  }) => {
    await fakeFolderWindow(page, {
      folderName: "Projects",
      existingFileNames: ["orders.dbts.json"],
    });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await openEditor(page);

      await saveAsToThisDevice(page, "orders");
      await expect(replaceDialog(page, "orders.dbts.json")).toBeVisible();
      const replaceResults = await new AxeBuilder({ page })
        .include("[data-replace-file-dialog]")
        .analyze();
      expect(replaceResults.violations).toEqual([]);
      await replaceDialog(page, "orders.dbts.json")
        .getByRole("button", { name: "Replace" })
        .click();

      await expect(linkedFileBadge(page)).toBeVisible();
      // Focused, so its tooltip is open and checked too.
      await linkedFileBadge(page).focus();
      await expect(page.locator('[data-slot="tooltip-content"]')).toBeVisible();
      const badgeResults = await new AxeBuilder({ page })
        .include('[data-testid="linked-file"]')
        .include('[data-slot="tooltip-content"]')
        .analyze();
      expect(badgeResults.violations).toEqual([]);
    }
  });
});
