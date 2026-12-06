// File > Export on both editors (EX-01.1), and on the real editor the SQL, JSON and DBML the
// core writes for the chosen scope (EX-01, D16 of the core-handoff plan). The preview writes only
// JSON (D4), so the downloads run on the real editor alone.
import { readFileSync } from "node:fs";

import { expect, test, type Download, type Locator, type Page } from "@playwright/test";

import { clickHeader, openSample, sides } from "./canvas-behavior-pages";
import { readFixture } from "./design-parity-pages";

const exportDialog = (page: Page) => page.getByRole("dialog", { name: "Export" });

async function openExportFromMenu(page: Page, menuItemName: string | RegExp) {
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "Export", exact: true }).click();
  await page.getByRole("menuitem", { name: menuItemName }).click();
  await expect(exportDialog(page)).toBeVisible();
}

/** Clicks Download and returns the downloaded file's text. */
async function downloadText(page: Page, dialog: Locator): Promise<string> {
  const downloadPromise: Promise<Download> = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  return readFileSync(await download.path(), "utf8");
}

/** The table names after `CREATE TABLE` (SQL) or `Table` (DBML), without schema or quotes. */
function writtenTableNames(text: string, pattern: RegExp): string[] {
  return [...text.matchAll(pattern)]
    .map((match) => match[1]!.split(".").at(-1)!.replaceAll('"', "").replaceAll("`", ""))
    .sort();
}

/** The online shop's table names (its fixture's table ids are the tables' names). */
function onlineShopTableNames(groupId?: string): string[] {
  const { diagram } = readFixture("online-shop");
  return diagram.schema.tables
    .filter((table) => groupId === undefined || table.group_id === groupId)
    .map((table) => table.id)
    .sort();
}

const createTablePattern = /CREATE TABLE ([^\s(]+)/g;
const dbmlTablePattern = /^Table ([^\s{[]+)/gm;

test.describe("export dialog", () => {
  for (const side of sides) {
    test(`${side}: EX-01.1 File > Export opens the dialog with the scope first, then the format, then its options`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openExportFromMenu(page, /^Export\.\.\./);
      const dialog = exportDialog(page);

      await expect(dialog.getByRole("heading", { level: 3 })).toHaveText([
        "1. What to export",
        "2. Format",
        "3. Options",
      ]);
      await expect(dialog.getByRole("radio", { name: "Whole diagram" })).toBeChecked();
      await expect(dialog.getByRole("radio", { name: "Selected tables" })).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();

      await page.keyboard.press("ControlOrMeta+e");
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();

      await openExportFromMenu(page, "PostgreSQL");
      await expect(dialog.getByRole("radio", { name: "PostgreSQL" })).toBeChecked();
      await expect(
        dialog.getByRole("checkbox", { name: "Include table and column comments" }),
      ).toBeChecked();
      await expect(
        dialog.getByRole("checkbox", { name: "Start each table with DROP TABLE IF EXISTS" }),
      ).toBeVisible();
      await expect(
        dialog.getByRole("checkbox", { name: "Wrap everything in one transaction" }),
      ).toBeVisible();
    });
  }

  test("real: EX-01.1 PostgreSQL SQL of the whole diagram downloads from the core", async ({
    page,
  }) => {
    await openSample(page, "real");
    await openExportFromMenu(page, "PostgreSQL");
    const dialog = exportDialog(page);

    const withComments = await downloadText(page, dialog);
    expect(writtenTableNames(withComments, createTablePattern)).toEqual(onlineShopTableNames());
    expect(withComments).toContain("COMMENT ON");
    expect(withComments).not.toContain("DROP TABLE IF EXISTS");

    await openExportFromMenu(page, "PostgreSQL");
    await dialog
      .getByRole("checkbox", { name: "Start each table with DROP TABLE IF EXISTS" })
      .click();
    await dialog.getByRole("checkbox", { name: "Include table and column comments" }).click();
    const withDrops = await downloadText(page, dialog);
    const firstStatement = withDrops
      .split("\n")
      .find((line) => line.trim() !== "" && !line.startsWith("--"));
    expect(firstStatement).toMatch(/^DROP TABLE IF EXISTS/);
    expect(withDrops).not.toContain("COMMENT ON");
  });

  test("real: EX-01.1 the selected tables' SQL holds only them", async ({ page }) => {
    await openSample(page, "real");
    await clickHeader(page, "orders");
    await page.keyboard.press("ControlOrMeta+e");
    const dialog = exportDialog(page);
    await dialog.getByText("Selected tables", { exact: true }).click();
    await dialog.getByText("PostgreSQL", { exact: true }).click();

    const sql = await downloadText(page, dialog);
    expect(writtenTableNames(sql, createTablePattern)).toEqual(["orders"]);
    expect(sql).not.toContain("REFERENCES");
    expect(sql).not.toContain("FOREIGN KEY");
  });

  test("real: EX-01.1 JSON and DBML of a group hold only its tables", async ({ page }) => {
    await openSample(page, "real");
    await page.keyboard.press("ControlOrMeta+e");
    const dialog = exportDialog(page);
    await dialog.getByText("JSON", { exact: true }).click();
    await dialog.getByText("A group", { exact: true }).click();
    const groupPicker = dialog.getByRole("combobox", { name: "Group to export" });
    const groupId = await groupPicker.inputValue();
    const groupTableNames = onlineShopTableNames(groupId);
    expect(groupTableNames.length).toBeGreaterThan(0);

    const json = JSON.parse(await downloadText(page, dialog)) as {
      schema: { tables: { name: string }[] };
    };
    expect(json.schema.tables.map((table) => table.name).sort()).toEqual(groupTableNames);

    // The dialog closes after a download; Mod+E while it is still closing would click a leaving
    // dialog.
    await expect(dialog).toBeHidden();
    await page.keyboard.press("ControlOrMeta+e");
    await expect(dialog).toBeVisible();
    await dialog.getByText("DBML", { exact: true }).click();
    await dialog.getByText("A group", { exact: true }).click();
    await groupPicker.selectOption(groupId);
    const dbml = await downloadText(page, dialog);
    expect(writtenTableNames(dbml, dbmlTablePattern)).toEqual(groupTableNames);
  });

  test("real: EX-01.1 MySQL SQL says to switch the dialect", async ({ page }) => {
    await openSample(page, "real");
    await openExportFromMenu(page, "MySQL");
    const dialog = exportDialog(page);

    await expect(dialog.getByRole("radio", { name: "MySQL" })).toBeChecked();
    await expect(dialog.getByRole("button", { name: "Download" })).toBeDisabled();
    await expect(page.locator("#export-download-note")).toHaveText(
      "This diagram is PostgreSQL. Switch its dialect to export MySQL.",
    );
  });
});
