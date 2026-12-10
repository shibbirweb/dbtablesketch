import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { openSample, tableCount } from "./canvas-behavior-pages";

// DB-03.1: a schema dump from a hosted database, uploaded to the real editor's import dialog,
// is read with the dialect it was written in. The fixtures are the ones the core's
// `hosted-dumps.test.ts` counts; the counts below are the same ones.

const fixturesFolder = new URL(
  "../../src/lib/core/ts-core/import/sql/fixtures/hosted-dumps/",
  import.meta.url,
);

const importDialog = (page: Page) => page.getByRole("dialog", { name: "Import" });

/** Opens the import dialog on the online shop and uploads a fixture, waiting for its counts. */
async function uploadHostedDump(page: Page, fileName: string) {
  await openSample(page, "real");
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByText("Upload a file", { exact: true }).click();
  const fileChooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choose file" }).click();
  await (
    await fileChooser
  ).setFiles({
    name: fileName,
    mimeType: "application/sql",
    buffer: readFileSync(new URL(fileName, fixturesFolder)),
  });
  await expect(dialog.locator("[data-import-file-name]")).toHaveText(fileName);
  return dialog;
}

/** The table count the status bar shows. */
async function tablesInStatusBar(page: Page): Promise<number> {
  const statusBarText = (await tableCount(page).textContent()) ?? "";
  const count = /(\d+) tables/.exec(statusBarText)?.[1];
  expect(count).toBeDefined();
  return Number(count);
}

test.describe("hosted database dumps in the import dialog", () => {
  test("DB-03.1 a Supabase schema dump uploaded to the import dialog is read as PostgreSQL and imports", async ({
    page,
  }) => {
    const dialog = await uploadHostedDump(page, "supabase.sql");
    const tablesBefore = await tablesInStatusBar(page);

    await expect(dialog.locator("[data-import-counts]")).toHaveText(
      "4 tables, 19 columns, 5 relationships, 3 indexes",
    );
    await expect(dialog.getByRole("combobox", { name: /^Format/ })).toHaveValue("sql");
    await expect(dialog.getByRole("combobox", { name: /^SQL dialect/ })).toHaveValue("postgresql");

    await dialog.getByRole("button", { name: "Import", exact: true }).click();

    await expect(dialog).toBeHidden();
    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tablesBefore + 4} tables`));
  });

  test("DB-03.1 a PlanetScale schema dump uploaded to the import dialog is read as MySQL", async ({
    page,
  }) => {
    const dialog = await uploadHostedDump(page, "planetscale.sql");

    await expect(dialog.locator("[data-import-counts]")).toHaveText(
      "4 tables, 18 columns, 3 relationships, 3 indexes",
    );
    await expect(dialog.getByRole("combobox", { name: /^SQL dialect/ })).toHaveValue("mysql");
  });
});
