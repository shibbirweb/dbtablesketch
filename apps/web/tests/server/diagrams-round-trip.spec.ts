// A diagram saved through the editor of the server build reopens the same after a reload (the
// Playwright half of SV-06.8; the Rust half, a new AppState on the same SQLite file, is in
// crates/dbtablesketch-server/tests/diagram_list.rs). The edits use the static tests' own steps:
// a table dragged by its header (SE-01.4, CV-14.1), a column renamed in the Tables list (SE-04.1)
// and a table added with T and named (TB-01.1, TB-01.3), against the real binary on its own fresh
// server (server-fixture.ts).
import type { Page } from "@playwright/test";

import { card, emptyCanvasPoint, header, tableCount } from "../e2e/canvas-behavior-pages";
import { nodePosition, tableNode } from "../e2e/canvas-diagrams";
import {
  onlineShopId,
  onlineShopText,
  openOnlineShopFromServer,
  storedDocument,
  type StoredDocument,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const addedTableName = "audit_log";
const renamedColumnName = "order_note";
/** The online shop's place of users in its layout, before the drag. */
const usersStartPosition = { x: 40, y: 70 };

/**
 * Opens the diagram at 100%, its top left near the canvas's, as the static tests' openSample
 * does: fitted to the view the canvas draws the tables without their column rows. The saved view
 * is written before every load, so the reload opens the same view.
 */
async function openAtFullSize(page: Page): Promise<void> {
  const layout = (JSON.parse(onlineShopText) as StoredDocument).layout.tables;
  const positions = Object.values(layout);
  const savedView = {
    x: 48 - Math.min(...positions.map((position) => position.x)),
    y: 72 - Math.min(...positions.map((position) => position.y)),
    zoom: 1,
  };
  await page.addInitScript(({ key, view }) => localStorage.setItem(key, JSON.stringify(view)), {
    key: `dbtablesketch.viewport.${onlineShopId}`,
    view: savedView,
  });
  await openOnlineShopFromServer(page);
}

const tablesPanel = (page: Page) => page.getByRole("tabpanel", { name: "Tables" });

function tableNamed(document: StoredDocument, tableName: string) {
  return document.schema.tables.find((table) => table.name === tableName);
}

/** Drags users by its header, inside its group; answers its new place on the canvas. */
async function dragUsers(page: Page): Promise<{ x: number; y: number }> {
  const users = tableNode(page, "users");
  const before = await nodePosition(users);
  const usersHeader = (await header(page, "users").boundingBox())!;
  await page.mouse.move(usersHeader.x + 40, usersHeader.y + 12);
  await page.mouse.down();
  await page.mouse.move(usersHeader.x + 40 + 60, usersHeader.y + 12 + 60, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => nodePosition(users)).not.toEqual(before);
  return nodePosition(users);
}

/** Opens orders in the Tables list and renames its column note. */
async function renameOrdersNote(page: Page): Promise<void> {
  await page.getByRole("tab", { name: "Tables" }).click();
  await tablesPanel(page)
    .getByRole("button", { name: /^orders/ })
    .click();
  await expect(tablesPanel(page).getByRole("list", { name: "Columns of orders" })).toBeVisible();
  const nameField = tablesPanel(page).getByRole("textbox", { name: "Name of column note" });
  await nameField.fill(renamedColumnName);
  await nameField.press("Tab");
  await expect(
    card(page, "orders").locator("[data-column-row]").getByText(renamedColumnName),
  ).toBeVisible();
}

/**
 * Adds a table with T in the middle of the view and names it. A click on empty canvas first takes
 * the focus out of the Tables list (Tab left it in the column's type field), as T is a canvas key.
 */
async function addNamedTable(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  const spot = await emptyCanvasPoint(page);
  await page.mouse.click(spot.x, spot.y);
  await page.keyboard.press("t");
  const nameField = page.getByRole("textbox", { name: "Name", exact: true });
  await expect(nameField).toBeFocused();
  await nameField.fill(addedTableName);
  await nameField.press("Enter");
  await expect(tableNode(page, addedTableName)).toBeVisible();
  await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
}

test("SV-06.8 a table added, a column renamed and a table moved are saved to the server and there after a reload", async ({
  page,
}) => {
  await openAtFullSize(page);

  const movedUsers = await dragUsers(page);
  await renameOrdersNote(page);
  await addNamedTable(page);

  // Save, then wait until the editor reads saved.
  await page.keyboard.press("Escape");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);

  // The server holds all three, not only this tab's recovery draft.
  const { revision, document } = await storedDocument(page);
  expect(revision).toBeGreaterThan(1);
  expect(tableNamed(document, addedTableName)).toBeDefined();
  const orderColumns = tableNamed(document, "orders")!.columns;
  expect(orderColumns.find((column) => column.id === "orders.note")?.name).toBe(renamedColumnName);
  const storedUsers = document.layout.tables.users!;
  expect(storedUsers).not.toMatchObject(usersStartPosition);

  await page.reload();
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
  await expect(tableNode(page, addedTableName)).toBeVisible();
  await expect(
    card(page, "orders").locator("[data-column-row]").getByText(renamedColumnName),
  ).toBeVisible();
  await expect(
    card(page, "orders").locator("[data-column-row]").getByText("note", { exact: true }),
  ).toHaveCount(0);
  expect(await nodePosition(tableNode(page, "users"))).toEqual(movedUsers);

  // Reopened, nothing changed: the server still holds the saved revision.
  expect((await storedDocument(page)).revision).toBe(revision);
});
