// A SQL Server identity column matches the design preview pixel for pixel, light and dark: its
// attributes row with the seed and increment (CO-07.1, CO-07.2), with the fields open and a
// refused increment, and its badge on the canvas (CO-07.3). The dialect menu's SQL Server entry
// is compared in design-parity-dialect-change.spec.ts.
import { expect, test } from "@playwright/test";

import {
  incrementField,
  numbersButton,
  openAttributesRow,
  seedField,
  switchDialect,
} from "./columns-identity-pages";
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
  test(`CO-07.1 CO-07.2 CO-07.3 and CV-19.4 an identity column matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(browser, "blog", theme, comparisonLevels[0]!);
    const attributes = '[data-column-attributes="users.id"]';
    const canvasRow = '[data-table-node="users"] [data-column-row="users.id"]';
    const restPointer = async ({ page, canvasBox }: typeof preview) => {
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.mouse.move(canvasBox.x + 4, canvasBox.y + 4);
      await page.waitForTimeout(300);
    };
    for (const side of [preview, real]) {
      await switchDialect(side.page, "MySQL", "SQL Server");
      const row = await openAttributesRow(side.page, "users", "id");
      await expect(row.getByRole("button", { name: "Add check to id" })).toBeVisible();
      await numbersButton(row).click();
      await seedField(row).fill("100");
      await incrementField(row).fill("5");
      await incrementField(row).press("Enter");
      await expect(numbersButton(row)).toHaveText("(100,5)");
      await restPointer(side);
    }
    const comparisons = [
      await compareElements(testInfo, preview, real, "identity row", attributes, attributes),
      await compareElements(testInfo, preview, real, "identity badge", canvasRow, canvasRow),
    ];
    for (const side of [preview, real]) {
      const row = side.page.getByRole("group", { name: "Attributes of id", exact: true });
      await numbersButton(row).click();
      await incrementField(row).fill("0");
      await incrementField(row).press("Enter");
      await expect(row.getByRole("alert")).toBeVisible();
      await restPointer(side);
    }
    comparisons.push(
      await compareElements(testInfo, preview, real, "open fields", attributes, attributes),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}
