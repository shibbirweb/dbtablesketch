// A long MySQL enum on the canvas matches the design preview pixel for pixel (CO-09.4): the
// blog's users.role with one more long value, its type cut short at half the row, light and dark.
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
  test(`CO-09.4 and CV-19.4 a long MySQL enum on the canvas matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(browser, "blog", theme, comparisonLevels[0]!);
    const roleRow = '[data-table-node="users"] [data-column-row="users.role"]';
    for (const side of [preview, real]) {
      await side.page.locator(roleRow).dblclick();
      const valueField = side.page.getByRole("textbox", { name: "Add a value to role" });
      await valueField.fill("community_moderator");
      await valueField.press("Enter");
      await expect(side.page.locator(`${roleRow} [data-testid="column-type"]`)).toHaveText(
        "enum('reader','author','editor','admin','community_moderator')",
      );
      await side.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    expectNoDifferences([
      await compareElements(testInfo, preview, real, "long enum row", roleRow, roleRow),
    ]);
    await close();
  });
}
