import { expect, test, type Locator, type Page } from "@playwright/test";

import { openSample, sides, tableCount } from "./canvas-behavior-pages";
import { dropFile } from "./diagram-files";

// File > Import and the import dialog on both pages (IM-01.1, IM-02.1, IM-04.1): the same steps
// on the design preview and the real editor, each on the online shop (PostgreSQL). The real
// editor reads with its own core session; the preview with a short-lived one on its diagram.
// Name clashes and Import (IM-03.1, IM-03.3) read tables from the Tables list and the status bar
// count rather than canvas cards, since the real canvas draws only what is in view. A file
// dropped on the open editor goes to the dialog (IM-01.2).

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

/** A table named like the online shop's `orders`. */
const ordersSql = "CREATE TABLE orders (id bigint PRIMARY KEY);";

const importDialog = (page: Page) => page.getByRole("dialog", { name: "Import" });

const importButton = (dialog: Locator) =>
  dialog.getByRole("button", { name: "Import", exact: true });

const tablesList = (page: Page) => page.getByRole("tabpanel", { name: "Tables" });

/** The Tables list rows whose name starts with this text. */
const tableRows = (page: Page, namePrefix: string) =>
  tablesList(page).getByRole("button", { name: new RegExp(`^${namePrefix}`) });

/** The canvas card of the table with this name. */
const tableNamed = (page: Page, tableName: string) =>
  page.locator("[data-table-node]").filter({
    has: page.getByTestId("table-name").getByText(tableName, { exact: true }),
  });

/** The table count the status bar shows. */
async function tablesInStatusBar(page: Page): Promise<number> {
  const statusBarText = (await tableCount(page).textContent()) ?? "";
  const count = /(\d+) tables/.exec(statusBarText)?.[1];
  expect(count).toBeDefined();
  return Number(count);
}

async function expectTablesInStatusBar(page: Page, count: number) {
  await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${count} tables`));
}

/** Shows the Tables list in the left panel. */
async function showTablesList(page: Page) {
  await page.getByRole("tab", { name: "Tables" }).click();
  await expect(tablesList(page)).toBeVisible();
}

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
    test(`IM-01.1 File > Import opens the import dialog with paste text and upload a file (${side})`, async ({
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

    test(`IM-01.1 an uploaded file is read (${side})`, async ({ page }) => {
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

    test(`IM-02.1 the detected format and dialect are shown and can be changed (${side})`, async ({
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

    test(`IM-04.1 counts and every skipped statement with its line show before Import (${side})`, async ({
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

    test(`IM-03.1 Keep both imports a clashing table under a new name (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showTablesList(page);
      const tablesBefore = await tablesInStatusBar(page);
      await expect(tableRows(page, "orders")).toHaveCount(1);
      const dialog = await readPastedSql(page, ordersSql);

      await expect(dialog.locator("[data-import-conflicts]")).toContainText("orders");
      await expect(dialog.getByRole("radio", { name: /^Keep both/ })).toBeChecked();
      await importButton(dialog).click();

      await expect(dialog).toBeHidden();
      await expect(page.getByText("Imported 1 table")).toBeVisible();
      await expect(tableRows(page, "orders")).toHaveCount(2);
      await expectTablesInStatusBar(page, tablesBefore + 1);
    });

    test(`IM-03.1 Override replaces the existing table (${side})`, async ({ page }) => {
      await openSample(page, side);
      await showTablesList(page);
      const tablesBefore = await tablesInStatusBar(page);
      const dialog = await readPastedSql(page, ordersSql);

      await expect(dialog.locator("[data-import-conflicts]")).toContainText("orders");
      await dialog.getByText("Override existing", { exact: true }).click();
      await expect(dialog.getByRole("radio", { name: /^Override existing/ })).toBeChecked();
      await importButton(dialog).click();

      await expect(dialog).toBeHidden();
      await expect(page.getByText("Imported 1 table")).toBeVisible();
      await expect(tableRows(page, "orders")).toHaveCount(1);
      await expectTablesInStatusBar(page, tablesBefore);
      // Bring the new orders into view: the real canvas draws only what is in view.
      await tableRows(page, "orders").click();
      const orders = tableNamed(page, "orders");
      await expect(orders).toHaveCount(1);
      await expect(orders.locator("[data-column-row]")).toHaveCount(1);
      await expect(orders.locator("[data-column-row]")).toContainText("id");
    });

    test(`IM-03.3 one Undo removes the whole import (${side})`, async ({ page }) => {
      await openSample(page, side);
      await showTablesList(page);
      const tablesBefore = await tablesInStatusBar(page);
      const dialog = await readPastedSql(page, newTablesSql);
      await importButton(dialog).click();

      await expect(dialog).toBeHidden();
      await expect(page.getByText("Imported 2 tables")).toBeVisible();
      await expectTablesInStatusBar(page, tablesBefore + 2);
      await expect(tableRows(page, "gift_cards")).toHaveCount(1);

      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press("ControlOrMeta+z");

      await expectTablesInStatusBar(page, tablesBefore);
      await expect(tableRows(page, "gift_cards")).toHaveCount(0);
    });

    test(`IM-01.2 a file dropped on the editor opens the import dialog with the file loaded (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const tablesBefore = await tablesInStatusBar(page);

      await dropFile(page, { name: "gift-cards.sql", text: newTablesSql });

      const dialog = importDialog(page);
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("radio", { name: /^Upload a file/ })).toBeChecked();
      await expect(dialog.locator("[data-import-file-name]")).toHaveText("gift-cards.sql");
      await expect(dialog.locator("[data-import-counts]")).toHaveText(
        "2 tables, 4 columns, 1 relationship, 0 indexes",
      );
      // Nothing is added until Import, and the editor stays on the same diagram.
      await expectTablesInStatusBar(page, tablesBefore);
      await expect(page.getByTestId("file-drop-target")).toBeHidden();
    });
  }
});
