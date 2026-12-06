// The first-visit question and Preferences on the diagram list and the real editor, and new
// diagrams saved where the answer says (PG-11.4; D5, D6 and D9 of the saving plan). The design
// preview's own steps are in `saving-dialogs-preview.spec.ts`.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { minutesAgo, readSavedDocumentText, saveDiagramsInBrowser } from "./browser-storage";
import { chooseFileMenuItem, saveInBrowser } from "./diagram-files";
import { readDeviceFile, useDeviceFiles } from "./device-files";
import { firstVisitAnswered } from "./first-visit-answered";

const firstVisitDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Where should new diagrams be saved?" });
const preferencesDialog = (page: Page) => page.getByRole("dialog", { name: "Preferences" });
const newDiagramDialog = (page: Page) => page.getByRole("dialog", { name: "New diagram" });
const savedDiagramList = (page: Page) => page.getByRole("list", { name: "Your diagrams" });
const saveStatus = (page: Page) => page.getByTestId("saved-state");

/** The saving answers this browser remembers. */
async function storedPreferences(page: Page): Promise<unknown> {
  const storedText = await page.evaluate(
    (key) => localStorage.getItem(key),
    firstVisitAnswered.name,
  );
  return storedText === null ? null : JSON.parse(storedText);
}

/** Answers the first-visit question with a place. */
async function answerFirstVisit(page: Page, placeName: "This device" | "Browser") {
  const question = firstVisitDialog(page);
  await expect(question).toBeVisible();
  await question.getByText(placeName, { exact: true }).click();
  await question.getByRole("button", { name: "Save choice" }).click();
  await expect(question).toBeHidden();
}

/** New diagram from the list with this name; the editor opens it. */
async function createDiagram(page: Page, diagramName: string) {
  await page.getByRole("button", { name: "New diagram" }).click();
  await newDiagramDialog(page).getByRole("textbox", { name: "Name" }).fill(diagramName);
  await newDiagramDialog(page).getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/[^/]+$`));
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
}

test.describe("first visit on the diagram list", () => {
  // A browser that never answered.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("PG-11.4 the start page asks on the first visit where new diagrams are saved", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    const question = firstVisitDialog(page);
    await expect(question).toBeVisible();
    await expect(question).toContainText("You can change this any time in Preferences.");
    await expect(question.getByRole("radio", { name: /^This device/ })).toBeChecked();
    await expect(question.getByRole("radio", { name: /^Browser/ })).not.toBeChecked();

    await answerFirstVisit(page, "Browser");
    expect(await storedPreferences(page)).toEqual({
      newDiagramPlace: "browser",
      isFirstVisitQuestionOn: true,
      isAutosaveOn: true,
      isReopenLastDiagramOn: true,
      lastSavePlace: null,
    });

    await page.reload();
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
    await expect(firstVisitDialog(page)).toHaveCount(0);
  });

  test("PG-11.4 Browser saves new diagrams in this browser right away", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await answerFirstVisit(page, "Browser");

    await createDiagram(page, "Shop orders");
    await expect(saveStatus(page)).toHaveText("saved now · in this browser");
    await expect(firstVisitDialog(page)).toHaveCount(0);

    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await expect(savedDiagramList(page).getByRole("heading")).toHaveText(["Shop orders"]);
  });

  test("PG-11.4 This device asks for a folder when a new diagram is created and links its file", async ({
    page,
  }) => {
    // The folder window answers a "Projects" folder on this device (D9).
    await useDeviceFiles(page);
    await page.goto(`${basePath}/`);
    await answerFirstVisit(page, "This device");

    await createDiagram(page, "Orders");
    await expect(page.getByTestId("linked-file")).toHaveText("Projects/Orders.dbts.json");
    await expect(saveStatus(page)).toHaveText("saved now");
    const fileText = (await readDeviceFile(page, "Projects/Orders.dbts.json")) ?? "{}";
    expect((JSON.parse(fileText) as { name?: string }).name).toBe("Orders");

    // Kept in this browser too (PG-09.6), with the file name in the list (PG-09.8).
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await expect(savedDiagramList(page).getByRole("heading")).toHaveText(["Orders"]);
    await expect(savedDiagramList(page)).toContainText("Projects/Orders.dbts.json");
  });

  test("PG-11.4 Decide later keeps a new diagram unsaved until Save as", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await firstVisitDialog(page).getByRole("button", { name: "Decide later" }).click();
    await expect(firstVisitDialog(page)).toBeHidden();

    await createDiagram(page, "Draft");
    await expect(saveStatus(page)).toHaveText("not saved yet");
    // Decide later asks again on the next visit; Escape is Decide later too.
    await expect(firstVisitDialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(firstVisitDialog(page)).toBeHidden();
    const diagramId = new URL(page.url()).pathname.split("/").pop() ?? "";
    expect(await readSavedDocumentText(page, diagramId)).toBeNull();

    // The first Save opens Save as (D5).
    await saveInBrowser(page);
    await expect(saveStatus(page)).toHaveText("saved now · in this browser");
    expect(await readSavedDocumentText(page, diagramId)).not.toBeNull();
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    // The list asks again too (Decide later).
    await expect(firstVisitDialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(savedDiagramList(page).getByRole("heading")).toHaveText(["Draft"]);
  });

  test("PG-11.4 the answer is remembered and Preferences changes it or turns the question off", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    await answerFirstVisit(page, "Browser");

    await page.getByRole("button", { name: "Preferences", exact: true }).click();
    const preferences = preferencesDialog(page);
    await expect(preferences).toContainText("Saved in this browser.");
    const place = preferences.getByLabel("New diagrams are saved", { exact: true });
    await expect(place).toHaveValue("browser");
    const askOnFirstVisit = preferences.getByRole("checkbox", {
      name: "Ask where new diagrams are saved when the app opens",
    });
    await expect(askOnFirstVisit).toBeChecked();

    await place.selectOption("later");
    await askOnFirstVisit.uncheck();
    await preferences.getByRole("button", { name: "Done" }).click();
    await expect(preferences).toBeHidden();
    expect(await storedPreferences(page)).toEqual({
      newDiagramPlace: null,
      isFirstVisitQuestionOn: false,
      isAutosaveOn: true,
      isReopenLastDiagramOn: true,
      lastSavePlace: null,
    });

    // Decide each time with the question off: the next visit does not ask.
    await page.reload();
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
    await expect(firstVisitDialog(page)).toHaveCount(0);
  });

  test("PG-11.4 File > Preferences in the editor shows the same settings", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await firstVisitDialog(page).getByRole("button", { name: "Decide later" }).click();
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
    await saveDiagramsInBrowser(page, [
      { id: "orders", name: "Orders", dialect: "mysql", tableCount: 3, savedAt: minutesAgo(5) },
    ]);

    // Decide later asks again, in the editor too.
    await page.goto(`${basePath}/d/orders`);
    await expect(page.getByTestId("editor-title")).toHaveText("Orders");
    await answerFirstVisit(page, "Browser");

    await chooseFileMenuItem(page, "Preferences...");
    const preferences = preferencesDialog(page);
    const place = preferences.getByLabel("New diagrams are saved", { exact: true });
    await expect(place).toHaveValue("browser");
    await place.selectOption("device");
    await preferences.getByRole("button", { name: "Done" }).click();
    await expect(preferences).toBeHidden();

    // The list's Preferences shows the change.
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await page.getByRole("button", { name: "Preferences", exact: true }).click();
    await expect(place).toHaveValue("device");
  });
});
