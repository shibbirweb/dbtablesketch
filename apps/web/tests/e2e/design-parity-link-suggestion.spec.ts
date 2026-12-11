// The Tables list's link suggestion under a column matches the design preview pixel for pixel
// (RL-01.3, CV-19.4): the online shop's reviews.user_id row with its "Link to users.id?" button,
// light and dark.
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
  test(`RL-01.3 and CV-19.4 a column's link suggestion in the Tables list matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const columnRow = '[data-column-editor="reviews.user_id"]';
    for (const side of [preview, real]) {
      await side.page
        .locator('[data-table-node="reviews"] [data-column-row="reviews.rating"]')
        .dblclick();
      await expect(
        side.page.locator(columnRow).getByRole("button", { name: "Link to users.id?" }),
      ).toBeVisible();
      await side.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    expectNoDifferences([
      await compareElements(
        testInfo,
        preview,
        real,
        "column row with its link suggestion",
        columnRow,
        columnRow,
      ),
    ]);
    await close();
  });
}
