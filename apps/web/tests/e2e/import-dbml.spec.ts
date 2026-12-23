// DBML in the import dialog (IM-09): the same steps on the design preview and the real editor, each
// on the online shop (PostgreSQL), then `.dbml` and `schema.rb` files by File > Open and by drop on
// the start page (PG-09.1), and a `dbml.wasm` that cannot be fetched at first.
import { expect, test, type Locator, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { openSample, sides } from "./canvas-behavior-pages";
import { moduleUrlPattern } from "./core-wasm-pages";
import {
  downloadWithSaveAs,
  dropFile,
  openBlogFromTheList,
  openFromThisDevice,
  withoutFileSystemAccess,
} from "./diagram-files";
import {
  backButton,
  backToOptions,
  choosePastedText,
  expectStep,
  nextButton,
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

test.use({ viewport: { width: 1600, height: 1000 } });

/** Two new tables in a group, one linked to the other, and a sticky note. */
const giftCardsDbml = `Table gift_cards {
  id bigint [pk]
  code varchar(40) [not null]
}

Table gift_card_uses {
  id bigint [pk]
  gift_card_id bigint [not null, ref: > gift_cards.id]
}

TableGroup gifts {
  gift_cards
  gift_card_uses
}

Note gift_reminder {
  'Gift cards never expire'
}
`;
const giftCardsCounts = "2 tables, 4 columns, 1 relationship, 0 indexes, 1 group, 1 note";

/** A partial on line 1 and a view on line 9, which the diagram does not hold. */
const dbmlWithLeftOutBlocks = `TablePartial timestamps {
  created_at timestamp
}

Table gift_cards {
  id bigint [pk]
}

DiagramView gifts {
  Tables { * }
}
`;

/** The settings of the column on line 3 are never closed. */
const dbmlWithAnError = `Table gift_cards {
  id bigint [pk]
  code varchar(40) [not null
}
`;

const schemaRb = `ActiveRecord::Schema[8.1].define(version: 2026_12_01_000000) do
  create_table "gift_cards", force: :cascade do |t|
    t.string "code", null: false
  end
end
`;

const formatSelect = (dialog: Locator) => dialog.getByRole("combobox", { name: /^Format/ });
const databaseSelect = (dialog: Locator) => dialog.getByRole("combobox", { name: /^Database/ });
const counts = (dialog: Locator) => dialog.locator("[data-import-counts]");
const problem = (dialog: Locator) => dialog.locator("[data-import-problem]");
const logLines = (dialog: Locator) => dialog.locator("[data-import-log]").getByRole("listitem");

const giftsRegion = (page: Page) =>
  page.locator("[data-group-region]").filter({ hasText: "gifts" });
const giftNote = (page: Page) =>
  page.locator("[data-note-node]").filter({ hasText: "Gift cards never expire" });

/** Shows the whole diagram, so everything on it is drawn. */
async function showWholeDiagram(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Shift+1");
}

/** File > Open > This device, with this file chosen. */
async function openFromTheFileMenu(page: Page, file: { name: string; text: string }) {
  const chooser = page.waitForEvent("filechooser");
  await openFromThisDevice(page);
  await (
    await chooser
  ).setFiles({ name: file.name, mimeType: "text/plain", buffer: Buffer.from(file.text) });
}

test.describe("DBML in the import dialog", () => {
  for (const side of sides) {
    test(`IM-09.7 a pasted DBML text shows its format, database and counts (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await choosePastedText(page, giftCardsDbml);

      await expect(formatSelect(dialog)).toHaveValue("dbml");
      await expect(databaseSelect(dialog)).toHaveValue("postgresql");
      await showReview(dialog);
      await expect(counts(dialog)).toHaveText(giftCardsCounts);
      await expect(importButton(dialog)).toBeEnabled();

      await backToOptions(dialog);
      await databaseSelect(dialog).selectOption("mysql");

      await expect(formatSelect(dialog)).toHaveValue("dbml");
      await expect(databaseSelect(dialog)).toHaveValue("mysql");
      await showReview(dialog);
      await expect(counts(dialog)).toHaveText(giftCardsCounts);
    });

    test(`IM-09.7 a syntax error shows its line and column, and the dialog stays on Source (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await choosePastedText(page, dbmlWithAnError);

      await expect(problem(dialog)).toHaveText("Line 3, column 20: This [ has no closing ].");
      await expectStep(dialog, "Source");
      await expect(counts(dialog)).toHaveCount(0);
      await expect(importButton(dialog)).toHaveCount(0);
    });

    test(`IM-09.6 the blocks a diagram does not hold are listed with their lines, and the rest imports (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const tablesBefore = await tablesInStatusBar(page);
      const dialog = await choosePastedText(page, dbmlWithLeftOutBlocks);
      await showReview(dialog);

      await expect(counts(dialog)).toHaveText("1 table, 1 column, 0 relationships, 0 indexes");
      await expect(logLines(dialog)).toHaveCount(2);
      await expect(logLines(dialog).nth(0)).toContainText("Line 1");
      await expect(logLines(dialog).nth(0)).toContainText("Skipped: TablePartial timestamps");
      await expect(logLines(dialog).nth(1)).toContainText("Line 9");
      await expect(logLines(dialog).nth(1)).toContainText("Skipped: DiagramView gifts");

      await importReading(dialog);
      await expectTablesInStatusBar(page, tablesBefore + 1);
    });

    test(`IM-09.5 a group and a note land on the canvas, and one Undo removes them with the tables (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const tablesBefore = await tablesInStatusBar(page);
      const relationshipsBefore = await relationshipsInStatusBar(page);
      const dialog = await choosePastedText(page, giftCardsDbml);
      await showReview(dialog);
      await expect(counts(dialog)).toHaveText(giftCardsCounts);

      await importReading(dialog);

      await expectTablesInStatusBar(page, tablesBefore + 2);
      await expectRelationshipsInStatusBar(page, relationshipsBefore + 1);
      await showWholeDiagram(page);
      await expect(giftsRegion(page)).toHaveCount(1);
      await expect(giftNote(page)).toHaveCount(1);

      await undoLastChange(page);

      await expectTablesInStatusBar(page, tablesBefore);
      await expectRelationshipsInStatusBar(page, relationshipsBefore);
      await expect(giftsRegion(page)).toHaveCount(0);
      await expect(giftNote(page)).toHaveCount(0);
    });

    test(`IM-09.7 a .dbml file is read by upload and by a drop on the editor (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const file = { name: "gift-cards.dbml", text: giftCardsDbml };
      const uploadDialog = await readUploadedFile(page, file);
      await expect(formatSelect(uploadDialog)).toHaveValue("dbml");
      await backButton(uploadDialog).click();
      await expect(uploadDialog.locator("[data-import-file-input]")).toHaveAttribute(
        "accept",
        /\.dbml/,
      );
      await nextButton(uploadDialog).click();
      await showReview(uploadDialog);
      await expect(counts(uploadDialog)).toHaveText(giftCardsCounts);
      await uploadDialog.getByRole("button", { name: "Cancel" }).click();
      await expect(uploadDialog).toBeHidden();

      await dropFile(page, file);

      const dialog = importDialog(page);
      await expect(dialog.locator("[data-import-file-name]")).toHaveText("gift-cards.dbml");
      await expect(formatSelect(dialog)).toHaveValue("dbml");
      await showReview(dialog);
      await expect(counts(dialog)).toHaveText(giftCardsCounts);
    });
  }

  test("IM-09.7 while dbml.wasm loads the dialog shows Reading; when it cannot load it says so, and reading again works", async ({
    page,
  }) => {
    let failFirstRequest: () => void = () => {};
    const firstRequestFails = new Promise<void>((resolve) => {
      failFirstRequest = resolve;
    });
    let moduleRequests = 0;
    await page.route(
      (url) => moduleUrlPattern("dbml").test(url.pathname),
      async (route) => {
        moduleRequests += 1;
        if (moduleRequests === 1) {
          await firstRequestFails;
          await route.abort("internetdisconnected");
          return;
        }
        await route.continue();
      },
    );
    await openSample(page, "real");
    const tablesBefore = await tablesInStatusBar(page);
    const dialog = await choosePastedText(page, giftCardsDbml);

    await expect.poll(() => moduleRequests).toBe(1);
    await expect(dialog.getByRole("status")).toHaveText("Reading...");
    failFirstRequest();

    await expect(problem(dialog)).toHaveText(
      "The part of the app that reads DBML could not be loaded. Check your connection, then read the text again.",
    );
    await expectStep(dialog, "Source");
    await expect(importButton(dialog)).toHaveCount(0);
    await expectTablesInStatusBar(page, tablesBefore);

    await nextButton(dialog).click();
    await showReview(dialog);

    await expect(counts(dialog)).toHaveText(giftCardsCounts);
    expect(moduleRequests).toBe(2);
  });
});

test.describe("opening files the core reads", () => {
  test("IM-09.7 PG-09.1 a .dbml file opens as a new diagram by File > Open and by drop, and Save as writes a file of its own", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await openFromTheFileMenu(page, { name: "gift-cards.dbml", text: giftCardsDbml });

    await expect(page.getByTestId("editor-title")).toHaveText("gift-cards");
    await expectTablesInStatusBar(page, 2);
    const saved = JSON.parse(await downloadWithSaveAs(page)) as {
      name: string;
      schema: { tables: { name: string }[]; groups: { name: string }[]; notes: unknown[] };
    };
    expect(saved.name).toBe("gift-cards");
    expect(saved.schema.tables.map((table) => table.name).sort()).toEqual([
      "gift_card_uses",
      "gift_cards",
    ]);
    expect(saved.schema.groups.map((group) => group.name)).toEqual(["gifts"]);
    expect(saved.schema.notes).toHaveLength(1);

    await page.goto(`${basePath}/`);
    await dropFile(page, { name: "dropped-cards.dbml", text: giftCardsDbml });
    await expect(page.getByTestId("editor-title")).toHaveText("dropped-cards");
    await expectTablesInStatusBar(page, 2);
  });

  test("IM-09.7 a .dbml file with a syntax error is refused with its line and column, and nothing opens", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await page.goto(`${basePath}/`);
    await dropFile(page, { name: "gift-cards.dbml", text: dbmlWithAnError });

    await expect(page.getByText("The file could not be opened")).toBeVisible();
    await expect(page.getByText("Line 3, column 20: This [ has no closing ].")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
  });

  test("PG-09.1 a schema.rb opens by File > Open as a new diagram named after it", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await openFromTheFileMenu(page, { name: "schema.rb", text: schemaRb });

    await expect(page.getByTestId("editor-title")).toHaveText("schema");
    await expect(page.getByRole("contentinfo")).toContainText(/(^|\D)1 table(\D|$)/);
  });
});
