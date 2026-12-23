// Imports into a diagram that has tables, on the design preview and the real editor's online shop
// (PostgreSQL): foreign keys link to tables on the canvas (IM-13), our own files bring their groups,
// enums and notes (IM-11), and the new tables stand clear of everything else (CV-06). Types of
// another database and the grid are read from the real editor's canvas and saved file.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { card, openSample, sides } from "./canvas-behavior-pages";
import { blogFileText, downloadWithSaveAs, withoutFileSystemAccess } from "./diagram-files";
import {
  expectRelationshipsInStatusBar,
  expectTablesInStatusBar,
  groupFolder,
  importReading,
  readPastedSql,
  readUploadedFile,
  showReview,
  relationshipsInStatusBar,
  searchTablesList,
  tableNamed,
  tableRows,
  tablesInStatusBar,
  undoLastChange,
} from "./import-dialog-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

/** `users` is on the shop's canvas, `shops` is nowhere. */
const giftCardsSql = `CREATE TABLE gift_cards (
  id bigint PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id),
  shop_id bigint REFERENCES shops (id)
);`;

/** Tables linked in a row, wider than the canvas from its middle on. */
const invoicesSql = `CREATE TABLE customers (id bigint PRIMARY KEY, email text NOT NULL);
CREATE TABLE invoices (id bigint PRIMARY KEY, customer_id bigint REFERENCES customers (id));
CREATE TABLE invoice_lines (id bigint PRIMARY KEY, invoice_id bigint REFERENCES invoices (id));
CREATE TABLE refunds (id bigint PRIMARY KEY, invoice_line_id bigint REFERENCES invoice_lines (id));`;

type DiagramFile = {
  dialect: string;
  schema: {
    enums: unknown[];
    tables: { id: string; name: string; group_id: string | null; columns: { type: unknown }[] }[];
    groups: unknown[];
    notes: unknown[];
  };
  layout: {
    tables: Record<string, { x: number; y: number }>;
    groups: Record<string, unknown>;
    notes: Record<string, unknown>;
  };
};

/** The blog file as `gift_cards` and `gift_card_uses`, one linked to the other. */
function giftCardsDiagram(): DiagramFile {
  const diagram = JSON.parse(blogFileText) as DiagramFile;
  diagram.schema.tables[0]!.name = "gift_cards";
  diagram.schema.tables[1]!.name = "gift_card_uses";
  return diagram;
}

/** A PostgreSQL file: both tables in a group, a note, and an enum `gift_cards`' second column has. */
function giftCardsFile(names: { group: string; enum: string }) {
  const diagram = giftCardsDiagram();
  const { schema, layout } = diagram;
  schema.enums = [
    {
      id: "gift-enum",
      schema_id: null,
      name: names.enum,
      values: [
        { name: "active", comment: "" },
        { name: "used", comment: "" },
      ],
      comment: "",
    },
  ];
  schema.tables[0]!.columns[1]!.type = { enum_id: "gift-enum", array_dims: 0 };
  schema.groups = [{ id: "gift-group", name: names.group, color: "#16a34a", comment: "" }];
  for (const table of schema.tables) {
    table.group_id = "gift-group";
  }
  schema.notes = [
    {
      id: "gift-note",
      name: null,
      content: "Gift cards never expire.",
      color: "yellow",
      font_size: "m",
      group_id: null,
    },
  ];
  layout.groups = {
    "gift-group": { x: -20, y: -50, width: 640, height: 250, collapsed: false },
  };
  layout.notes = { "gift-note": { x: 0, y: 220, width: 240, height: 120 } };
  return { name: "gift-cards.dbts.json", text: JSON.stringify(diagram) };
}

/** The type the second column of `gift_cards` shows, once its row has brought it into view. */
async function shownGiftCardType(page: Page) {
  await searchTablesList(page, "gift_card");
  await tableRows(page, "gift_cards").click();
  return tableNamed(page, "gift_cards").getByTestId("column-type").nth(1);
}

const canvasRegion = (page: Page) => page.getByRole("region", { name: "Diagram canvas" });

/** Whether the table's whole card is inside the canvas on screen. */
async function isWhollyInView(page: Page, tableName: string): Promise<boolean> {
  const canvasBox = await canvasRegion(page).boundingBox();
  const tables = tableNamed(page, tableName);
  const tableBox = (await tables.count()) === 1 ? await tables.boundingBox() : null;
  return (
    canvasBox !== null &&
    tableBox !== null &&
    tableBox.x >= canvasBox.x &&
    tableBox.y >= canvasBox.y &&
    tableBox.x + tableBox.width <= canvasBox.x + canvasBox.width &&
    tableBox.y + tableBox.height <= canvasBox.y + canvasBox.height
  );
}

/** The saved position of every table, by name. */
async function savedPositions(page: Page): Promise<Record<string, { x: number; y: number }>> {
  const { schema, layout } = JSON.parse(await downloadWithSaveAs(page)) as DiagramFile;
  return Object.fromEntries(
    schema.tables.map((table) => {
      const { x, y } = layout.tables[table.id]!;
      return [table.name, { x, y }];
    }),
  );
}

for (const side of sides) {
  test.describe(`imports into the online shop on the ${side} page`, () => {
    test(`IM-13.1 IM-13.2 IM-13.4 a foreign key links to a table on the canvas, one without its table is listed, and one Undo removes both (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const tablesBefore = await tablesInStatusBar(page);
      const relationshipsBefore = await relationshipsInStatusBar(page);
      const dialog = await readPastedSql(page, giftCardsSql);
      await showReview(dialog);

      await expect(dialog.locator("[data-import-counts]")).toHaveText(
        "1 table, 3 columns, 1 relationship, 0 indexes",
      );
      const logLines = dialog.locator("[data-import-log]").getByRole("listitem");
      await expect(logLines).toHaveCount(2);
      await expect(logLines.nth(0)).toContainText("Line 3");
      await expect(logLines.nth(0)).toContainText(
        "Foreign key from gift_cards to users links to the table on the canvas",
      );
      await expect(logLines.nth(1)).toContainText("Line 4");
      await expect(logLines.nth(1)).toContainText(
        "Foreign key on gift_cards refers to table shops, which is not defined",
      );

      await importReading(dialog);
      await expectTablesInStatusBar(page, tablesBefore + 1);
      await expectRelationshipsInStatusBar(page, relationshipsBefore + 1);

      await undoLastChange(page);
      await expectTablesInStatusBar(page, tablesBefore);
      await expectRelationshipsInStatusBar(page, relationshipsBefore);
    });

    test(`CV-06.1 an imported table that links to users touches no other table, group or note (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await importReading(await readPastedSql(page, giftCardsSql));

      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press("Shift+1");
      // Whatever the real canvas leaves out is out of view, so it cannot touch a table in view.
      await expect.poll(() => isWhollyInView(page, "gift_cards")).toBe(true);

      const { otherCount, touching } = await tableNamed(page, "gift_cards").evaluate(
        (giftCards) => {
          const imported = giftCards.getBoundingClientRect();
          const others = [
            ...document.querySelectorAll<HTMLElement>(
              "[data-table-node], [data-group-region], [data-note-node]",
            ),
          ].filter((element) => element !== giftCards);
          const isTouching = (element: HTMLElement) => {
            const box = element.getBoundingClientRect();
            return (
              box.left <= imported.right &&
              box.right >= imported.left &&
              box.top <= imported.bottom &&
              box.bottom >= imported.top
            );
          };
          return {
            otherCount: others.length,
            touching: others.filter(isTouching).map((element) => ({ ...element.dataset })),
          };
        },
      );
      expect(otherCount).toBeGreaterThan(5);
      expect(touching).toEqual([]);
    });

    test(`IM-11.1 a diagram file adds its tables, group, enum, note and relationship (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const tablesBefore = await tablesInStatusBar(page);
      const relationshipsBefore = await relationshipsInStatusBar(page);
      const dialog = await readUploadedFile(
        page,
        giftCardsFile({ group: "Gifts", enum: "gift_card_state" }),
      );
      await expect(dialog.getByRole("combobox", { name: /^Format/ })).toBeVisible();
      await expect(dialog.getByRole("radio", { name: /^Keep both/ })).toHaveCount(0);
      await showReview(dialog);
      await expect(dialog.locator("[data-import-counts]")).toHaveText(
        "2 tables, 4 columns, 1 relationship, 1 index, 1 group, 1 note",
      );

      await importReading(dialog);

      await expectTablesInStatusBar(page, tablesBefore + 2);
      await expectRelationshipsInStatusBar(page, relationshipsBefore + 1);
      const enumType = await shownGiftCardType(page);
      await expect(groupFolder(page, "Gifts", 2)).toBeVisible();
      await expect(enumType).toHaveText("gift_card_state");
      await expect(enumType).toHaveAttribute("title", "gift_card_state: active, used");
      await expect(
        page.locator("[data-note-node]").filter({ hasText: "Gift cards never expire." }),
      ).toHaveCount(1);
    });

    test(`IM-11.2 Keep both gives a clashing group and enum a new name (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await readUploadedFile(
        page,
        giftCardsFile({ group: "Accounts", enum: "payment_method" }),
      );
      await expect(dialog.locator("[data-import-conflicting-groups]")).toHaveText(
        "These groups already exist: Accounts",
      );
      await expect(dialog.locator("[data-import-conflicting-enums]")).toHaveText(
        "These enums already exist: payment_method",
      );
      await expect(dialog.getByText("Imported objects get a new name")).toBeVisible();
      await expect(dialog.getByText("Existing objects are replaced")).toBeVisible();
      await expect(dialog.getByRole("radio", { name: /^Keep both/ })).toBeChecked();

      await importReading(dialog);

      const enumType = await shownGiftCardType(page);
      await expect(groupFolder(page, "Accounts_copy", 2)).toBeVisible();
      await expect(enumType).toHaveAttribute("title", "payment_method_copy: active, used");
      await searchTablesList(page, "users");
      await expect(groupFolder(page, "Accounts", 1)).toBeVisible();
    });

    test(`IM-11.2 Override replaces a clashing group and enum (${side})`, async ({ page }) => {
      await openSample(page, side);
      const dialog = await readUploadedFile(
        page,
        giftCardsFile({ group: "Accounts", enum: "payment_method" }),
      );
      await dialog.getByText("Override existing", { exact: true }).click();

      await importReading(dialog);

      const enumType = await shownGiftCardType(page);
      await expect(groupFolder(page, "Accounts", 2)).toBeVisible();
      await expect(enumType).toHaveAttribute("title", "payment_method: active, used");
      // The shop's own column has the file's values, and `users` is in no group any more.
      await searchTablesList(page, "users");
      await expect(tableRows(page, "users")).toHaveCount(1);
      await expect(groupFolder(page, "Accounts", 1)).toHaveCount(0);
      await searchTablesList(page, "payments");
      await tableRows(page, "payments").click();
      await expect(
        card(page, "payments")
          .locator('[data-column-row="payments.method"]')
          .getByTestId("column-type"),
      ).toHaveAttribute("title", "payment_method: active, used");
    });
  });
}

test("IM-11.4 a MySQL diagram file takes the types of the PostgreSQL diagram it goes into", async ({
  page,
}) => {
  const diagram = giftCardsDiagram();
  diagram.dialect = "mysql";
  diagram.schema.tables[0]!.columns[1]!.type = { name: "year", params: [], array_dims: 0 };
  await openSample(page, "real");
  const dialog = await readUploadedFile(page, {
    name: "gift-cards.dbts.json",
    text: JSON.stringify(diagram),
  });
  await showReview(dialog);
  await expect(dialog.locator("[data-import-log]").getByRole("listitem")).toHaveText([
    "gift_cards.email changed from year to smallint, the nearest PostgreSQL type",
  ]);

  await importReading(dialog);

  await expect(await shownGiftCardType(page)).toHaveText("smallint");
  await expect(page.getByTestId("status-bar")).toContainText("PostgreSQL");
});

test("CV-06.2 CV-06.3 an import into an empty diagram is wholly in view and on the grid, and Reset all positions moves nothing", async ({
  page,
}) => {
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  await page.getByRole("button", { name: "New diagram" }).click();
  const newDiagram = page.getByRole("dialog", { name: "New diagram" });
  await newDiagram.getByRole("radio", { name: "PostgreSQL" }).check();
  await newDiagram.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/[^/]+$`));
  await expect(canvasRegion(page)).toBeVisible();

  await importReading(await readPastedSql(page, invoicesSql));

  await expectTablesInStatusBar(page, 4);
  for (const tableName of ["customers", "invoices", "invoice_lines", "refunds"]) {
    await expect.poll(() => isWhollyInView(page, tableName), { message: tableName }).toBe(true);
  }
  const imported = await savedPositions(page);
  expect(Object.keys(imported)).toHaveLength(4);
  expect(imported.customers).toEqual({ x: 84, y: 84 });
  for (const { x, y } of Object.values(imported)) {
    expect([x % 12, y % 12]).toEqual([0, 0]);
  }

  await page.getByRole("button", { name: "More canvas options" }).click();
  await page.getByRole("menuitem", { name: "Reset all positions…" }).click();
  const resetDialog = page.getByRole("dialog", {
    name: "Are you sure you want to reset all positions?",
  });
  await resetDialog.getByRole("button", { name: "Reset all positions" }).click();
  await expect(resetDialog).toHaveCount(0);
  expect(await savedPositions(page)).toEqual(imported);
});
