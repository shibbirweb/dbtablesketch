import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { lines, tableNames } from "./canvas-behavior-pages";

// File > Import and the import dialog on the design preview (IM-01, IM-02, IM-03, IM-04). The
// preview reads the input with a real core on its current diagram, and Import adds what was read
// as one undo step. The acceptance tests that run on both pages come with the real editor's
// import.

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

/** One new table with a unique column and a default. */
const giftCardsSql =
  "CREATE TABLE gift_cards (id serial PRIMARY KEY, code varchar(20) NOT NULL UNIQUE, balance numeric(10,2) DEFAULT 0);";

/** A table named like the online shop's `orders`. */
const ordersSql = "CREATE TABLE orders (id bigint PRIMARY KEY);";

/** A table with a column of a new named enum. */
const enumSql =
  "CREATE TYPE gift_card_state AS ENUM ('active', 'spent'); CREATE TABLE gift_cards (id serial PRIMARY KEY, state gift_card_state);";

const tableNodes = (page: Page) => page.locator("[data-table-node]");

/** The canvas card of the table with this name. */
const tableNamed = (page: Page, tableName: string) =>
  tableNodes(page).filter({
    has: page.getByTestId("table-name").getByText(tableName, { exact: true }),
  });

const tablesPanel = (page: Page) => page.getByRole("tabpanel", { name: "Tables" });

const importButton = (dialog: Locator) =>
  dialog.getByRole("button", { name: "Import", exact: true });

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
  await dialog.getByLabel("SQL, DBML, schema.rb or diagram file").fill(sql);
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

  test("IM-03.1 Import on the preview adds the pasted tables", async ({ page }) => {
    await openEditor(page);
    const tableTotal = await tableNodes(page).count();
    const dialog = await readPastedSql(page, giftCardsSql);
    await importButton(dialog).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText("Imported 1 table")).toBeVisible();
    await expect(tableNodes(page)).toHaveCount(tableTotal + 1);
    const giftCards = tableNamed(page, "gift_cards");
    await expect(giftCards).toHaveCount(1);
    await expect(giftCards.locator("[data-column-row]")).toHaveCount(3);
    await expect(giftCards.locator("[data-column-row]")).toContainText(["id", "code", "balance"]);
    await expect(tablesPanel(page).getByRole("button", { name: /^gift_cards/ })).toHaveCount(1);
  });

  test("IM-03.1 Keep both renames a clashing table and Override replaces it", async ({ page }) => {
    await openEditor(page);
    const tableTotal = await tableNodes(page).count();
    const ordersRows = tablesPanel(page).getByRole("button", { name: /^orders/ });
    await expect(ordersRows).toHaveCount(1);

    // Keep both: the imported orders gets the core's new name, the old one stays as it was.
    let dialog = await readPastedSql(page, ordersSql);
    await expect(dialog.getByRole("radio", { name: /^Keep both/ })).toBeChecked();
    await importButton(dialog).click();
    await expect(dialog).toBeHidden();
    await expect(tableNodes(page)).toHaveCount(tableTotal + 1);
    await expect(ordersRows).toHaveCount(2);
    await expect(page.locator('[data-table-node="orders"]')).toHaveCount(1);
    const keptName = (await tableNames(page).allTextContents())
      .map((name) => name.trim())
      .find((name) => name.startsWith("orders") && name !== "orders");
    expect(keptName).toBeTruthy();

    // Override: the old orders table and its lines are gone; the new one has only id.
    const lineCount = await lines(page).count();
    dialog = await readPastedSql(page, ordersSql);
    await dialog.getByText("Override existing", { exact: true }).click();
    await importButton(dialog).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-table-node="orders"]')).toHaveCount(0);
    await expect(tableNodes(page)).toHaveCount(tableTotal + 1);
    const orders = tableNamed(page, "orders");
    await expect(orders).toHaveCount(1);
    await expect(orders.locator("[data-column-row]")).toHaveCount(1);
    await expect(orders.locator("[data-column-row]")).toContainText("id");
    await expect(lines(page)).not.toHaveCount(lineCount);
    expect(await lines(page).count()).toBeLessThan(lineCount);
  });

  test("IM-03.3 one Undo removes the whole import", async ({ page }) => {
    await openEditor(page);
    const tableTotal = await tableNodes(page).count();
    const dialog = await readPastedSql(page, newTablesSql);
    await importButton(dialog).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Imported 2 tables")).toBeVisible();
    await expect(tableNodes(page)).toHaveCount(tableTotal + 2);

    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("ControlOrMeta+z");

    await expect(tableNodes(page)).toHaveCount(tableTotal);
    await expect(tableNamed(page, "gift_cards")).toHaveCount(0);
    await expect(tableNamed(page, "gift_card_uses")).toHaveCount(0);
  });

  test("an imported enum column keeps its values", async ({ page }) => {
    await openEditor(page);
    const dialog = await readPastedSql(page, enumSql);
    await importButton(dialog).click();
    await expect(dialog).toBeHidden();

    const stateRow = tableNamed(page, "gift_cards")
      .locator("[data-column-row]")
      .filter({ hasText: "state" });
    const stateType = stateRow.getByTestId("column-type");
    await expect(stateType).toContainText("gift_card_state");
    await expect(stateType).toHaveAttribute("title", "gift_card_state: active, spent");

    await stateRow.dblclick();
    await expect(
      page.getByRole("list", { name: "Values of state" }).locator("[data-enum-chip]"),
    ).toHaveText(["active", "spent"]);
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
