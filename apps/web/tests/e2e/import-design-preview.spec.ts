import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

// File > Import and the import dialog on the design preview (IM-01, IM-02, IM-03, IM-04). The
// preview reads the input with a real core on its current diagram. The acceptance tests that run
// on both pages come with the real editor's import.

/** Two tables, one named like the online shop's `orders`, and a view the importer skips. */
const clashingSql = `CREATE TABLE orders (
  id bigint PRIMARY KEY,
  note text
);
CREATE TABLE gift_cards (
  id serial PRIMARY KEY,
  code varchar(40) NOT NULL UNIQUE
);
CREATE VIEW recent_orders AS SELECT * FROM orders;
`;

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

/** Opens the editor and waits for the canvas, so window shortcuts are listened to. */
async function openEditor(page: Page) {
  await page.goto(`${basePath}/d/online-shop`);
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
}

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

test.describe("import design preview", () => {
  test("File > Import and Mod+I open the import dialog", async ({ page }) => {
    await openEditor(page);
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

  test("pasted SQL shows its format, dialect, counts and log", async ({ page }) => {
    await openEditor(page);
    const dialog = await readPastedSql(page, newTablesSql);

    await expect(dialog.getByRole("combobox", { name: /^Format/ })).toHaveValue("sql");
    await expect(dialog.getByRole("combobox", { name: /^SQL dialect/ })).toHaveValue("postgresql");
    await expect(dialog.locator("[data-import-counts]")).toHaveText(
      "2 tables, 4 columns, 1 relationship, 0 indexes",
    );
    const log = dialog.locator("[data-import-log]");
    await expect(log.getByRole("listitem")).toHaveCount(1);
    await expect(log).toContainText("Line 9");
    await expect(log).toContainText(
      "Skipped: CREATE VIEW unused_gift_cards AS SELECT * FROM gift_cards",
    );
    await expect(dialog.getByRole("heading", { name: "4. Name clashes" })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Import", exact: true })).toBeEnabled();

    // Nothing changes until Import: closing leaves the diagram as it was.
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.locator("[data-table-node]").filter({ hasText: "gift_cards" })).toHaveCount(
      0,
    );
  });

  test("a changed dialect reads the pasted SQL again", async ({ page }) => {
    await openEditor(page);
    const dialog = await readPastedSql(page, newTablesSql);
    const log = dialog.locator("[data-import-log]");
    await expect(log.getByRole("listitem")).toHaveCount(1);

    await dialog.getByRole("combobox", { name: /^SQL dialect/ }).selectOption("mysql");

    await expect(dialog.getByRole("combobox", { name: /^SQL dialect/ })).toHaveValue("mysql");
    await expect(log).toContainText("The input is MySQL and the diagram is PostgreSQL");
    await expect(log.getByRole("listitem")).toHaveCount(2);

    await dialog.getByRole("combobox", { name: /^Format/ }).selectOption("dbtablesketch");
    await expect(dialog.locator("[data-import-problem]")).toBeVisible();
    await expect(dialog.getByRole("combobox", { name: /^SQL dialect/ })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Import", exact: true })).toBeDisabled();
  });

  test("an uploaded file is read", async ({ page }) => {
    await openEditor(page);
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
    await expect(dialog.getByRole("combobox", { name: /^Format/ })).toHaveValue("sql");
  });

  test("a table named like an existing one shows the name clash choice", async ({ page }) => {
    await openEditor(page);
    const dialog = await readPastedSql(page, clashingSql);

    await expect(dialog.getByRole("heading", { name: "4. Name clashes" })).toBeVisible();
    await expect(dialog.locator("[data-import-conflicts]")).toHaveText(
      "These tables already exist: orders",
    );
    const keepBoth = dialog.getByRole("radio", { name: /^Keep both/ });
    const override = dialog.getByRole("radio", { name: /^Override existing/ });
    await expect(keepBoth).toBeChecked();
    await dialog.getByText("Override existing", { exact: true }).click();
    await expect(override).toBeChecked();
    await expect(keepBoth).not.toBeChecked();
  });

  test("axe finds no accessibility violations in the import dialog in light and dark", async ({
    page,
  }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await openEditor(page);
      await readPastedSql(page, clashingSql);
      await expect(page.locator("[data-import-conflicts]")).toBeVisible();
      const results = await new AxeBuilder({ page }).include("[data-import-dialog]").analyze();
      expect(results.violations).toEqual([]);
    }
  });
});
