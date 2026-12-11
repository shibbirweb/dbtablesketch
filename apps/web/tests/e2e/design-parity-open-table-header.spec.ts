// The open table in the Tables list matches the design preview pixel for pixel (CV-19.4): the
// online shop's orders table, its header row with Show comment fields and the link count, and its
// columns with both off, with a comment field under every column (CO-12.4) and with the link
// pills under each column that is a line's end (RL-08.2), light and dark.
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
