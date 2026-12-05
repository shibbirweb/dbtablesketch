import { expect, test, type Page } from "@playwright/test";

import { openSample, sides, tableCount } from "./canvas-behavior-pages";

// File > Import and the import dialog on both pages (IM-01.1, IM-02.1, IM-04.1): the same steps
// on the design preview and the real editor, each on the online shop (PostgreSQL). The real
// editor reads with its own core session; the preview with a short-lived one on its diagram.
// Name clashes, applying and dropped files are in their own tests.

/** Two new tables and a view the importer skips, so nothing clashes. */
const newTablesSql = `CREATE TABLE gift_cards (
  id serial PRIMARY KEY,
  code varchar(40) NOT NULL UNIQUE
);
CREATE TABLE gift_card_uses (
  id serial PRIMARY KEY,
  gift_card_id integer NOT NULL REFERENCES gift_cards (id)
);
CREATE VIEW unused_gift_cards AS SELECT * FROM gift_cards;
`;

const importDialog = (page: Page) => page.getByRole("dialog", { name: "Import" });

/** Opens the import dialog with Mod+I, pastes the SQL and reads it. */
async function readPastedSql(page: Page, sql: string) {
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("SQL or diagram file").fill(sql);
  await dialog.getByRole("button", { name: "Read" }).click();
  await expect(dialog.locator("[data-import-counts]")).toBeVisible();
  return dialog;
}

test.describe("import dialog", () => {
  for (const side of sides) {
    test(`${side}: IM-01.1 File > Import opens the import dialog with paste text and upload a file`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.getByRole("button", { name: "File", exact: true }).click();
      const importItem = page.getByRole("menuitem", { name: /^Import/ });
      await expect(importItem).toContainText(/Ctrl\+I|⌘I/);
      await importItem.click();

      const dialog = importDialog(page);
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("radio", { name: /^Paste text/ })).toBeChecked();
      await expect(dialog.getByRole("radio", { name: /^Paste text/ })).toBeFocused();
      await expect(dialog.getByRole("radio", { name: /^Upload a file/ })).not.toBeChecked();
      await expect(dialog.getByRole("button", { name: "Read" })).toBeDisabled();
      await expect(dialog.getByRole("button", { name: "Import", exact: true })).toBeDisabled();

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();

      await page.keyboard.press("ControlOrMeta+i");
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();
    });

    test(`${side}: IM-01.1 an uploaded file is read`, async ({ page }) => {
      await openSample(page, side);
      await page.keyboard.press("ControlOrMeta+i");
      const dialog = importDialog(page);
      await dialog.getByText("Upload a file", { exact: true }).click();
      await expect(dialog.locator("[data-import-file-name]")).toHaveText("No file chosen");

      const fileChooser = page.waitForEvent("filechooser");
      await dialog.getByRole("button", { name: "Choose file" }).click();
      await (
        await fileChooser
      ).setFiles({
        name: "gift-cards.sql",
        mimeType: "application/sql",
        buffer: Buffer.from(newTablesSql),
      });

      await expect(dialog.locator("[data-import-file-name]")).toHaveText("gift-cards.sql");
      await expect(dialog.locator("[data-import-counts]")).toHaveText(
        "2 tables, 4 columns, 1 relationship, 0 indexes",
      );
    });

    test(`${side}: IM-02.1 the detected format and dialect are shown and can be changed`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await readPastedSql(page, newTablesSql);
      const formatSelect = dialog.getByRole("combobox", { name: /^Format/ });
      const dialectSelect = dialog.getByRole("combobox", { name: /^SQL dialect/ });
      await expect(formatSelect).toHaveValue("sql");
      await expect(dialectSelect).toHaveValue("postgresql");
      const log = dialog.locator("[data-import-log]");
      await expect(log.getByRole("listitem")).toHaveCount(1);

      await dialectSelect.selectOption("mysql");

      await expect(dialectSelect).toHaveValue("mysql");
      await expect(log).toContainText("The input is MySQL and the diagram is PostgreSQL");
      await expect(log.getByRole("listitem")).toHaveCount(2);

      await formatSelect.selectOption("dbtablesketch");
      await expect(dialog.locator("[data-import-problem]")).toBeVisible();
      await expect(dialectSelect).toHaveCount(0);
      await expect(dialog.getByRole("button", { name: "Import", exact: true })).toBeDisabled();
    });

    test(`${side}: IM-04.1 counts and every skipped statement with its line show before Import`, async ({
      page,
    }) => {
      await openSample(page, side);
      const statusBarText = (await tableCount(page).textContent()) ?? "";
      const tablesBefore = /(\d+) tables/.exec(statusBarText)?.[1];
      expect(tablesBefore).toBeDefined();
      const dialog = await readPastedSql(page, newTablesSql);

      await expect(dialog.locator("[data-import-counts]")).toHaveText(
        "2 tables, 4 columns, 1 relationship, 0 indexes",
      );
      const log = dialog.locator("[data-import-log]");
      await expect(log.getByRole("listitem")).toHaveCount(1);
      await expect(log).toContainText("Line 9");
      await expect(log).toContainText(
        "Skipped: CREATE VIEW unused_gift_cards AS SELECT * FROM gift_cards",
      );

      // Nothing changes until Import: closing leaves the diagram as it was.
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(page.locator("[data-table-node]").filter({ hasText: "gift_cards" })).toHaveCount(
        0,
      );
      await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tablesBefore} tables`));
    });
  }
});
