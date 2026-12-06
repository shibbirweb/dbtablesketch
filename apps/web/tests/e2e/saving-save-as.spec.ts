// File > Save as and the clickable save status (PG-11.1 to PG-11.3, D4, D8 and D9 of the saving
// plan), with the same steps on the design preview and the real editor. The preview pretends to
// save; the real editor writes browser storage, the file in the chosen folder, or a download.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { minutesAgo, readSavedDocumentText, saveDiagramsInBrowser } from "./browser-storage";
import { sides, type Side } from "./canvas-behavior-pages";
import { putDeviceFile, readDeviceFile, useDeviceFiles } from "./device-files";
import { saveAsDialog, shopSqlFile, withoutFileSystemAccess } from "./diagram-files";

/** The real editor's diagram, named like the preview's sample and saved in this browser. */
const savedShopId = "saved-online-shop";

/**
 * Opens the editor and waits for the canvas, so window shortcuts are listened to. The real
 * editor's diagram was saved in this browser 2 minutes ago, as the preview's sample pretends.
 */
async function openEditor(page: Page, side: Side) {
  if (side === "preview") {
    await page.goto(`${basePath}/d/online-shop`);
  } else {
    await page.goto(`${basePath}/`);
    // The list has opened the browser database once it shows what is saved.
    await expect(
      page
        .getByText("No diagrams in this browser yet")
        .or(page.getByRole("list", { name: "Your diagrams" })),
    ).toBeVisible();
    await saveDiagramsInBrowser(page, [
      {
        id: savedShopId,
        name: "Online shop",
        dialect: "postgresql",
        tableCount: 2,
        savedAt: minutesAgo(2),
      },
    ]);
    await page.goto(`${basePath}/d/${savedShopId}`);
    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  }
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
}

const saveStatus = (page: Page) => page.getByTestId("saved-state");
const fileMenuButton = (page: Page) =>
  page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "File" });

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

for (const side of sides) {
  test.describe(`Save as on the ${side} page`, () => {
    test(`PG-11.1 File > Save as and Mod+Shift+S open the Save as dialog with the diagram's name (${side})`, async ({
      page,
    }) => {
      await openEditor(page, side);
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
      // Save as replaces Save to file.
      await page.keyboard.press("Escape");
      await fileMenuButton(page).click();
      await expect(page.getByRole("menuitem", { name: /^Save as/ })).toBeVisible();
      await expect(page.getByRole("menuitem", { name: /^Save to file/ })).toHaveCount(0);
    });

    test(`PG-11.1 without the File System Access API Download replaces This device (${side})`, async ({
      page,
    }) => {
      await withoutFileSystemAccess(page);
      await openEditor(page, side);
      await page.keyboard.press("ControlOrMeta+Shift+s");
      await expect(saveAsDialog(page)).toBeVisible();
      await expect(placeChoice(page, "This device")).toHaveCount(0);
      await expect(placeChoice(page, "Browser")).toBeChecked();
      await expect(placeChoice(page, "Download")).toBeVisible();
      await choosePlace(page, "Download");
      await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
      await expect(saveAsDialog(page)).toBeHidden();
      await expect(
        page.getByText("Downloaded Online shop.dbts.json", { exact: true }),
      ).toBeVisible();
      await expect(saveStatus(page)).toHaveText("saved now · in this browser and downloaded");
    });

    test(`PG-11.2 the place used last is selected the next time (${side})`, async ({ page }) => {
      // The folder window answers a "Projects" folder on this device (D9).
      await useDeviceFiles(page);
      await openEditor(page, side);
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
      await expect(placeChoice(page, "This device")).toBeChecked();
      await choosePlace(page, "Browser");
      await dialog.getByRole("button", { name: "Save", exact: true }).click();
      await expect(saveStatus(page)).toHaveText("saved now · in this browser");
      await expect(page.getByTestId("linked-file")).toHaveCount(0);

      await page.keyboard.press("ControlOrMeta+Shift+s");
      await expect(placeChoice(page, "Browser")).toBeChecked();
    });

    test(`PG-11.3 an edit shows unsaved changes and a click on the status saves (${side})`, async ({
      page,
    }) => {
      await openEditor(page, side);
      await expect(saveStatus(page)).toHaveText("saved 2 minutes ago · in this browser");
      if (side === "preview") {
        // Autosave would save a second after the edit; the real editor gets it with PG-17.
        await fileMenuButton(page).click();
        await page.getByRole("menuitemcheckbox", { name: "Autosave" }).click();
        await page.keyboard.press("Escape");
      }
      await chooseMenuItem(page, "Edit", /^Add table/);
      await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
      await saveStatus(page).click();
      await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
      await expect(saveStatus(page)).toHaveText("saved now · in this browser");
    });

    test(`axe finds no accessibility violations in the Save as dialog in light and dark (${side})`, async ({
      page,
    }) => {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await openEditor(page, side);
        await page.keyboard.press("ControlOrMeta+Shift+s");
        await expect(saveAsDialog(page)).toBeVisible();
        const results = await new AxeBuilder({ page }).include("[data-save-as-dialog]").analyze();
        expect(results.violations).toEqual([]);
      }
    });
  });
}

test.describe("Save as on the real editor", () => {
  test("PG-11.1 Save as to This device writes the file in the chosen folder and shows it in the top bar", async ({
    page,
  }) => {
    await useDeviceFiles(page);
    await openEditor(page, "real");
    await putDeviceFile(page, "Projects/shop.dbts.json", "{}");
    await page.keyboard.press("ControlOrMeta+Shift+s");
    const dialog = saveAsDialog(page);
    await expect(placeChoice(page, "This device")).toBeChecked();
    await dialog.getByLabel("File name").fill("shop");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();

    // The name is already in the folder (D9): Cancel goes back to Save as with nothing written.
    const question = page.getByRole("dialog", { name: "Replace shop.dbts.json?" });
    await expect(question).toBeVisible();
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toBeHidden();
    await expect(dialog).toBeVisible();
    expect(await readDeviceFile(page, "Projects/shop.dbts.json")).toBe("{}");

    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await question.getByRole("button", { name: "Replace" }).click();
    await expect(page.getByText("Saved to Projects/shop.dbts.json", { exact: true })).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId("linked-file")).toHaveText("Projects/shop.dbts.json");
    await expect(saveStatus(page)).toHaveText("saved now");
    const fileText = await readDeviceFile(page, "Projects/shop.dbts.json");
    expect(fileText).toContain('"name": "Online shop"');
    expect(await readSavedDocumentText(page, savedShopId)).toBe(fileText);
  });

  test("PG-11.3 a diagram opened from an SQL file opens Save as on its first Save", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await page.goto(`${basePath}/`);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Open file" }).click();
    await (await chooser).setFiles(shopSqlFile);
    await expect(page.getByTestId("editor-title")).toHaveText("shop");
    await expect(saveStatus(page)).toHaveText("not saved yet");

    // A click on the status asks where, as Save does.
    await saveStatus(page).click();
    await expect(saveAsDialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(saveAsDialog(page)).toBeHidden();

    await page.keyboard.press("ControlOrMeta+s");
    await expect(saveAsDialog(page)).toBeVisible();
    await expect(placeChoice(page, "Browser")).toBeChecked();
    await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
    await expect(saveAsDialog(page)).toBeHidden();
    await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
    await expect(saveStatus(page)).toHaveText("saved now · in this browser");
  });
});
