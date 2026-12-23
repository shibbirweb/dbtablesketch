// A Rails application's schema.rb in the import dialog (IM-10): the same steps on the design
// preview and the real editor, each on the online shop (PostgreSQL). Mastodon's whole file runs on
// the real editor only, since the preview is a small sample.
import { readFileSync } from "node:fs";

import { expect, test, type Locator } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import { dropFile } from "./diagram-files";
import {
  backToOptions,
  choosePastedText,
  expectStep,
  showReview,
  expectRelationshipsInStatusBar,
  expectTablesInStatusBar,
  importButton,
  importDialog,
  importReading,
  readUploadedFile,
  relationshipsInStatusBar,
  tablesInStatusBar,
  undoLastChange,
} from "./import-dialog-pages";

/** Two new tables, with an extension and a view the importer skips. */
const giftCardsSchema = `ActiveRecord::Schema[8.1].define(version: 2026_12_01_000000) do
  enable_extension "pg_catalog.plpgsql"

  create_table "gift_cards", force: :cascade do |t|
    t.string "code", null: false
    t.string "labels", array: true
    t.index ["code"], name: "index_gift_cards_on_code", unique: true
  end

  create_table "gift_card_uses", force: :cascade do |t|
    t.bigint "gift_card_id", null: false
  end

  create_view "unused_gift_cards", sql_definition: <<-SQL
      SELECT * FROM gift_cards;
  SQL

  add_foreign_key "gift_card_uses", "gift_cards"
end
`;
const giftCardsCounts = "2 tables, 5 columns, 1 relationship, 1 index";

/** The table on line 2 lacks its `end`. */
const schemaWithoutAnEnd = `ActiveRecord::Schema[8.1].define(version: 1) do
  create_table "gift_cards" do |t|
    t.string "code"
end
`;

const mastodonSchema = readFileSync(
  new URL(
    "../../../../packages/core-protocol/fixtures/rails-import/mastodon/schema.rb",
    import.meta.url,
  ),
  "utf8",
);

const formatSelect = (dialog: Locator) => dialog.getByRole("combobox", { name: /^Format/ });
const databaseSelect = (dialog: Locator) => dialog.getByRole("combobox", { name: /^Database/ });
const counts = (dialog: Locator) => dialog.locator("[data-import-counts]");
const logLines = (dialog: Locator) => dialog.locator("[data-import-log]").getByRole("listitem");

test.describe("Rails schema.rb in the import dialog", () => {
  for (const side of sides) {
    test(`IM-10.7 a pasted schema.rb is read as Rails and PostgreSQL, and as another database when chosen (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await choosePastedText(page, giftCardsSchema);

      await expect(formatSelect(dialog)).toHaveValue("rails");
      await expect(databaseSelect(dialog)).toHaveValue("postgresql");
      await expect(databaseSelect(dialog).locator('option[value="sqlserver"]')).toHaveCount(0);
      await showReview(dialog);
      await expect(counts(dialog)).toHaveText(giftCardsCounts);
      await expect(logLines(dialog)).toHaveCount(2);

      await backToOptions(dialog);
      await databaseSelect(dialog).selectOption("mysql");

      await expect(formatSelect(dialog)).toHaveValue("rails");
      await expect(databaseSelect(dialog)).toHaveValue("mysql");
      await showReview(dialog);
      await expect(counts(dialog)).toHaveText(giftCardsCounts);
      await expect(logLines(dialog).filter({ hasText: "labels" })).toContainText("Line 6");
      await expect(dialog.locator("[data-import-log]")).toContainText(
        "The input is MySQL and the diagram is PostgreSQL",
      );
    });

    test(`IM-10.6 the skipped lines of a schema.rb show with their line numbers (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await choosePastedText(page, giftCardsSchema);
      await showReview(dialog);

      await expect(logLines(dialog)).toHaveCount(2);
      await expect(logLines(dialog).nth(0)).toContainText("Line 2");
      await expect(logLines(dialog).nth(0)).toContainText(
        'Skipped: enable_extension "pg_catalog.plpgsql"',
      );
      await expect(logLines(dialog).nth(1)).toContainText("Line 14");
      await expect(logLines(dialog).nth(1)).toContainText(
        'Skipped: create_view "unused_gift_cards"',
      );
      await expect(importButton(dialog)).toBeEnabled();
    });

    test(`IM-10.7 a do without its end shows its line and column, and the dialog stays on Source (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await choosePastedText(page, schemaWithoutAnEnd);

      await expect(dialog.locator("[data-import-problem]")).toContainText("line 2, column 29");
      await expectStep(dialog, "Source");
      await expect(counts(dialog)).toHaveCount(0);
      await expect(importButton(dialog)).toHaveCount(0);
    });

    test(`IM-10.7 a schema.rb dropped on the editor opens the import dialog with it read (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const tablesBefore = await tablesInStatusBar(page);

      await dropFile(page, { name: "schema.rb", text: giftCardsSchema });

      const dialog = importDialog(page);
      await expect(dialog).toBeVisible();
      await expect(dialog.locator("[data-import-file-name]")).toHaveText("schema.rb");
      await expect(formatSelect(dialog)).toHaveValue("rails");
      await showReview(dialog);
      await expect(counts(dialog)).toHaveText(giftCardsCounts);

      await importReading(dialog);
      await expectTablesInStatusBar(page, tablesBefore + 2);
    });
  }

  test("IM-10.1 Mastodon's schema.rb is uploaded and imported, and one Undo removes it", async ({
    page,
  }) => {
    await openSample(page, "real");
    const tablesBefore = await tablesInStatusBar(page);
    const relationshipsBefore = await relationshipsInStatusBar(page);

    const dialog = await readUploadedFile(page, { name: "schema.rb", text: mastodonSchema });
    await expect(databaseSelect(dialog)).toHaveValue("postgresql");
    await showReview(dialog);
    // The 230 indexes and the three composite primary keys.
    await expect(counts(dialog)).toHaveText(
      "123 tables, 1079 columns, 166 relationships, 233 indexes",
    );
    await importReading(dialog);

    await expect(page.getByText("Imported 123 tables")).toBeVisible();
    await expectTablesInStatusBar(page, tablesBefore + 123);
    await expectRelationshipsInStatusBar(page, relationshipsBefore + 166);

    await undoLastChange(page);

    await expectTablesInStatusBar(page, tablesBefore);
    await expectRelationshipsInStatusBar(page, relationshipsBefore);
  });
});
