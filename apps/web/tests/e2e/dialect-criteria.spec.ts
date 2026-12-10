// The dialect criteria in the real editor: a driver link starts a new diagram of that dialect
// (DB-05.1), the dialect drives the type picker and the attributes row (DB-04.1), and the picker
// finds the explicit types (DB-07.1).
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { minutesAgo, saveDiagramsInBrowser } from "./browser-storage";
import { reopenLastDiagramStorageState } from "./first-visit-answered";

const dialectMenuButton = (page: Page, dialectName: string) =>
  page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` });

const issuesPanel = (page: Page) => page.getByRole("complementary", { name: "Issues" });

const columnTypeField = (page: Page) => page.locator("[data-column-type]").first();

const typeList = (page: Page) => page.getByRole("listbox", { name: "Column types" });

/** Opens a driver link and waits for the editor of the new diagram. */
async function openDriverLink(page: Page, driver: string) {
  await page.goto(`${basePath}/?driver=${driver}`);
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/[^/?]+$`));
}

/**
 * Adds a table with T; its name field has focus and the table is open in the Tables list. The
 * editor of a new diagram loads in the background, so the key is pressed again until it works.
 */
async function addTable(page: Page) {
  await expect(page.getByTestId("editor-title")).toBeVisible();
  await expect(async () => {
    await page.locator("body").press("t");
    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeFocused({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });
  await expect(columnTypeField(page)).toBeVisible();
}

/** Types in the first column's type field, to see which types the picker offers. */
async function typeInPicker(page: Page, typeText: string) {
  const typeField = columnTypeField(page);
  await typeField.click();
  await typeField.fill(typeText);
  return typeField;
}

test.describe("driver links", () => {
  test("DB-05.1 ?driver=pgsql starts a new PostgreSQL diagram", async ({ page }) => {
    await openDriverLink(page, "pgsql");

    await expect(dialectMenuButton(page, "PostgreSQL")).toBeVisible();
    expect(page.url()).not.toContain("driver");
  });

  test("DB-05.1 ?driver=mysql starts a new MySQL diagram", async ({ page }) => {
    await openDriverLink(page, "mysql");

    await expect(dialectMenuButton(page, "MySQL")).toBeVisible();
    expect(page.url()).not.toContain("driver");
  });

  test("DB-05.1 an unknown driver starts a MySQL diagram with a notice", async ({ page }) => {
    await openDriverLink(page, "oracle");

    await expect(dialectMenuButton(page, "MySQL")).toBeVisible();
    await expect(
      page.getByText(
        '"oracle" is not a database DBTableSketch knows, so the new diagram uses MySQL.',
      ),
    ).toBeVisible();
  });
});

test.describe("a driver link over the last diagram", () => {
  test.use({ storageState: reopenLastDiagramStorageState(appOrigin) });

  test("DB-05.1 a driver link wins over reopening the last diagram", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
    await saveDiagramsInBrowser(page, [
      { id: "shop", name: "Shop", dialect: "mysql", tableCount: 6, savedAt: minutesAgo(10) },
    ]);
    await page.reload();
    await page
      .getByRole("list", { name: "Your diagrams" })
      .getByRole("link", { name: "Shop" })
      .click();
    await expect(page.getByTestId("editor-title")).toHaveText("Shop");

    await openDriverLink(page, "pgsql");

    await expect(page).not.toHaveURL(new RegExp(`${basePath}/d/shop$`));
    await expect(page.getByTestId("editor-title")).not.toHaveText("Shop");
    await expect(dialectMenuButton(page, "PostgreSQL")).toBeVisible();
  });
});

test.describe("dialect types", () => {
  test("DB-04.1 switching the dialect changes the type picker and the attributes", async ({
    page,
  }) => {
    await openDriverLink(page, "pgsql");
    await addTable(page);

    await typeInPicker(page, "json");
    await expect(typeList(page).getByRole("option", { name: /^jsonb/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await typeInPicker(page, "tinyint");
    await expect(typeList(page).getByRole("option", { name: /^tinyint/ })).toHaveCount(0);
    await page.keyboard.press("Escape");

    await dialectMenuButton(page, "PostgreSQL").click();
    await page.getByRole("menuitemradio", { name: "MySQL" }).click();
    await expect(dialectMenuButton(page, "MySQL")).toBeVisible();

    await typeInPicker(page, "tinyint");
    await expect(
      typeList(page)
        .getByRole("option", { name: /^tinyint/ })
        .first(),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await typeInPicker(page, "jsonb");
    await expect(typeList(page).getByRole("option", { name: /^jsonb/ })).toHaveCount(0);
  });

  test("DB-07.1 the picker finds geometry, geography and int[] in PostgreSQL", async ({ page }) => {
    await openDriverLink(page, "pgsql");
    await addTable(page);

    // The picker keeps the catalog's name for a type found by its alias: int[] is integer[].
    for (const { typeText, keptText } of [
      { typeText: "geometry", keptText: "geometry" },
      { typeText: "geography", keptText: "geography" },
      { typeText: "int[]", keptText: "integer[]" },
    ]) {
      const typeField = await typeInPicker(page, typeText);
      await expect(typeList(page).getByRole("option").first()).toBeVisible();
      await typeField.press("Tab");
      await expect(typeField).toHaveValue(keptText);
    }
    await expect(issuesPanel(page)).not.toContainText("unknown");
  });

  test("DB-07.1 the picker finds set, year and date in MySQL", async ({ page }) => {
    await openDriverLink(page, "mysql");
    await addTable(page);

    for (const typeText of ["set", "year", "date"]) {
      const typeField = await typeInPicker(page, typeText);
      await expect(
        typeList(page)
          .getByRole("option", { name: new RegExp(`^${typeText}`) })
          .first(),
      ).toBeVisible();
      await typeField.press("Tab");
      await expect(typeField).toHaveValue(typeText);
    }
    await expect(issuesPanel(page)).not.toContainText("unknown");
  });
});
