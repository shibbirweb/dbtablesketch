import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import type { DiagramSummary } from "../../src/lib/storage/storage-adapter.ts";

import { minutesAgo, saveDiagramsInBrowser } from "./browser-storage";
import { withoutFileSystemAccess } from "./diagram-files";
import { firstVisitAnswered } from "./first-visit-answered";
import { fakeFolderWindow } from "./folder-window";

// The first-visit question, Preferences, the changed file question and the Make a copy dialog on
// the design preview (PG-11.4, PG-09.7, DM-04.2; D3, D5 and D6 of the saving plan). The preview
// pretends to save: nothing is written. Parts 6, 8 and 12 bring these dialogs to the real editor,
// and these steps then run on both pages.

const savedDiagrams: DiagramSummary[] = [
  { id: "old", name: "Inventory", dialect: "mysql", tableCount: 1, savedAt: minutesAgo(3 * 60) },
  { id: "new", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
];

/** Opens the editor and waits for the canvas, so window shortcuts are listened to. */
async function openEditor(page: Page, query = "") {
  await page.goto(`${basePath}/d/online-shop${query}`);
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
}

/** Saves diagrams in this browser from the diagram list, then opens the preview. */
async function openEditorWithSavedDiagrams(page: Page) {
  await page.goto(`${basePath}/`);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDiagramsInBrowser(page, savedDiagrams);
  await openEditor(page);
}

const firstVisitDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Where should new diagrams be saved?" });
const preferencesDialog = (page: Page) => page.getByRole("dialog", { name: "Preferences" });
const fileChangedDialog = (page: Page) =>
  page.getByRole("dialog", { name: "The file changed on disk" });
const makeCopyDialog = (page: Page) => page.getByRole("dialog", { name: "Make a copy" });
const saveAsDialog = (page: Page) => page.getByRole("dialog", { name: "Save as" });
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

/** The saving answers this browser remembers. */
async function storedPreferences(page: Page): Promise<unknown> {
  const storedText = await page.evaluate(
    (key) => localStorage.getItem(key),
    firstVisitAnswered.name,
  );
  return storedText === null ? null : JSON.parse(storedText);
}

/** Save as to a file on this device, so the pretend diagram is linked (needs `fakeFolderWindow`). */
async function saveAsLinkedFile(page: Page, fileName: string) {
  await page.keyboard.press("ControlOrMeta+Shift+s");
  await saveAsDialog(page).getByLabel("File name").fill(fileName);
  await saveAsDialog(page).getByLabel("File name").press("Enter");
  await expect(saveStatus(page)).toHaveText("saved now");
  await expect(page.getByTestId("linked-file")).toHaveText(`Projects/${fileName}.dbts.json`);
}

test.describe("first visit on the design preview", () => {
  // A browser that never answered.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("PG-11.4 the first visit asks where new diagrams are saved and remembers the answer", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const question = firstVisitDialog(page);
    await expect(question).toBeVisible();
    await expect(question).toContainText("You can change this any time in Preferences.");
    await expect(question.getByRole("radio", { name: /^This device/ })).toBeChecked();
    await expect(question.getByRole("radio", { name: /^Browser/ })).not.toBeChecked();
    await expect(question.getByRole("checkbox", { name: "Don't ask again" })).not.toBeChecked();
    await expect(question.getByRole("button", { name: "Close" })).toHaveCount(0);

    await question.getByText("Browser", { exact: true }).click();
    await question.getByRole("button", { name: "Save choice" }).click();
    await expect(question).toBeHidden();
    expect(await storedPreferences(page)).toEqual({
      newDiagramPlace: "browser",
      isFirstVisitQuestionOn: true,
      isAutosaveOn: true,
      isReopenLastDiagramOn: true,
      lastSavePlace: null,
    });

    await openEditor(page);
    await expect(firstVisitDialog(page)).toHaveCount(0);
  });

  test("PG-11.4 without the File System Access API only Browser is offered", async ({ page }) => {
    await withoutFileSystemAccess(page);
    await page.goto(`${basePath}/d/online-shop`);
    const question = firstVisitDialog(page);
    await expect(question).toBeVisible();
    await expect(question.getByRole("radio", { name: /^This device/ })).toHaveCount(0);
    await expect(question.getByRole("radio", { name: /^Browser/ })).toBeChecked();
  });

  test("PG-11.4 Decide later leaves the diagram not saved yet", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await firstVisitDialog(page).getByRole("button", { name: "Decide later" }).click();
    await expect(firstVisitDialog(page)).toBeHidden();
    await expect(saveStatus(page)).toHaveText("not saved yet");

    // The first Save opens Save as (D5).
    await page.keyboard.press("ControlOrMeta+s");
    await expect(saveAsDialog(page)).toBeVisible();
    await page.keyboard.press("Escape");

    // Decide later asks again on the next visit; Escape is Decide later too.
    await page.goto(`${basePath}/d/online-shop`);
    await expect(firstVisitDialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(firstVisitDialog(page)).toBeHidden();
    await expect(saveStatus(page)).toHaveText("not saved yet");
  });

  test("PG-11.4 Preferences changes the answer and turns the question off", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await firstVisitDialog(page).getByRole("button", { name: "Decide later" }).click();
    await expect(firstVisitDialog(page)).toBeHidden();

    await chooseMenuItem(page, "File", /^Preferences\.\.\./);
    const preferences = preferencesDialog(page);
    await expect(preferences).toContainText("Saved in this browser.");
    await expect(preferences.getByRole("heading", { name: "Saving" })).toBeVisible();
    const place = preferences.getByLabel("New diagrams are saved", { exact: true });
    await expect(place).toHaveValue("later");
    await expect(place.locator("option")).toHaveText([
      "On this device",
      "In this browser",
      "Decide each time",
    ]);
    const askOnFirstVisit = preferences.getByRole("checkbox", {
      name: "Ask where new diagrams are saved when the app opens",
    });
    await expect(askOnFirstVisit).toBeChecked();

    await place.selectOption("device");
    await askOnFirstVisit.uncheck();
    await preferences.getByRole("button", { name: "Done" }).click();
    await expect(preferences).toBeHidden();
    expect(await storedPreferences(page)).toEqual({
      newDiagramPlace: "device",
      isFirstVisitQuestionOn: false,
      isAutosaveOn: true,
      isReopenLastDiagramOn: true,
      lastSavePlace: null,
    });

    // Back to Decide each time with the question off: the next visit does not ask.
    await chooseMenuItem(page, "File", /^Preferences\.\.\./);
    await expect(place).toHaveValue("device");
    await place.selectOption("later");
    await page.keyboard.press("Escape");
    await openEditor(page);
    await expect(firstVisitDialog(page)).toHaveCount(0);
  });
});

test.describe("saving dialogs on the design preview", () => {
  test("PG-11.4 ?show=first-visit asks again for the owner's review", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop?show=first-visit`);
    await expect(firstVisitDialog(page)).toBeVisible();
    await firstVisitDialog(page).getByRole("button", { name: "Save choice" }).click();
    await expect(firstVisitDialog(page)).toBeHidden();
  });

  test("PG-17.2 Preferences and File > Autosave turn autosave on and off together", async ({
    page,
  }) => {
    await openEditor(page);
    await chooseMenuItem(page, "File", /^Preferences\.\.\./);
    const autosaveChoice = preferencesDialog(page).getByRole("checkbox", {
      name: "Autosave diagrams in the browser or a linked file",
    });
    await expect(autosaveChoice).toBeChecked();
    await autosaveChoice.uncheck();
    await preferencesDialog(page).getByRole("button", { name: "Done" }).click();

    await fileMenuButton(page).click();
    const autosaveItem = page.getByRole("menuitemcheckbox", { name: "Autosave" });
    await expect(autosaveItem).toHaveAttribute("aria-checked", "false");
    await autosaveItem.click();
    await expect(autosaveItem).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");

    await chooseMenuItem(page, "File", /^Preferences\.\.\./);
    await expect(autosaveChoice).toBeChecked();
  });

  test("PG-09.7 a changed linked file asks Overwrite, Open the file's version or Cancel", async ({
    page,
  }) => {
    await fakeFolderWindow(page, { folderName: "Projects" });
    await openEditor(page, "?show=file-changed");
    await saveAsLinkedFile(page, "orders");
    await chooseMenuItem(page, "Edit", /^Add table/);
    // Autosave never overwrites the changed file.
    await page.waitForTimeout(1500);
    await expect(saveStatus(page)).toHaveText("unsaved changes");

    await page.keyboard.press("ControlOrMeta+s");
    const question = fileChangedDialog(page);
    await expect(question).toContainText(
      "orders.dbts.json was changed outside DBTableSketch since it was last opened or saved here.",
    );
    await expect(question.getByRole("button")).toContainText([
      "Cancel",
      "Open the file's version",
      "Overwrite",
    ]);
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toBeHidden();
    await expect(saveStatus(page)).toHaveText("unsaved changes");

    await saveStatus(page).click();
    await expect(question).toBeVisible();
    await question.getByRole("button", { name: "Open the file's version" }).click();
    await expect(question).toBeHidden();
    await expect(
      page.getByText("Opened the version of orders.dbts.json on disk", { exact: true }),
    ).toBeVisible();
    await expect(saveStatus(page)).toHaveText("saved now");

    // A fresh preview pretends the change again: Overwrite writes the file.
    await openEditor(page, "?show=file-changed");
    await saveAsLinkedFile(page, "orders");
    await chooseMenuItem(page, "Edit", /^Add table/);
    await page.keyboard.press("ControlOrMeta+s");
    await fileChangedDialog(page).getByRole("button", { name: "Overwrite" }).click();
    await expect(fileChangedDialog(page)).toBeHidden();
    await expect(page.getByText("Saved to orders.dbts.json", { exact: true })).toBeVisible();
    await expect(saveStatus(page)).toHaveText("saved now");
  });

  test("DM-04.2 Make a copy offers a new diagram or a saved one with name clash choices", async ({
    page,
  }) => {
    await openEditorWithSavedDiagrams(page);
    await chooseMenuItem(page, "File", /^Make a copy/);
    const dialog = makeCopyDialog(page);
    await expect(dialog).toContainText('Copy the tables, groups and notes of "Online shop".');
    await expect(dialog.getByRole("radio", { name: /^A new diagram/ })).toBeChecked();
    await expect(dialog).toContainText("Named Copy of Online shop");
    await expect(dialog.getByLabel("Diagram", { exact: true })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Make a copy" }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByText("Copy made and saved in this browser", { exact: true }),
    ).toBeVisible();

    await chooseMenuItem(page, "File", /^Make a copy/);
    await dialog.getByText("Add to a saved diagram", { exact: true }).click();
    const target = dialog.getByLabel("Diagram", { exact: true });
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

  test("DM-04.2 Add to a saved diagram is disabled with no other diagram saved", async ({
    page,
  }) => {
    await openEditor(page);
    await chooseMenuItem(page, "File", /^Make a copy/);
    await expect(
      makeCopyDialog(page).getByRole("radio", { name: /^Add to a saved diagram/ }),
    ).toBeDisabled();
  });

  test("axe finds no accessibility violations in the four saving dialogs in light and dark", async ({
    page,
  }) => {
    await fakeFolderWindow(page, { folderName: "Projects" });
    // Saved diagrams, so every card of the Make a copy dialog is enabled.
    await openEditorWithSavedDiagrams(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });

      await page.goto(`${basePath}/d/online-shop?show=first-visit`);
      await expect(firstVisitDialog(page)).toBeVisible();
      const firstVisitResults = await new AxeBuilder({ page })
        .include("[data-first-visit-dialog]")
        .analyze();
      expect(firstVisitResults.violations).toEqual([]);
      await firstVisitDialog(page).getByRole("button", { name: "Save choice" }).click();

      await chooseMenuItem(page, "File", /^Preferences\.\.\./);
      await expect(preferencesDialog(page)).toBeVisible();
      const preferencesResults = await new AxeBuilder({ page })
        .include("[data-preferences-dialog]")
        .analyze();
      expect(preferencesResults.violations).toEqual([]);
      await preferencesDialog(page).getByRole("button", { name: "Done" }).click();

      await chooseMenuItem(page, "File", /^Make a copy/);
      await makeCopyDialog(page).getByText("Add to a saved diagram", { exact: true }).click();
      await expect(makeCopyDialog(page).getByLabel("Diagram", { exact: true })).toBeVisible();
      const makeCopyResults = await new AxeBuilder({ page })
        .include("[data-make-copy-dialog]")
        .analyze();
      expect(makeCopyResults.violations).toEqual([]);
      await makeCopyDialog(page).getByRole("button", { name: "Cancel" }).click();

      await openEditor(page, "?show=file-changed");
      await saveAsLinkedFile(page, "orders");
      await page.keyboard.press("ControlOrMeta+s");
      await expect(fileChangedDialog(page)).toBeVisible();
      const fileChangedResults = await new AxeBuilder({ page })
        .include("[data-file-changed-dialog]")
        .analyze();
      expect(fileChangedResults.violations).toEqual([]);
    }
  });
});
