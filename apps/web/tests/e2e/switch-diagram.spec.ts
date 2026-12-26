// Going from one diagram to another without the list between (NV-08): File > Switch diagram and the
// command palette's Diagrams group, on the design preview's samples and on the static build with
// diagrams saved in this browser. The server build's are in tests/server/diagrams-switching.spec.ts.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import type { DiagramSummary } from "../../src/lib/storage/storage-adapter.ts";

import { minutesAgo, readSavedDocumentText, saveDiagramsInBrowser } from "./browser-storage";
import { autosaveOffStorageState } from "./first-visit-answered";
import {
  chooseMenuItem,
  openSavedShopEditor,
  savedShopId,
  saveStatus,
} from "./saving-editor-pages";
import {
  allDiagramsItem,
  leaveQuestion,
  openSwitchDiagram,
  paletteGroup,
  paletteOptions,
  searchInPalette,
  switchChoices,
  switchToDiagram,
} from "./switch-diagram-pages";

// Edits stay unsaved until the test saves (PG-17.2).
test.use({ storageState: autosaveOffStorageState(appOrigin) });

const inventory: DiagramSummary = {
  id: "inventory",
  name: "Inventory",
  dialect: "mysql",
  tableCount: 3,
  savedAt: minutesAgo(3 * 60),
};
const blog: DiagramSummary = {
  id: "company-blog",
  name: "Company Blog",
  dialect: "postgresql",
  tableCount: 3,
  savedAt: minutesAgo(5),
};

/** Opens the saved online shop beside `otherDiagrams`, all saved in this browser. */
async function openShopBeside(page: Page, otherDiagrams: DiagramSummary[]): Promise<void> {
  await page.goto(`${basePath}/`);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDiagramsInBrowser(page, otherDiagrams);
  await openSavedShopEditor(page, "real");
}

async function expectOpenDiagram(page: Page, diagramId: string, diagramName: string) {
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${diagramId}$`));
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
}

/** Adds a table: an unsaved change, since Autosave is off. */
async function makeUnsavedChange(page: Page) {
  await chooseMenuItem(page, "Edit", /^Add table/);
  await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
}

async function savedTableCount(page: Page): Promise<number> {
  const savedText = await readSavedDocumentText(page, savedShopId);
  const document = JSON.parse(savedText ?? "{}") as { schema?: { tables?: unknown[] } };
  return document.schema?.tables?.length ?? 0;
}

test.describe("on the design preview", () => {
  test("NV-08.1 Switch diagram lists the other sample and All diagrams, and Back returns", async ({
    page,
  }) => {
    await openSavedShopEditor(page, "preview");
    await openSwitchDiagram(page);
    await expect(switchChoices(page)).toHaveText([/^\s*Blog\s*MySQL\s*$/]);
    await switchChoices(page).click();
    await expectOpenDiagram(page, "blog", "Blog");
    await page.goBack();
    await expectOpenDiagram(page, "online-shop", "Online shop");

    await openSwitchDiagram(page);
    await allDiagramsItem(page).click();
    await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
  });

  test("NV-08.2 the palette opens the other sample by its name", async ({ page }) => {
    await openSavedShopEditor(page, "preview");
    await searchInPalette(page, "bLOg");
    await expect(paletteGroup(page, "Diagrams")).toBeVisible();
    await expect(paletteOptions(page).last()).toHaveText(/^\s*Blog\s*MySQL\s*$/);
    await paletteOptions(page).last().click();
    await expectOpenDiagram(page, "blog", "Blog");
  });
});

test.describe("on the static build", () => {
  test("NV-08.1 Switch diagram lists the others, newest first; one opens in this tab and Back returns", async ({
    page,
  }) => {
    await openShopBeside(page, [inventory, blog]);
    await openSwitchDiagram(page);
    await expect(switchChoices(page)).toHaveText([
      /^\s*Company Blog\s*PostgreSQL · 5 minutes ago\s*$/,
      /^\s*Inventory\s*MySQL · 3 hours ago\s*$/,
    ]);
    // The menus fade in, and axe would read their half-way colors.
    await page.waitForTimeout(300);
    const axeResults = await new AxeBuilder({ page }).include("[role=menu]").analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);

    await switchChoices(page).last().click();
    await expectOpenDiagram(page, inventory.id, "Inventory");
    await page.goBack();
    await expectOpenDiagram(page, savedShopId, "Online shop");
  });

  test("NV-08.1 at most 10 diagrams are listed, and All diagrams goes to the list", async ({
    page,
  }) => {
    const manyDiagrams = Array.from({ length: 12 }, (_, index) => ({
      ...inventory,
      id: `inventory-${index}`,
      name: `Inventory ${index}`,
      savedAt: minutesAgo(10 + index),
    }));
    await openShopBeside(page, manyDiagrams);
    await openSwitchDiagram(page);
    await expect(switchChoices(page)).toHaveCount(10);
    await expect(switchChoices(page).first()).toContainText("Inventory 0");
    await expect(switchChoices(page).last()).toContainText("Inventory 9");

    await allDiagramsItem(page).click();
    await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
    await expect(page.getByRole("list", { name: "Your diagrams" })).toBeVisible();
  });

  test("NV-08.1 without another diagram the submenu says so", async ({ page }) => {
    await openShopBeside(page, []);
    await openSwitchDiagram(page);
    await expect(page.getByText("No other diagrams yet")).toBeVisible();
    await expect(switchChoices(page)).toHaveCount(0);
  });

  test("NV-08.2 the palette lists diagrams by name without case, and Enter opens one", async ({
    page,
  }) => {
    await openShopBeside(page, [inventory, blog]);
    await searchInPalette(page, "");
    await expect(paletteOptions(page).first()).toBeVisible();
    await expect(paletteGroup(page, "Diagrams")).toHaveCount(0);
    await page.keyboard.press("Escape");

    await searchInPalette(page, "NY bL");
    await expect(paletteGroup(page, "Diagrams")).toBeVisible();
    await expect(paletteOptions(page)).toHaveText([
      /^\s*Company Blog\s*PostgreSQL · 5 minutes ago\s*$/,
    ]);
    await page.keyboard.press("Enter");
    await expectOpenDiagram(page, blog.id, "Company Blog");
  });

  test("NV-08.3 with unsaved changes Cancel stays, Save saves and switches, Don't save only switches", async ({
    page,
  }) => {
    await openShopBeside(page, [inventory, blog]);
    const tableCount = await savedTableCount(page);
    await makeUnsavedChange(page);

    await switchToDiagram(page, blog.id);
    await leaveQuestion(page).getByRole("button", { name: "Cancel" }).click();
    await expect(leaveQuestion(page)).toBeHidden();
    await expectOpenDiagram(page, savedShopId, "Online shop");
    await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
    await expect(page.getByTestId("read-only-banner")).toBeHidden();

    await switchToDiagram(page, blog.id);
    await leaveQuestion(page).getByRole("button", { name: "Save", exact: true }).click();
    await expectOpenDiagram(page, blog.id, "Company Blog");
    expect(await savedTableCount(page)).toBe(tableCount + 1);

    await switchToDiagram(page, savedShopId);
    await expectOpenDiagram(page, savedShopId, "Online shop");
    await makeUnsavedChange(page);
    await searchInPalette(page, "inventory");
    await page.keyboard.press("Enter");
    await leaveQuestion(page).getByRole("button", { name: "Don't save" }).click();
    await expectOpenDiagram(page, inventory.id, "Inventory");
    expect(await savedTableCount(page)).toBe(tableCount + 1);
  });

  test("NV-08.4 a diagram open in another tab opens read-only with the banner", async ({
    page,
    context,
  }) => {
    await openShopBeside(page, [inventory, blog]);
    const otherTab = await context.newPage();
    await otherTab.goto(`${basePath}/d/${blog.id}`);
    await expectOpenDiagram(otherTab, blog.id, "Company Blog");
    await expect(otherTab.getByTestId("read-only-banner")).toBeHidden();

    await switchToDiagram(page, blog.id);
    await expectOpenDiagram(page, blog.id, "Company Blog");
    await expect(page.getByTestId("read-only-banner")).toContainText(
      "open in another tab, so it is read-only here",
    );
    await expect(otherTab.getByTestId("read-only-banner")).toBeHidden();
  });
});
