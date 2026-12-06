import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import type { DiagramSummary } from "../../src/lib/storage/storage-adapter.ts";

import { minutesAgo, saveDiagramsInBrowser } from "./browser-storage";
import { openBlogFromTheList, withoutFileSystemAccess } from "./diagram-files";
import { fakeFolderWindow } from "./folder-window";

// The File menu's open choices, linked file name, Unlink file and Autosave on the design preview
// (PG-09.8, PG-09.10, PG-17.2; D3 and D7 of the saving plan). The preview pretends to save:
// nothing is written. Parts 6, 9 and 10 brought these items to the real editor; the open choices
// run on both pages in saving-open-choices.spec.ts.

const savedDiagrams: DiagramSummary[] = [
  { id: "old", name: "Inventory", dialect: "mysql", tableCount: 1, savedAt: minutesAgo(3 * 60) },
  { id: "new", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
];

/** Opens the editor and waits for the canvas, so window shortcuts are listened to. */
async function openEditor(page: Page) {
  await page.goto(`${basePath}/d/online-shop`);
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
}

/** Saves diagrams in this browser from the diagram list, then opens the preview. */
async function openEditorWithSavedDiagrams(page: Page) {
  await page.goto(`${basePath}/`);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDiagramsInBrowser(page, savedDiagrams);
  await openEditor(page);
}

const fileMenuButton = (page: Page) =>
  page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "File" });
const savedDiagramsDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Open from this browser" });
const openChoiceDialog = (page: Page) => page.getByRole("dialog", { name: "Open in this window?" });
const saveStatus = (page: Page) => page.getByTestId("saved-state");

async function chooseMenuItem(page: Page, menuName: string, itemName: RegExp) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: menuName })
    .click();
  await page.getByRole("menuitem", { name: itemName }).click();
}

/** File > Open > Browser... */
async function openFromBrowser(page: Page) {
  await fileMenuButton(page).click();
  await page.getByRole("menuitem", { name: "Open", exact: true }).click();
  await page.getByRole("menuitem", { name: "Browser..." }).click();
  await expect(savedDiagramsDialog(page)).toBeVisible();
}

/**
 * File > Autosave, a check box item that keeps the menu open, set on or off. The answer is
 * remembered in this browser, so a reopened editor may already have it.
 */
async function setAutosave(page: Page, isOn: boolean) {
  await fileMenuButton(page).click();
  const autosave = page.getByRole("menuitemcheckbox", { name: "Autosave" });
  if ((await autosave.getAttribute("aria-checked")) !== String(isOn)) {
    await autosave.click();
  }
  await expect(autosave).toHaveAttribute("aria-checked", String(isOn));
  await page.keyboard.press("Escape");
}

test.describe("File menu on the design preview", () => {
  test("PG-09.10 File > Open offers This device and Browser", async ({ page }) => {
    await openEditor(page);
    await fileMenuButton(page).click();
    await page.getByRole("menuitem", { name: "Open", exact: true }).click();
    const thisDevice = page.getByRole("menuitem", { name: /^This device\.\.\./ });
    await expect(thisDevice).toBeVisible();
    await expect(thisDevice).toContainText(/(Ctrl\+|⌘)O/);
    await page.getByRole("menuitem", { name: "Browser..." }).click();
    const dialog = savedDiagramsDialog(page);
    await expect(dialog).toContainText("Diagrams saved in this browser");
    await expect(dialog).toContainText("No diagrams are saved in this browser yet.");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
  });

  test("PG-09.10 the real editor's File menu has the Open submenu and Autosave", async ({
    page,
  }) => {
    // Opening from the list with a file input, which Playwright can answer.
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await fileMenuButton(page).click();
    await expect(page.getByRole("menuitem", { name: "Open", exact: true })).toHaveAttribute(
      "aria-haspopup",
      "menu",
    );
    await expect(page.getByRole("menuitemcheckbox", { name: "Autosave" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  test("PG-09.10 Browser lists the diagrams saved in this browser and opens one", async ({
    page,
  }) => {
    await openEditorWithSavedDiagrams(page);
    await openFromBrowser(page);
    const choices = savedDiagramsDialog(page).locator("[data-saved-diagram-choice]");
    await expect(choices).toHaveCount(2);
    await expect(choices.nth(0)).toContainText("Blog");
    await expect(choices.nth(0)).toContainText("PostgreSQL");
    await expect(choices.nth(0)).toContainText("3 tables · saved 5 minutes ago");
    await expect(choices.nth(1)).toContainText("Inventory");
    await expect(choices.nth(1)).toContainText("1 table · saved 3 hours ago");

    await choices.nth(1).click();
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/old$`));
  });

  test("PG-09.10 with unsaved changes opening asks this window or a new window", async ({
    page,
  }) => {
    await openEditorWithSavedDiagrams(page);
    await setAutosave(page, false);
    await chooseMenuItem(page, "Edit", /^Add table/);
    await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");

    // Cancel stays.
    await openFromBrowser(page);
    await savedDiagramsDialog(page).locator('[data-saved-diagram-choice="new"]').click();
    const question = openChoiceDialog(page);
    await expect(question).toContainText('"Online shop" has unsaved changes.');
    await expect(question.getByRole("button")).toContainText([
      "Cancel",
      "Don't save",
      "New window",
      "Save and open",
    ]);
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/online-shop$`));

    // Mod+O asks too.
    await page.keyboard.press("ControlOrMeta+o");
    await expect(question).toBeVisible();
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toBeHidden();

    // New window opens the diagram in another tab and keeps this one.
    await openFromBrowser(page);
    await savedDiagramsDialog(page).locator('[data-saved-diagram-choice="new"]').click();
    const popup = page.waitForEvent("popup");
    await question.getByRole("button", { name: "New window" }).click();
    await expect(await popup).toHaveURL(new RegExp(`${basePath}/d/new$`));
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/online-shop$`));
    await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");

    // Save and open saves first, then opens here.
    await openFromBrowser(page);
    await savedDiagramsDialog(page).locator('[data-saved-diagram-choice="old"]').click();
    await question.getByRole("button", { name: "Save and open" }).click();
    await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/old$`));
  });

  test("PG-09.10 Don't save opens the other diagram in this window", async ({ page }) => {
    await openEditorWithSavedDiagrams(page);
    await setAutosave(page, false);
    await chooseMenuItem(page, "Edit", /^Add table/);
    await openFromBrowser(page);
    await savedDiagramsDialog(page).locator('[data-saved-diagram-choice="new"]').click();
    await openChoiceDialog(page).getByRole("button", { name: "Don't save" }).click();
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/new$`));
  });

  test("PG-09.8 a linked diagram shows its file name in the File menu and Unlink file removes it", async ({
    page,
  }) => {
    await fakeFolderWindow(page, { folderName: "Projects" });
    await openEditor(page);
    await fileMenuButton(page).click();
    await expect(page.locator("[data-linked-file]")).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "Unlink file" })).toBeDisabled();
    await page.keyboard.press("Escape");

    await page.keyboard.press("ControlOrMeta+Shift+s");
    const saveAsDialog = page.getByRole("dialog", { name: "Save as" });
    await saveAsDialog.getByLabel("File name").fill("orders");
    await saveAsDialog.getByLabel("File name").press("Enter");
    await expect(saveStatus(page)).toHaveText("saved now");

    await fileMenuButton(page).click();
    await expect(page.locator("[data-linked-file]")).toHaveText(
      "Linked to Projects/orders.dbts.json",
    );
    await page.getByRole("menuitem", { name: "Unlink file" }).click();
    await expect(
      page.getByText("orders.dbts.json is no longer saved to. The file stays on this device.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(saveStatus(page)).toHaveText("saved now · in this browser");

    await fileMenuButton(page).click();
    await expect(page.locator("[data-linked-file]")).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "Unlink file" })).toBeDisabled();
  });

  test("PG-17.2 File > Autosave shows a check mark and switches off", async ({ page }) => {
    await openEditor(page);
    await fileMenuButton(page).click();
    const autosave = page.getByRole("menuitemcheckbox", { name: "Autosave" });
    await expect(autosave).toHaveAttribute("aria-checked", "true");
    await autosave.click();
    await expect(autosave).toHaveAttribute("aria-checked", "false");
    await page.keyboard.press("Escape");

    // Off: an edit stays unsaved.
    await chooseMenuItem(page, "Edit", /^Add table/);
    await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
    await page.waitForTimeout(1500);
    await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");

    // On: the preview saves a second after the last edit.
    await setAutosave(page, true);
    await chooseMenuItem(page, "Edit", /^Add table/);
    await expect(saveStatus(page)).toHaveText("saved now · in this browser");
  });

  test("axe finds no accessibility violations in the saved diagrams dialog and the open question in light and dark", async ({
    page,
  }) => {
    await openEditorWithSavedDiagrams(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await openEditor(page);
      await setAutosave(page, false);
      await openFromBrowser(page);
      const listResults = await new AxeBuilder({ page })
        .include("[data-saved-diagrams-dialog]")
        .analyze();
      expect(listResults.violations).toEqual([]);
      await savedDiagramsDialog(page).getByRole("button", { name: "Cancel" }).click();

      await chooseMenuItem(page, "Edit", /^Add table/);
      await openFromBrowser(page);
      await savedDiagramsDialog(page).locator('[data-saved-diagram-choice="new"]').click();
      await expect(openChoiceDialog(page)).toBeVisible();
      const questionResults = await new AxeBuilder({ page })
        .include("[data-open-choice-dialog]")
        .analyze();
      expect(questionResults.violations).toEqual([]);
    }
  });
});
