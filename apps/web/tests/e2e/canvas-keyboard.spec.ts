// Keys on and between tables (TH-04.2, D4, D7), the same steps on the design preview and on the
// real editor: Tab and Shift+Tab move between tables in reading order (top to bottom, then left
// to right) and pan to a table out of view, the first table's Shift+Tab leaves the tables
// backward, arrows move a table reached by Tab, Enter opens it in the Tables list and
// Shift+Enter adds it to the selection. A table's comment icons are Tab stops right after it.
//
// The online shop's tables in reading order: payments, coupons; user_profiles, users, orders,
// order_items; audit_events; categories, products, reviews, archived_orders; shipment_events,
// shipments, warehouses, supplier_warehouses, suppliers; customer_loyalty_program_memberships.
import { expect, test, type Page } from "@playwright/test";

import { boxOf, card, openSample, selectedTables, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

/** Focuses a table as Tab would: its card on the preview, the node holding it on the real page. */
async function focusTable(page: Page, tableId: string) {
  await expect(card(page, tableId)).toBeVisible();
  await page.evaluate((wantedTableId) => {
    const tableCard = document.querySelector<HTMLElement>(`[data-table-node="${wantedTableId}"]`);
    const focusStop = tableCard?.closest<HTMLElement>(".svelte-flow__node") ?? tableCard;
    focusStop?.focus({ preventScroll: true });
  }, tableId);
  await expect.poll(() => focusedTableId(page)).toBe(tableId);
}

/** The table that has focus (its card or the node holding it), or null. */
async function focusedTableId(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const focused = document.activeElement;
    if (!(focused instanceof HTMLElement)) {
      return null;
    }
    const tableCard = focused.matches("[data-table-node]")
      ? focused
      : focused.matches(".svelte-flow__node")
        ? focused.querySelector<HTMLElement>("[data-table-node]")
        : null;
    return tableCard?.dataset.tableNode ?? null;
  });
}

/** The editor region focus is in. */
async function focusedRegion(page: Page): Promise<string | null> {
  return page.evaluate(
    () =>
      document.activeElement?.closest<HTMLElement>("[data-editor-region]")?.dataset.editorRegion ??
      null,
  );
}

/** Whether a table is drawn wholly inside the canvas region on screen. */
async function isInsideCanvas(page: Page, tableId: string): Promise<boolean> {
  return page.evaluate((wantedTableId) => {
    const canvasRegion = document.querySelector("[data-editor-region=canvas]");
    const tableCard = document.querySelector(`[data-table-node="${wantedTableId}"]`);
    if (!canvasRegion || !tableCard) {
      return false;
    }
    const canvasBox = canvasRegion.getBoundingClientRect();
    const tableBox = tableCard.getBoundingClientRect();
    return (
      tableBox.left >= canvasBox.left - 1 &&
      tableBox.top >= canvasBox.top - 1 &&
      tableBox.right <= canvasBox.right + 1 &&
      tableBox.bottom <= canvasBox.bottom + 1
    );
  }, tableId);
}

/** Closes the Issues panel (open by default on a wide screen), so the canvas is wider. */
async function closeIssuesPanel(page: Page) {
  const issuesToggle = page.getByRole("button", { name: "Toggle the issues panel" });
  if ((await issuesToggle.getAttribute("aria-pressed")) === "true") {
    await issuesToggle.click();
  }
  await expect(page.getByRole("complementary", { name: "Issues" })).toHaveCount(0);
}

/** The table whose comment icon has focus, or null. */
async function focusedCommentIconTableId(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const focused = document.activeElement;
    if (!focused?.matches("[data-table-comment-icon], [data-column-comment-icon]")) {
      return null;
    }
    return focused.closest<HTMLElement>("[data-table-node]")?.dataset.tableNode ?? null;
  });
}

/** Tab to the next of a table's own comment icons (its table's first, then its columns'). */
async function tabToCommentIcon(page: Page, tableId: string) {
  await page.keyboard.press("Tab");
  await expect.poll(() => focusedCommentIconTableId(page)).toBe(tableId);
}

async function pressAndExpectTable(page: Page, key: string, tableId: string) {
  await page.keyboard.press(key);
  await expect.poll(() => focusedTableId(page)).toBe(tableId);
}

const openTableInList = (page: Page, tableId: string) =>
  page
    .getByRole("tabpanel", { name: "Tables" })
    .locator(`[data-table-item="${tableId}"]`)
    .getByRole("button", { expanded: true });

for (const side of sides) {
  test.describe(`canvas keys on the ${side} page`, () => {
    test(`TH-04.2 Tab moves between tables in reading order and pans to one out of view (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await closeIssuesPanel(page);
      // At 100% (the preview opens fitted to the view), so the diagram is wider than the view.
      await page.keyboard.press("ControlOrMeta+0");
      await expect.poll(async () => Math.round((await boxOf(card(page, "users"))).width)).toBe(240);
      await focusTable(page, "users");

      // From users to the last table: rows top to bottom, each left to right, a table's comment
      // icons right after it (users: the table's and email's), each table wholly in view once
      // it has focus, and at least one out of view before.
      const tablesFromUsers: [tableId: string, commentIconCount: number][] = [
        ["users", 2],
        ["orders", 2],
        ["order_items", 0],
        ["audit_events", 1],
        ["categories", 0],
        ["products", 1],
        ["reviews", 0],
        ["archived_orders", 1],
        ["shipment_events", 0],
        ["shipments", 1],
        ["warehouses", 0],
        ["supplier_warehouses", 1],
        ["suppliers", 0],
        ["customer_loyalty_program_memberships", 0],
      ];
      const pannedTo: string[] = [];
      for (let position = 0; position < tablesFromUsers.length - 1; position += 1) {
        const [tableId, commentIconCount] = tablesFromUsers[position]!;
        const [nextTableId] = tablesFromUsers[position + 1]!;
        for (let icon = 0; icon < commentIconCount; icon += 1) {
          await tabToCommentIcon(page, tableId);
        }
        if (!(await isInsideCanvas(page, nextTableId))) {
          pannedTo.push(nextTableId);
        }
        await pressAndExpectTable(page, "Tab", nextTableId);
        await expect.poll(() => isInsideCanvas(page, nextTableId)).toBe(true);
      }
      expect(pannedTo.length).toBeGreaterThan(0);
      await pressAndExpectTable(page, "Shift+Tab", "suppliers");
    });

    test(`TH-04.2 Shift+Tab from the first table leaves the canvas backward (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await focusTable(page, "users");
      await pressAndExpectTable(page, "Shift+Tab", "user_profiles");
      await pressAndExpectTable(page, "Shift+Tab", "coupons");
      await pressAndExpectTable(page, "Shift+Tab", "payments");

      // Past the first table: the canvas's other stops (group headers), then the left panel,
      // never a table again.
      const tablesAfterFirst: string[] = [];
      for (let press = 0; press < 40 && (await focusedRegion(page)) !== "left-panel"; press += 1) {
        await page.keyboard.press("Shift+Tab");
        const tableId = await focusedTableId(page);
        if (tableId) {
          tablesAfterFirst.push(tableId);
        }
      }
      expect(tablesAfterFirst).toEqual([]);
      expect(await focusedRegion(page)).toBe("left-panel");
    });

    test(`TH-04.2 arrows move a table reached by Tab one grid step, Shift four, and one undo puts it back (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await focusTable(page, "categories");
      await pressAndExpectTable(page, "Tab", "products");
      await page.keyboard.press("Enter");
      await expect(card(page, "products")).toHaveClass(/ring-2/);
      const before = await boxOf(card(page, "products"));
      // Screen pixels per diagram unit: products is 250 units wide (the preview opens fitted).
      const scale = before.width / 250;

      await page.keyboard.press("ArrowRight");
      await expect
        .poll(async () => ((await boxOf(card(page, "products"))).x - before.x) / scale)
        .toBeCloseTo(12, 0);
      await page.keyboard.press("Shift+ArrowDown");
      await expect
        .poll(async () => ((await boxOf(card(page, "products"))).y - before.y) / scale)
        .toBeCloseTo(48, 0);
      expect(await focusedTableId(page)).toBe("products");

      await page.keyboard.press("ControlOrMeta+z");
      await expect
        .poll(async () => JSON.stringify(await boxOf(card(page, "products"))))
        .toBe(JSON.stringify(before));
    });

    test(`TH-04.2 Enter opens the focused table in the Tables list (${side})`, async ({ page }) => {
      await openSample(page, side);
      await focusTable(page, "categories");
      await pressAndExpectTable(page, "Tab", "products");
      await page.keyboard.press("Enter");

      await expect(card(page, "products")).toHaveClass(/ring-2/);
      await expect(openTableInList(page, "products")).toBeVisible();
      // Focus stays on the table, so the arrows and Tab go on from it.
      expect(await focusedTableId(page)).toBe("products");
    });

    test(`TH-04.2 Shift+Enter adds a focused table to the selection (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await focusTable(page, "categories");
      await page.keyboard.press("Enter");
      await expect(card(page, "categories")).toHaveClass(/ring-2/);
      await pressAndExpectTable(page, "Tab", "products");
      await page.keyboard.press("Shift+Enter");

      await expect(selectedTables(page).getByRole("heading")).toHaveText("2 tables selected");
      await expect(card(page, "categories")).toHaveClass(/ring-2/);
      await expect(card(page, "products")).toHaveClass(/ring-2/);

      // Shift+Space takes it out again.
      await page.keyboard.press("Shift+Space");
      await expect(selectedTables(page)).toHaveCount(0);
      await expect(card(page, "products")).not.toHaveClass(/ring-2/);
      await expect(card(page, "categories")).toHaveClass(/ring-2/);
    });
  });
}
