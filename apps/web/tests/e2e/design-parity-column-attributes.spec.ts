// A column's attribute badges on the canvas match the design preview pixel for pixel (CO-04.3):
// the AI and `=` badges and `unsigned` after a MySQL number type, on the blog as it opens and on
// an online shop column given a default and identity in the Tables list, light and dark.
import { expect, test } from "@playwright/test";

import {
  type CanvasSide,
  comparisonLevels,
  compareElements,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  themes,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

/** Moves the pointer off the tables, so none is drawn hovered. */
async function moveAway(side: CanvasSide) {
  await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
  await side.page.waitForTimeout(300);
}

for (const theme of themes) {
  test(`CO-04.3 and CV-19.4 the blog's AI and = badges and unsigned types match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(browser, "blog", theme, comparisonLevels[0]!);
    for (const side of [preview, real]) {
      await moveAway(side);
    }
    const comparisons = [];
    for (const tableId of ["users", "posts"]) {
      const selector = `[data-table-node="${tableId}"]`;
      comparisons.push(
        await compareElements(testInfo, preview, real, `table ${tableId}`, selector, selector),
      );
    }
    expectNoDifferences(comparisons);
    await close();
  });

  test(`CO-04.3 and CV-19.4 a default and identity set in the Tables list show the same = and AI badges as the design preview in the ${theme} theme`, async ({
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
    for (const side of [preview, real]) {
      await side.page
        .locator(`[data-table-node="order_items"] [data-column-row="${columnId}"]`)
        .dblclick();
      await side.page.locator(`[data-column-attributes-toggle="${columnId}"]`).click();
      const attributesRow = side.page.getByRole("group", { name: "Attributes of quantity" });
      const defaultField = attributesRow.getByRole("textbox", { name: "Default" });
      await defaultField.fill("0");
      await defaultField.press("Enter");
      await attributesRow.getByRole("checkbox", { name: "Identity (auto increment)" }).check();
      const row = side.page.locator(
        `[data-table-node="order_items"] [data-column-row="${columnId}"]`,
      );
      await expect(row.locator("[data-auto-increment]")).toBeVisible();
      await expect(row.locator("[data-default-value]")).toBeVisible();
      await attributesRow.getByRole("checkbox", { name: "Identity (auto increment)" }).blur();
      await moveAway(side);
    }
    // The column's row, not the whole card: the table stays selected, and the preview's header
    // places its chevron after a hidden issue badge the real editor has no rule for yet (a
    // foreign key without an index, the validation rules slice).
    const selector = `[data-table-node="order_items"] [data-column-row="${columnId}"]`;
    expectNoDifferences([
      await compareElements(testInfo, preview, real, `column ${columnId}`, selector, selector),
    ]);
    await close();
  });
}
