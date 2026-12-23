import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { openSample, tableCount } from "./canvas-behavior-pages";
import {
  chooseUploadedFile,
  importDialog,
  importReading,
  nextButton,
  showReview,
} from "./import-dialog-pages";

// DB-03.1: a schema dump from a hosted database, uploaded to the real editor's import dialog,
// is read with the dialect it was written in. The fixtures are the ones the core's
// `hosted-dumps.test.ts` counts; the counts below are the same ones.

const fixturesFolder = new URL(
  "../../src/lib/core/ts-core/import/sql/fixtures/hosted-dumps/",
  import.meta.url,
);

/** Opens the import dialog on the online shop and reads an uploaded fixture. */
async function uploadHostedDump(page: Page, fileName: string) {
  await openSample(page, "real");
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(page);
  await expect(dialog).toBeVisible();
  await chooseUploadedFile(page, dialog, {
    name: fileName,
    content: readFileSync(new URL(fileName, fixturesFolder)),
  });
  await nextButton(dialog).click();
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

    await expect(dialog.getByRole("combobox", { name: /^Format/ })).toHaveValue("sql");
    await expect(dialog.getByRole("combobox", { name: /^SQL dialect/ })).toHaveValue("postgresql");
    await showReview(dialog);
    await expect(dialog.locator("[data-import-counts]")).toHaveText(
      "4 tables, 19 columns, 5 relationships, 3 indexes",
    );

    await importReading(dialog);

    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tablesBefore + 4} tables`));
  });

  test("DB-03.1 a PlanetScale schema dump uploaded to the import dialog is read as MySQL", async ({
    page,
  }) => {
    const dialog = await uploadHostedDump(page, "planetscale.sql");

    await expect(dialog.getByRole("combobox", { name: /^SQL dialect/ })).toHaveValue("mysql");
    await showReview(dialog);
    await expect(dialog.locator("[data-import-counts]")).toHaveText(
      "4 tables, 18 columns, 3 relationships, 3 indexes",
    );
  });
});
