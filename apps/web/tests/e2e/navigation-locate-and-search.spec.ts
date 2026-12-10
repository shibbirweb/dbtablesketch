// Locating a table and searching for it (CV-08, NV-07.1), the same steps on the design preview
// and on the real editor (CV-19). Locating a table from the Tables list, its search, the open
// table's Locate button, the Issues panel or the command palette selects it, which highlights
// it, and moves it to the middle of the view; with reduced motion on, the view moves at once
// instead of gliding. Ctrl/Cmd+F opens the Tables list and focuses its search over table and
// column names (a name holding the typed text, ignoring case), and choosing a table in the
// results locates it. Both pages match the design preview, which has no pulse and no fuzzy
// matching (locate-and-search D4, D5).
import { expect, test, type Page } from "@playwright/test";

import {
  card,
  centerOf,
  emptyCanvasPoint,
  openSample,
  sides,
  waitUntilStill,
} from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

/**
 * How far a located table's middle may sit from the canvas's middle: the preview centers on its
 * own estimate of the card's height and inside its scroll bars, the real editor on its layout
 * index, so the two land a few pixels apart.
 */
const centerTolerance = 24;

const canvas = (page: Page) => page.getByRole("region", { name: "Diagram canvas" });
const list = (page: Page) => page.getByRole("tabpanel", { name: "Tables" });
const listItem = (page: Page, tableId: string) =>
  list(page).locator(`[data-table-item="${tableId}"]`);
const searchField = (page: Page) => page.locator("#tables-search");
const issuesPanel = (page: Page) => page.getByRole("complementary", { name: "Issues" });
const palette = (page: Page) => page.getByRole("dialog", { name: "Command palette" });

/** How far a table's middle is from the canvas's middle, or Infinity when it is not drawn. */
async function distanceFromMiddle(page: Page, tableId: string): Promise<number> {
  if ((await card(page, tableId).count()) === 0) {
    return Number.POSITIVE_INFINITY;
  }
  const canvasMiddle = await centerOf(canvas(page));
  const tableMiddle = await centerOf(card(page, tableId));
  return Math.max(
    Math.abs(tableMiddle.x - canvasMiddle.x),
    Math.abs(tableMiddle.y - canvasMiddle.y),
  );
}

/** Checks that a table is off the middle of the view before it is located. */
async function expectOffMiddle(page: Page, tableId: string) {
  expect(await distanceFromMiddle(page, tableId), `${tableId} before locating`).toBeGreaterThan(
    100,
  );
}

/** Checks that a located table is selected and, once the view is still, in its middle. */
async function expectSelectedInMiddle(page: Page, tableId: string) {
  await expect(card(page, tableId)).toHaveClass(/ring-2/);
  await waitUntilStill(card(page, tableId));
  expect(await distanceFromMiddle(page, tableId), `${tableId} after locating`).toBeLessThan(
    centerTolerance,
  );
}

/** Clicks a closed table's row in the Tables list, which opens and locates it. */
async function clickTableRow(page: Page, tableId: string) {
  await listItem(page, tableId)
    .getByRole("button", { name: new RegExp(`^${tableId}\\b`) })
    .click();
}

/**
 * Moves the view with the wheel over empty canvas, as a trackpad pans it, little enough that the
 * table stays in view (the real canvas draws only what is in view).
 */
async function panView(page: Page, tableId: string) {
  const spot = await emptyCanvasPoint(page);
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.wheel(300, 200);
  await waitUntilStill(card(page, tableId));
}

/**
 * Records a table's position on screen on every frame for a second, from now: the call that
 * locates it comes right after, and `recordedPositions` reads what was seen.
 */
async function recordTablePositions(page: Page, tableId: string) {
  await page.evaluate((recordedTableId) => {
    const positions: ({ x: number; y: number } | null)[] = [];
    const recording = { positions, isFinished: false };
    (window as unknown as { tablePositionRecording: typeof recording }).tablePositionRecording =
      recording;
    const startedAt = performance.now();
    const recordFrame = () => {
      const tableCard = document.querySelector(`[data-table-node="${recordedTableId}"]`);
      const box = tableCard?.getBoundingClientRect();
      positions.push(box ? { x: Math.round(box.x), y: Math.round(box.y) } : null);
      if (performance.now() - startedAt < 1000) {
        requestAnimationFrame(recordFrame);
      } else {
        recording.isFinished = true;
      }
    };
    requestAnimationFrame(recordFrame);
  }, tableId);
}

async function recordedPositions(page: Page): Promise<({ x: number; y: number } | null)[]> {
  const readRecording = () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            tablePositionRecording: {
              positions: ({ x: number; y: number } | null)[];
              isFinished: boolean;
            };
          }
        ).tablePositionRecording,
    );
  await expect.poll(async () => (await readRecording()).isFinished).toBe(true);
  return (await readRecording()).positions;
}

for (const side of sides) {
  test.describe(`locating and searching on the ${side} page`, () => {
    test(`CV-08.1 locating a table from the Tables list and from its search selects it and moves it to the middle of the view (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.getByRole("tab", { name: "Tables" }).click();

      await expectOffMiddle(page, "suppliers");
      await clickTableRow(page, "suppliers");
      await expectSelectedInMiddle(page, "suppliers");

      await searchField(page).fill("coup");
      await expect(listItem(page, "coupons")).toBeVisible();
      await expectOffMiddle(page, "coupons");
      await clickTableRow(page, "coupons");
      await expectSelectedInMiddle(page, "coupons");
    });

    test(`CV-08.1 the open table's Locate button selects it and moves it back to the middle of the view (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.getByRole("tab", { name: "Tables" }).click();
      await clickTableRow(page, "products");
      await expectSelectedInMiddle(page, "products");
      await expect(
        listItem(page, "products").getByRole("button", { expanded: true }).first(),
      ).toBeVisible();

      await panView(page, "products");
      await expectOffMiddle(page, "products");
      await listItem(page, "products")
        .getByRole("button", { name: "Locate products on the canvas" })
        .click();
      await expectSelectedInMiddle(page, "products");
      // The table stays open in the list.
      await expect(
        listItem(page, "products").getByRole("button", { expanded: true }).first(),
      ).toBeVisible();
    });

    test(`CV-08.1 Show on canvas in the Issues panel selects the table and moves it to the middle of the view (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const issuesToggle = page.getByRole("button", { name: "Toggle the issues panel" });
      if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
        await issuesToggle.click();
      }
      await expect(issuesPanel(page)).toBeVisible();
      const reviewsIssue = issuesPanel(page).locator("li", {
        hasText: "reviews has no primary key",
      });
      await expect(reviewsIssue).toHaveCount(1);
      // Suppliers first, far from reviews, so reviews starts well off the middle on both pages.
      await page.getByRole("tab", { name: "Tables" }).click();
      await clickTableRow(page, "suppliers");
      await expectSelectedInMiddle(page, "suppliers");
      await expectOffMiddle(page, "reviews");
      await reviewsIssue.getByRole("button", { name: "Show on canvas: reviews" }).click();
      await expectSelectedInMiddle(page, "reviews");
    });

    test(`CV-08.1 a table chosen in the command palette is selected and moved to the middle of the view (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.keyboard.press("ControlOrMeta+k");
      await expect(palette(page)).toBeVisible();
      await expect(
        palette(page).getByRole("combobox", { name: "Search actions, tables and columns" }),
      ).toBeFocused();
      await page.keyboard.type("suppliers");
      const suppliersOption = palette(page)
        .getByRole("option")
        .filter({ hasText: /^\s*suppliers\s*3 cols/ });
      await expect(suppliersOption).toHaveCount(1);
      await expectOffMiddle(page, "suppliers");
      await suppliersOption.click();
      await expect(palette(page)).toHaveCount(0);
      await expectSelectedInMiddle(page, "suppliers");
    });

    test(`CV-08.2 with reduced motion on, locating a table moves the view at once instead of gliding (${side})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openSample(page, side);
      await page.getByRole("tab", { name: "Tables" }).click();
      await expectOffMiddle(page, "suppliers");

      await recordTablePositions(page, "suppliers");
      await clickTableRow(page, "suppliers");
      const positions = await recordedPositions(page);
      await expectSelectedInMiddle(page, "suppliers");

      // Every frame shows the table where it was or where it ends: never on the way between.
      const drawnPositions = positions.filter(
        (position): position is { x: number; y: number } => position !== null,
      );
      expect(drawnPositions.length).toBeGreaterThan(0);
      const startPosition = drawnPositions[0]!;
      const endPosition = drawnPositions.at(-1)!;
      const isAt = (position: { x: number; y: number }, place: { x: number; y: number }) =>
        Math.abs(position.x - place.x) <= 1 && Math.abs(position.y - place.y) <= 1;
      const positionsOnTheWay = drawnPositions.filter(
        (position) => !isAt(position, startPosition) && !isAt(position, endPosition),
      );
      expect(positionsOnTheWay).toEqual([]);
    });

    test(`NV-07.1 Ctrl/Cmd+F opens the Tables list and focuses its search, also while typing in a field (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const tablesTab = page.getByRole("tab", { name: "Tables" });
      const leftPanelTabs = page.getByRole("tablist", { name: "Left panel" });
      await page.getByRole("tab", { name: "Inspector" }).click();
      await page.getByRole("button", { name: "Toggle the left panel" }).click();
      await expect(leftPanelTabs).toBeHidden();

      await page.keyboard.press("ControlOrMeta+f");
      await expect(leftPanelTabs).toBeVisible();
      await expect(tablesTab).toHaveAttribute("aria-selected", "true");
      await expect(searchField(page)).toBeFocused();

      // From a column's name field, which takes the typing, it does the same.
      await card(page, "users").locator('[data-column-row="users.email"]').dblclick();
      const nameField = page.locator('[data-column-name="users.email"]');
      await expect(nameField).toBeFocused();
      await page.keyboard.press("ControlOrMeta+f");
      await expect(searchField(page)).toBeFocused();
      await expect(tablesTab).toHaveAttribute("aria-selected", "true");
    });

    test(`NV-07.1 the search finds tables by name and by column, a name holding the typed text, ignoring case (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.keyboard.press("ControlOrMeta+f");
      await expect(searchField(page)).toBeFocused();

      // Only suppliers has a country column.
      await page.keyboard.type("COUNTR");
      await expect(list(page).locator("[data-table-item]")).toHaveCount(1);
      await expect(listItem(page, "suppliers")).toBeVisible();

      // Only supplier_warehouses has lead_time_days.
      await searchField(page).fill("lead_time");
      await expect(list(page).locator("[data-table-item]")).toHaveCount(1);
      await expect(listItem(page, "supplier_warehouses")).toBeVisible();

      // By name: "shipment" is in shipments and shipment_events (and in
      // shipment_events.shipment_id, the same table).
      await searchField(page).fill("shipment");
      await expect(list(page).locator("[data-table-item]")).toHaveCount(2);
      await expect(listItem(page, "shipments")).toBeVisible();
      await expect(listItem(page, "shipment_events")).toBeVisible();

      // Letters that are only in order, as in "country", do not match.
      await searchField(page).fill("cntry");
      await expect(list(page).locator("[data-table-item]")).toHaveCount(0);
    });

    test(`NV-07.1 choosing a table in the search results locates it (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.keyboard.press("ControlOrMeta+f");
      await expect(searchField(page)).toBeFocused();
      await page.keyboard.type("warehouses");
      await expect(list(page).locator("[data-table-item]")).toHaveCount(2);
      await expectOffMiddle(page, "warehouses");

      await clickTableRow(page, "warehouses");
      await expectSelectedInMiddle(page, "warehouses");
      await expect(
        listItem(page, "warehouses").getByRole("button", { expanded: true }).first(),
      ).toBeVisible();
    });
  });
}
