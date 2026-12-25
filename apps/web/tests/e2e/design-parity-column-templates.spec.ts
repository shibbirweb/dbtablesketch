// The Templates menu beside Add column matches the design preview pixel for pixel (CO-21.1):
// its button in the online shop's users table and the open menu with the three templates, light
// and dark.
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
  test(`CO-21.1 the column Templates menu matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const templatesButton = '[aria-label="Templates for users"]';
    const templatesMenu = '[role="menu"]';
    for (const side of [preview, real]) {
      await side.page
        .locator('[data-table-node="users"] [data-column-row="users.email"]')
        .dblclick();
      await expect(side.page.locator(templatesButton)).toBeVisible();
      // The rows come a frame later than the button, and the name then takes the focus.
      await expect(
        side.page.getByRole("textbox", { name: "Name of column email", exact: true }),
      ).toBeFocused();
      await side.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    const comparisons = [
      await compareElements(
        testInfo,
        preview,
        real,
        "templates button",
        templatesButton,
        templatesButton,
      ),
    ];
    for (const side of [preview, real]) {
      await side.page.locator(templatesButton).click();
      await expect(side.page.locator(templatesMenu)).toBeVisible();
      await expect(side.page.getByRole("menuitem")).toHaveCount(3);
      await side.page.waitForTimeout(300);
    }
    comparisons.push(
      await compareElements(
        testInfo,
        preview,
        real,
        "templates menu",
        templatesMenu,
        templatesMenu,
      ),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}
