// File > Open's choices (PG-09.10, D7 of the saving plan): This device... (Mod+O) and Browser...,
// a dialog of the diagrams saved in this browser; with unsaved changes opening asks this window
// (Save, Don't save or Cancel first) or a new window; a file dropped with Shift held opens in a new
// tab. The menu and the question run on both the design preview and the real editor; what only the
// real editor does (a file in a new window, saving first, Shift+drop) runs there.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import type { DiagramSummary } from "../../src/lib/storage/storage-adapter.ts";

import { minutesAgo, readSavedDocumentText, saveDiagramsInBrowser } from "./browser-storage";
import { sides, type Side } from "./canvas-behavior-pages";
import { chooseDeviceFile, putDeviceFile, useDeviceFiles } from "./device-files";
import { blogFileText, blogId, dropFile, openFromThisDevice } from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import {
  chooseMenuItem,
  fileMenuButton,
  openSavedShopEditor,
  saveStatus,
  savedShopId,
} from "./saving-editor-pages";

// Edits stay unsaved until the test saves, so opening another diagram asks (PG-17.2).
test.use({ storageState: autosaveOffStorageState(appOrigin) });

const savedDiagrams: DiagramSummary[] = [
  { id: "old", name: "Inventory", dialect: "mysql", tableCount: 1, savedAt: minutesAgo(3 * 60) },
  { id: "new", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
];

const savedDiagramsDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Open from this browser" });
const openChoiceDialog = (page: Page) => page.getByRole("dialog", { name: "Open in this window?" });
const savedDiagramChoice = (page: Page, diagramId: string) =>
  savedDiagramsDialog(page).locator(`[data-saved-diagram-choice="${diagramId}"]`);
const linkedFileBadge = (page: Page) => page.getByTestId("linked-file");

/** Saves Inventory and Blog in this browser from the diagram list, then opens the editor. */
async function openEditorWithSavedDiagrams(page: Page, side: Side) {
  await page.goto(`${basePath}/`);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDiagramsInBrowser(page, savedDiagrams);
  await openSavedShopEditor(page, side);
}

/** File > Open > Browser... */
async function openFromBrowser(page: Page) {
  await fileMenuButton(page).click();
  await page.getByRole("menuitem", { name: "Open", exact: true }).click();
  await page.getByRole("menuitem", { name: "Browser..." }).click();
  await expect(savedDiagramsDialog(page)).toBeVisible();
}

/** Adds a table: an unsaved change, since Autosave is off. */
async function makeUnsavedChange(page: Page) {
  await chooseMenuItem(page, "Edit", /^Add table/);
  await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
}

/** How many tables the real editor's diagram has in browser storage. */
async function savedTableCount(page: Page): Promise<number> {
  const savedText = await readSavedDocumentText(page, savedShopId);
  const document = JSON.parse(savedText ?? "{}") as { schema?: { tables?: object } };
  return Object.keys(document.schema?.tables ?? {}).length;
}

for (const side of sides) {
  test.describe(`File > Open on the ${side} page`, () => {
    test(`PG-09.10 File > Open offers This device and Browser (${side})`, async ({ page }) => {
      await openSavedShopEditor(page, side);
      await fileMenuButton(page).click();
      const openItem = page.getByRole("menuitem", { name: "Open", exact: true });
      await expect(openItem).toHaveAttribute("aria-haspopup", "menu");
      await openItem.click();
      const thisDevice = page.getByRole("menuitem", { name: /^This device\.\.\./ });
      await expect(thisDevice).toBeVisible();
      await expect(thisDevice).toContainText(/(Ctrl\+|⌘)O/);
      await page.getByRole("menuitem", { name: "Browser..." }).click();
      const dialog = savedDiagramsDialog(page);
      await expect(dialog).toContainText("Diagrams saved in this browser");
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();
    });

    test(`PG-09.10 Browser lists the diagrams saved in this browser and opens one (${side})`, async ({
      page,
    }) => {
      await openEditorWithSavedDiagrams(page, side);
      await openFromBrowser(page);
      await expect(savedDiagramChoice(page, "new")).toContainText("Blog");
      await expect(savedDiagramChoice(page, "new")).toContainText("PostgreSQL");
      await expect(savedDiagramChoice(page, "new")).toContainText("3 tables · saved 5 minutes ago");
      await expect(savedDiagramChoice(page, "old")).toContainText("Inventory");
      await expect(savedDiagramChoice(page, "old")).toContainText("1 table · saved 3 hours ago");
      if (side === "real") {
        // The open diagram is listed too, and cannot be chosen.
        await expect(savedDiagramChoice(page, savedShopId)).toContainText("Online shop");
        await expect(savedDiagramChoice(page, savedShopId)).toBeDisabled();
      }

      await savedDiagramChoice(page, "old").click();
      await expect(page).toHaveURL(new RegExp(`${basePath}/d/old$`));
      if (side === "real") {
        await expect(page.getByTestId("editor-title")).toHaveText("Inventory");
      }
    });

    test(`PG-09.10 with unsaved changes opening asks this window or a new window (${side})`, async ({
      page,
    }) => {
      await openEditorWithSavedDiagrams(page, side);
      await makeUnsavedChange(page);

      await openFromBrowser(page);
      await savedDiagramChoice(page, "new").click();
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
      await expect(page).toHaveURL(new RegExp(`${basePath}/d/(online-shop|${savedShopId})$`));
      await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");

      // Mod+O asks too.
      await page.keyboard.press("ControlOrMeta+o");
      await expect(question).toBeVisible();
      await question.getByRole("button", { name: "Cancel" }).click();
      await expect(question).toBeHidden();
    });
  });
}

test.describe("File > Open on the real editor", () => {
  test("PG-09.10 New window opens the chosen diagram in a new tab and leaves this one as it is", async ({
    page,
  }) => {
    await openEditorWithSavedDiagrams(page, "real");
    await makeUnsavedChange(page);

    await openFromBrowser(page);
    await savedDiagramChoice(page, "new").click();
    const opening = page.waitForEvent("popup");
    await openChoiceDialog(page).getByRole("button", { name: "New window" }).click();
    const newPage = await opening;
    await expect(newPage).toHaveURL(new RegExp(`${basePath}/d/new$`));
    await expect(newPage.getByTestId("editor-title")).toHaveText("Blog");

    await expect(page).toHaveURL(new RegExp(`${basePath}/d/${savedShopId}$`));
    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
    await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
    expect(await savedTableCount(page)).toBe(2);
  });

  test("PG-09.10 a file opened in a new window arrives there with its link", async ({ page }) => {
    await useDeviceFiles(page);
    await openSavedShopEditor(page, "real");
    await putDeviceFile(page, "blog.dbts.json", blogFileText);
    await chooseDeviceFile(page, "open", "blog.dbts.json");
    await makeUnsavedChange(page);

    await openFromThisDevice(page);
    const opening = page.waitForEvent("popup");
    await openChoiceDialog(page).getByRole("button", { name: "New window" }).click();
    const newPage = await opening;
    // The one-time transfer id leaves the address once the file has arrived.
    await expect(newPage).toHaveURL(new RegExp(`${basePath}/d/${blogId}$`));
    await expect(newPage.getByTestId("editor-title")).toHaveText("Blog");
    await expect(linkedFileBadge(newPage)).toHaveText("blog.dbts.json");

    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
    await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
  });

  test("PG-09.10 Save and open saves first, Don't save opens without saving", async ({ page }) => {
    await openEditorWithSavedDiagrams(page, "real");
    await makeUnsavedChange(page);

    await openFromBrowser(page);
    await savedDiagramChoice(page, "old").click();
    await openChoiceDialog(page).getByRole("button", { name: "Save and open" }).click();
    await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/old$`));
    await expect(page.getByTestId("editor-title")).toHaveText("Inventory");
    expect(await savedTableCount(page)).toBe(3);

    await page.goto(`${basePath}/d/${savedShopId}`);
    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
    await expect(page.locator("[data-table-node]").first()).toBeVisible();
    await makeUnsavedChange(page);
    await openFromBrowser(page);
    await savedDiagramChoice(page, "new").click();
    await openChoiceDialog(page).getByRole("button", { name: "Don't save" }).click();
    // No second question from the leave guard.
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/new$`));
    await expect(page.getByTestId("editor-title")).toHaveText("Blog");
    expect(await savedTableCount(page)).toBe(3);
  });

  test("PG-09.10 a file dropped with Shift held opens in a new tab", async ({ page }) => {
    await openSavedShopEditor(page, "real");
    const opening = page.waitForEvent("popup");
    await dropFile(page, { name: "blog.dbts.json", text: blogFileText }, { isShiftHeld: true });
    const newPage = await opening;
    await expect(newPage).toHaveURL(new RegExp(`${basePath}/d/${blogId}$`));
    await expect(newPage.getByTestId("editor-title")).toHaveText("Blog");

    // This tab neither imports the file nor leaves the diagram.
    await expect(page.getByRole("dialog", { name: /^Import/ })).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/${savedShopId}$`));
    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  });
});
