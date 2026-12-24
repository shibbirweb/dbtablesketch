// Check constraints match the design preview pixel for pixel: a column's checks in its attributes
// row (CO-20.1), a table's section (CO-20.2) and the CK badge on the canvas (CO-20.3), light and
// dark.
import { expect, test } from "@playwright/test";

import {
  checkBadge,
  checkSection,
  enterCheck,
  openColumnChecks,
  openTableCheckDraft,
} from "./columns-checks-pages";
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
  test(`CO-20.1 CO-20.2 CO-20.3 and CV-19.4 checks match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const columnId = "order_items.quantity";
    for (const { page, canvasBox } of [preview, real]) {
      const attributesRow = await openColumnChecks(page, "order_items", "quantity");
      const addCheck = attributesRow.getByRole("button", { name: "Add check to quantity" });
      await addCheck.click();
      await enterCheck(attributesRow, "quantity", 1, "quantity > 0");
      await addCheck.click();
      await enterCheck(attributesRow, "quantity", 2, "quantity < 100", "small_order");
      await openTableCheckDraft(page, "order_items");
      const section = checkSection(page, "order_items");
      await enterCheck(section, "order_items", 1, "quantity <> 13", "no_bad_luck");
      await expect(checkBadge(page, "order_items", columnId)).toBeVisible();
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.mouse.move(canvasBox.x + 4, canvasBox.y + 4);
      await page.waitForTimeout(300);
    }
    const attributes = `[data-column-attributes="${columnId}"]`;
    const section = "[data-check-section]";
    const canvasRow = `[data-table-node="order_items"] [data-column-row="${columnId}"]`;
    expectNoDifferences([
      await compareElements(testInfo, preview, real, "attributes row", attributes, attributes),
      await compareElements(testInfo, preview, real, "checks section", section, section),
      await compareElements(testInfo, preview, real, "column with a badge", canvasRow, canvasRow),
    ]);
    await close();
  });
}
