// Undo and redo by key for every kind of change (01-canvas-editor.md, SE-04.1) on both pages: a
// drag, a column renamed, a column added, a table added, a table deleted, a paste, an import and
// an Arrange action each undo with Ctrl/Cmd+Z and redo with Ctrl/Cmd+Shift+Z. One test per kind,
// so each stands alone. That each is one history entry that undo and redo reverse exactly is
// proven in history-acceptance.test.ts.
import { expect, test, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  clickHeader,
  header,
  openSample,
  selectedTables,
  sides,
  tableCount,
  tableNames,
  uncoverLowerRightTables,
} from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

/** Two new tables, so nothing clashes with the online shop's. */
const newTablesSql = `CREATE TABLE gift_cards (
  id serial PRIMARY KEY,
  code varchar(40) NOT NULL UNIQUE
);
CREATE TABLE gift_card_uses (
  id serial PRIMARY KEY,
  gift_card_id integer NOT NULL REFERENCES gift_cards (id)
);
`;

const tablesList = (page: Page) => page.getByRole("tabpanel", { name: "Tables" });

/** A table's box rounded to whole pixels, as text. */
async function placeOf(page: Page, tableId: string): Promise<string> {
  const box = await boxOf(card(page, tableId));
  return JSON.stringify([box.x, box.y, box.width, box.height].map((value) => Math.round(value)));
}

/** What a table change shows: the status bar's counts and every drawn table's name. */
async function shownTables(page: Page): Promise<string> {
  return JSON.stringify([
    await tableCount(page).innerText(),
    (await tableNames(page).allInnerTexts()).sort(),
  ]);
}

/** What a column change shows: the status bar's counts and the orders card's rows. */
async function shownOrdersColumns(page: Page): Promise<string> {
  return JSON.stringify([
    await tableCount(page).innerText(),
    await card(page, "orders").locator("[data-column-row]").allInnerTexts(),
  ]);
}

/** Opens orders in the Tables list, its columns ready to edit. */
async function openOrdersInTablesList(page: Page) {
  await page.getByRole("tab", { name: "Tables" }).click();
  await tablesList(page)
    .getByRole("button", { name: /^orders/ })
    .click();
  await expect(tablesList(page).getByRole("list", { name: "Columns of orders" })).toBeVisible();
}

/**
 * Makes a change, then checks that Ctrl/Cmd+Z on the page brings back what was shown before it
 * and Ctrl/Cmd+Shift+Z what was shown after it. The change waits for its own result.
 */
async function expectUndoAndRedo(
  page: Page,
  shown: () => Promise<string>,
  change: () => Promise<void>,
) {
  const before = await shown();
  await change();
  const after = await shown();
  expect(after, "the change shows").not.toBe(before);
  // Out of any field, so the keys reach the editor rather than the field's own text undo.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Escape");
  await page.locator("body").press("ControlOrMeta+z");
  await expect.poll(shown, { message: "undone" }).toBe(before);
  await page.locator("body").press("ControlOrMeta+Shift+z");
  await expect.poll(shown, { message: "redone" }).toBe(after);
}

test.describe("undo and redo every change", () => {
  for (const side of sides) {
    test(`SE-04.1 a dragged table undoes with Ctrl/Cmd+Z and redoes with Ctrl/Cmd+Shift+Z (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const usersBefore = await placeOf(page, "users");
      await expectUndoAndRedo(
        page,
        () => placeOf(page, "users"),
        async () => {
          const start = await boxOf(header(page, "users"));
          await page.mouse.move(start.x + 40, start.y + 12);
          await page.mouse.down();
          await page.mouse.move(start.x + 140, start.y + 52, { steps: 10 });
          await page.mouse.up();
          await expect.poll(() => placeOf(page, "users")).not.toBe(usersBefore);
          // Settled: the drop may snap to the grid a frame after the pointer is released.
          await page.waitForTimeout(300);
        },
      );
    });

    test(`SE-04.1 a renamed column undoes with Ctrl/Cmd+Z and redoes with Ctrl/Cmd+Shift+Z (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openOrdersInTablesList(page);
      await expectUndoAndRedo(
        page,
        () => shownOrdersColumns(page),
        async () => {
          const nameField = tablesList(page).getByRole("textbox", { name: "Name of column note" });
          await nameField.fill("order_note");
          await nameField.press("Tab");
          await expect(
            card(page, "orders").locator("[data-column-row]").getByText("order_note"),
          ).toBeVisible();
        },
      );
    });

    test(`SE-04.1 an added column undoes with Ctrl/Cmd+Z and redoes with Ctrl/Cmd+Shift+Z (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openOrdersInTablesList(page);
      const ordersRows = card(page, "orders").locator("[data-column-row]");
      await expect(ordersRows).toHaveCount(6);
      await expectUndoAndRedo(
        page,
        () => shownOrdersColumns(page),
        async () => {
          await tablesList(page).getByRole("button", { name: "Add column" }).click();
          await expect(ordersRows).toHaveCount(7);
        },
      );
    });

    test(`SE-04.1 a table added with T undoes with Ctrl/Cmd+Z and redoes with Ctrl/Cmd+Shift+Z (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await expectUndoAndRedo(
        page,
        () => shownTables(page),
        async () => {
          await page.keyboard.press("t");
          await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
        },
      );
    });

    test(`SE-04.1 a deleted table undoes with Ctrl/Cmd+Z and redoes with Ctrl/Cmd+Shift+Z (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      await expectUndoAndRedo(
        page,
        () => shownTables(page),
        async () => {
          await clickHeader(page, "reviews");
          await page.keyboard.press("Delete");
          await expect(card(page, "reviews")).toHaveCount(0);
          await expect(tableCount(page)).toContainText(/(^|\D)16 tables/);
        },
      );
    });

    test(`SE-04.1 a paste undoes with Ctrl/Cmd+Z and redoes with Ctrl/Cmd+Shift+Z (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await expectUndoAndRedo(
        page,
        () => shownTables(page),
        async () => {
          await clickHeader(page, "orders");
          await page.keyboard.press("ControlOrMeta+c");
          await page.keyboard.press("ControlOrMeta+v");
          await expect(tableNames(page).getByText("orders_copy", { exact: true })).toBeVisible();
          await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
        },
      );
    });

    test(`SE-04.1 an import undoes with Ctrl/Cmd+Z and redoes with Ctrl/Cmd+Shift+Z (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.getByRole("tab", { name: "Tables" }).click();
      const giftCardRows = tablesList(page).getByRole("button", { name: /^gift_cards/ });
      await expectUndoAndRedo(
        page,
        async () =>
          JSON.stringify([await tableCount(page).innerText(), await giftCardRows.count()]),
        async () => {
          await page.keyboard.press("ControlOrMeta+i");
          const dialog = page.getByRole("dialog", { name: "Import" });
          await expect(dialog).toBeVisible();
          await dialog.getByLabel("SQL, DBML, schema.rb or diagram file").fill(newTablesSql);
          await dialog.getByRole("button", { name: "Read" }).click();
          await expect(dialog.locator("[data-import-counts]")).toBeVisible();
          await dialog.getByRole("button", { name: "Import", exact: true }).click();
          await expect(dialog).toBeHidden();
          await expect(tableCount(page)).toContainText(/(^|\D)19 tables/);
          await expect(giftCardRows).toHaveCount(1);
        },
      );
    });

    test(`SE-04.1 an Arrange action undoes with Ctrl/Cmd+Z and redoes with Ctrl/Cmd+Shift+Z (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      const arrangedTableIds = ["users", "products", "reviews"];
      const tops = async () =>
        JSON.stringify(
          await Promise.all(
            arrangedTableIds.map(async (tableId) =>
              Math.round((await boxOf(card(page, tableId))).y),
            ),
          ),
        );
      await expectUndoAndRedo(page, tops, async () => {
        await clickHeader(page, "users");
        await clickHeader(page, "products", ["Shift"]);
        await clickHeader(page, "reviews", ["Shift"]);
        await expect(selectedTables(page).getByRole("heading")).toHaveText("3 tables selected");
        await page
          .getByRole("group", { name: "Arrange" })
          .getByRole("button", { name: "Align tops" })
          .click();
        await expect.poll(async () => new Set(JSON.parse(await tops())).size).toBe(1);
      });
    });
  }
});
