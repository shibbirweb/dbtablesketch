// The open table in the Tables list matches the design preview pixel for pixel (CV-19.4): the
// online shop's orders table, its header row with Show comment fields and the link count, and its
// columns with both off, with a comment field under every column (CO-12.4) and with the link
// pills under each column that is a line's end (RL-08.2), light and dark; and the rest of the
// open table below its columns: Templates, Add index, Add column and the index list.
import { expect, test } from "@playwright/test";

import {
  type CanvasSide,
  type Comparison,
  comparisonLevels,
  compareElements,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  themes,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

const openTable = 'section[aria-label="Edit table orders"]';
const headerRow = `${openTable} > div:first-child`;
const columnList = 'ul[aria-label="Columns of orders"]';
const commentFieldsButton = `${openTable} button[aria-label="Show a comment field under every column"]`;
const linkDetailsButton = `${openTable} button[aria-label="4 links, show relationship details"]`;

/**
 * Waits until the double-clicked column's name has taken the focus: the rows are drawn over a few
 * frames, and a blur before that would leave the field focused in the comparison.
 */
async function expectNameFocused(side: CanvasSide) {
  await expect(
    side.page.getByRole("textbox", { name: "Name of column placed_at", exact: true }),
  ).toBeFocused();
}

/** Leaves the page still: nothing focused, the pointer over empty canvas. */
async function settle(side: CanvasSide) {
  await side.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
  await side.page.waitForTimeout(300);
}

for (const theme of themes) {
  test(`CV-19.4 the open table in the Tables list with its comment fields and link details matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const compareOpenTable = async (state: string): Promise<Comparison[]> => [
      await compareElements(testInfo, preview, real, `header, ${state}`, headerRow, headerRow),
      await compareElements(testInfo, preview, real, `columns, ${state}`, columnList, columnList),
    ];

    for (const side of [preview, real]) {
      await side.page
        .locator('[data-table-node="orders"] [data-column-row="orders.placed_at"]')
        .dblclick();
      await expect(side.page.locator(linkDetailsButton)).toBeVisible();
      await expectNameFocused(side);
      await settle(side);
    }
    const comparisons = await compareOpenTable("both off");

    for (const side of [preview, real]) {
      await side.page.locator(commentFieldsButton).click();
      await expect(side.page.locator(`${columnList} [data-column-comment]`)).toHaveCount(6);
      await settle(side);
    }
    comparisons.push(...(await compareOpenTable("comment fields")));

    for (const side of [preview, real]) {
      await side.page.locator(commentFieldsButton).click();
      await side.page.locator(linkDetailsButton).click();
      await expect(side.page.locator(`${columnList} [data-column-comment]`)).toHaveCount(0);
      await expect(side.page.locator(`${columnList} ul[aria-label="Links of id"] li`)).toHaveCount(
        3,
      );
      await settle(side);
    }
    comparisons.push(...(await compareOpenTable("link details")));

    expectNoDifferences(comparisons);
    await close();
  });
}

const buttonRow = `${openTable} > div:last-child`;

for (const theme of themes) {
  test(`CV-19.4 the open table's Templates, Add index and Add column below its columns match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    for (const side of [preview, real]) {
      await side.page
        .locator('[data-table-node="orders"] [data-column-row="orders.placed_at"]')
        .dblclick();
      await expect(
        side.page.locator(`${buttonRow} button`, { hasText: "Add index" }),
      ).toBeVisible();
      await expectNameFocused(side);
      await settle(side);
    }
    // orders has no composite index, so neither side shows an index list: the buttons follow
    // the columns at the same distance on both.
    const gapBelowColumns = async (side: CanvasSide) => {
      const [columnsBox, buttonsBox] = await Promise.all([
        side.page.locator(columnList).boundingBox(),
        side.page.locator(buttonRow).boundingBox(),
      ]);
      return Math.round(buttonsBox!.y - (columnsBox!.y + columnsBox!.height));
    };
    expect(await gapBelowColumns(real), "the buttons' distance below the columns").toBe(
      await gapBelowColumns(preview),
    );
    expectNoDifferences([
      await compareElements(
        testInfo,
        preview,
        real,
        "Templates, Add index, Add column",
        buttonRow,
        buttonRow,
      ),
    ]);
    await close();
  });

  // F36 in docs/plans/archive/canvas-pixel-parity/coverage.md: the real index rows (a kind, the
  // columns, a name field and a grip, IX-02 to IX-05) are not the preview's (the columns, Unique
  // and Delete). D7 of that plan keeps them as a recorded difference, which CV-19.4 names, so this
  // comparison stays off until the owner asks for one side to change.
  test.fixme(`the open table's index list matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    for (const side of [preview, real]) {
      await side.page
        .locator('[data-table-node="reviews"] [data-column-row="reviews.rating"]')
        .dblclick();
      await expect(side.page.locator('section[aria-label="Edit table reviews"]')).toBeVisible();
      await settle(side);
    }
    expectNoDifferences([
      await compareElements(
        testInfo,
        preview,
        real,
        "index list of reviews",
        'section[aria-label="Edit table reviews"] div:has(> p#indexes-of-reviews)',
        'section[aria-label="Edit table reviews"] [data-index-section]',
      ),
    ]);
    await close();
  });
}
