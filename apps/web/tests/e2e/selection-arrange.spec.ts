// Arrange on several selected tables (01-canvas-editor.md, SE-10.1) on both pages: every align
// and spread action from the Inspector and the several-tables context menu, each one undo step,
// spreading only with three or more tables, and a locked table staying where it is. The geometry
// and the one history entry per action are proven in arrange-tables.test.ts and
// table-actions.svelte.test.ts.
import { expect, test, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  clickHeader,
  openSample,
  selectedTables,
  sides,
  uncoverLowerRightTables,
} from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const arrangedTableIds = ["users", "products", "reviews"];

/**
 * Three tables well inside the view on both pages, wherever any alignment puts them: the real
 * canvas draws only what is in view, and the open Issues panel narrows it, so a table lined up
 * with reviews' right edge would leave it.
 */
const alignedTableIds = ["user_profiles", "users", "categories"];

const menu = (page: Page) => page.locator("[data-canvas-context-menu]");
const arrangeGroup = (page: Page) => page.getByRole("group", { name: "Arrange" });

type Box = { x: number; y: number; width: number; height: number };

/** Where each alignment lines the tables up: the edge or center it reads from a box. */
const alignedLines: [string, (box: Box) => number][] = [
  ["Align left edges", (box) => box.x],
  ["Align centers", (box) => box.x + box.width / 2],
  ["Align right edges", (box) => box.x + box.width],
  ["Align tops", (box) => box.y],
  ["Align middles", (box) => box.y + box.height / 2],
  ["Align bottoms", (box) => box.y + box.height],
];

const notifications = (page: Page) => page.getByRole("region", { name: /^Notifications/ });

/** Selects three tables (users, products and reviews unless named) with a click and two Shift-clicks. */
async function selectArrangedTables(page: Page, tableIds: string[] = arrangedTableIds) {
  const [firstTableId = "", ...otherTableIds] = tableIds;
  await clickHeader(page, firstTableId);
  for (const tableId of otherTableIds) {
    await clickHeader(page, tableId, ["Shift"]);
  }
  await expect(selectedTables(page).getByRole("heading")).toHaveText("3 tables selected");
}

async function boxesOf(page: Page, tableIds: string[]): Promise<Box[]> {
  return Promise.all(tableIds.map((tableId) => boxOf(card(page, tableId))));
}

/** The boxes rounded to whole pixels, as text, to compare one layout with another. */
async function layoutOf(page: Page, tableIds: string[] = arrangedTableIds): Promise<string> {
  const boxes = await boxesOf(page, tableIds);
  return JSON.stringify(
    boxes.map((box) => [box.x, box.y, box.width, box.height].map((value) => Math.round(value))),
  );
}

/** How far apart the tables' lines are: 0 when they are all in line. */
async function lineSpread(
  page: Page,
  lineOf: (box: Box) => number,
  tableIds: string[] = arrangedTableIds,
): Promise<number> {
  const values = (await boxesOf(page, tableIds)).map(lineOf);
  return Math.max(...values) - Math.min(...values);
}

/** The vertical gaps between the tables, top to bottom. */
async function verticalGaps(page: Page): Promise<number[]> {
  const boxes = (await boxesOf(page, arrangedTableIds)).sort((first, second) => first.y - second.y);
  return boxes.slice(1).map((box, index) => box.y - (boxes[index]!.y + boxes[index]!.height));
}

/** Opens the several-tables context menu from a selected table's first row. */
async function openTablesMenu(page: Page, tableId: string) {
  await card(page, tableId).locator("[data-column-row]").first().click({ button: "right" });
  await expect(menu(page)).toBeVisible();
  // The menu takes focus a frame after it opens; an Escape before that reaches the canvas.
  await expect
    .poll(() => menu(page).evaluate((element) => element.contains(document.activeElement)))
    .toBe(true);
}

/** Picks an item of the context menu's Arrange submenu. */
async function chooseArrangeItem(page: Page, tableId: string, itemName: string) {
  await openTablesMenu(page, tableId);
  await menu(page).getByRole("menuitem", { name: "Arrange" }).click();
  await page.getByRole("menuitem", { name: itemName }).click();
  await expect(menu(page)).toHaveCount(0);
}

/** Locks a table from its right-click menu (TB-14.1). */
async function lockFromMenu(page: Page, tableId: string) {
  await card(page, tableId).locator("[data-column-row]").first().click({ button: "right" });
  await menu(page).getByRole("menuitem", { name: "Lock in place" }).click();
  await expect(card(page, tableId)).toHaveAttribute("data-locked", "");
}

test.describe("arrange selected tables", () => {
  for (const side of sides) {
    test(`SE-10.1 each Align button in the inspector lines the tables up as one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      for (const [buttonName, lineOf] of alignedLines) {
        await selectArrangedTables(page, alignedTableIds);
        const layoutBefore = await layoutOf(page, alignedTableIds);
        expect(
          await lineSpread(page, lineOf, alignedTableIds),
          `${buttonName} before`,
        ).toBeGreaterThan(1);
        await arrangeGroup(page).getByRole("button", { name: buttonName }).click();
        await expect
          .poll(() => lineSpread(page, lineOf, alignedTableIds), {
            message: `${buttonName} lines them up`,
          })
          .toBeLessThanOrEqual(1);
        await page.keyboard.press("Escape");
        await page.locator("body").press("ControlOrMeta+z");
        await expect
          .poll(() => layoutOf(page, alignedTableIds), {
            message: `one undo puts back ${buttonName}`,
          })
          .toBe(layoutBefore);
        await expect(notifications(page).getByText("Undone: 3 tables aligned")).toBeVisible();
      }
    });

    test(`SE-10.1 Arrange in the several-tables context menu aligns and spreads them (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      await selectArrangedTables(page);
      const middleOf = (box: Box) => box.y + box.height / 2;
      expect(await lineSpread(page, middleOf)).toBeGreaterThan(1);
      await chooseArrangeItem(page, "reviews", "Align middles");
      await expect.poll(() => lineSpread(page, middleOf)).toBeLessThanOrEqual(1);
      const alignedLayout = await layoutOf(page);

      await chooseArrangeItem(page, "reviews", "Equal gaps down");
      await expect.poll(() => layoutOf(page)).not.toBe(alignedLayout);
      await expect
        .poll(async () => {
          const [firstGap = 0, secondGap = Infinity] = await verticalGaps(page);
          return Math.abs(firstGap - secondGap);
        })
        .toBeLessThanOrEqual(1);

      // One undo takes back only the spread: the tables are in line again.
      await page.keyboard.press("Escape");
      await page.locator("body").press("ControlOrMeta+z");
      await expect.poll(() => layoutOf(page)).toBe(alignedLayout);
      await expect(notifications(page).getByText("Undone: 3 tables spread evenly")).toBeVisible();
    });

    test(`SE-10.1 equal gaps need three or more tables (${side})`, async ({ page }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      await clickHeader(page, "users");
      await clickHeader(page, "products", ["Shift"]);
      await expect(selectedTables(page).getByRole("heading")).toHaveText("2 tables selected");
      for (const buttonName of ["Equal gaps across", "Equal gaps down"]) {
        const button = arrangeGroup(page).getByRole("button", { name: buttonName });
        await expect(button).toBeDisabled();
        await expect(button).toHaveAttribute(
          "title",
          "Select three or more tables to spread them evenly",
        );
      }
      // The aligns still work with two.
      await expect(arrangeGroup(page).getByRole("button", { name: "Align tops" })).toBeEnabled();

      await openTablesMenu(page, "products");
      await menu(page).getByRole("menuitem", { name: "Arrange" }).click();
      await expect(page.getByRole("menuitem", { name: "Align tops" })).toBeEnabled();
      await expect(page.getByRole("menuitem", { name: "Equal gaps across" })).toBeDisabled();
      await expect(page.getByRole("menuitem", { name: "Equal gaps down" })).toBeDisabled();
    });

    test(`SE-10.1 a locked table keeps its place when the others align from the context menu (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      await lockFromMenu(page, "products");
      await selectArrangedTables(page);
      const productsBefore = await layoutOf(page, ["products"]);
      const usersBefore = await boxOf(card(page, "users"));
      const rightOf = (box: Box) => Math.round(box.x + box.width);

      await chooseArrangeItem(page, "reviews", "Align right edges");
      // The locked table counts in the line but does not move: users lines up with reviews, the
      // furthest right edge, and products stays where it was.
      await expect
        .poll(async () => rightOf(await boxOf(card(page, "users"))))
        .not.toBe(rightOf(usersBefore));
      expect(rightOf(await boxOf(card(page, "users")))).toBe(
        rightOf(await boxOf(card(page, "reviews"))),
      );
      expect(await layoutOf(page, ["products"])).toBe(productsBefore);
      await expect(card(page, "products")).toHaveAttribute("data-locked", "");
    });
  }
});
