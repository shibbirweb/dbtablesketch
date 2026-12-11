// An enum column's values row in the Tables list matches the design preview pixel for pixel
// (CO-09.3): the blog's users.role (MySQL, values on the column) with its chips, and its whole
// column row, which the real list no longer tints while focused, light and dark.
import { expect, test } from "@playwright/test";

import {
  comparisonLevels,
  compareElements,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  themes,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

for (const theme of themes) {
  test(`CO-09.3 and CV-19.4 the blog's enum values row matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(browser, "blog", theme, comparisonLevels[0]!);
    const valuesRow = '[data-enum-values="users.role"]';
    const columnRow = '[data-column-editor="users.role"]';
    for (const side of [preview, real]) {
      await side.page
        .locator('[data-table-node="users"] [data-column-row="users.role"]')
        .dblclick();
      await expect(side.page.locator(valuesRow)).toBeVisible();
      await side.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    expectNoDifferences([
      await compareElements(testInfo, preview, real, "enum values row", valuesRow, valuesRow),
      await compareElements(testInfo, preview, real, "enum column row", columnRow, columnRow),
    ]);
    await close();
  });
}
