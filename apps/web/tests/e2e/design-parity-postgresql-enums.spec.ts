// PostgreSQL named enums in the Tables list match the design preview pixel for pixel (CO-09.5),
// light and dark: the whole type picker, page by page as it scrolls, with its Enums group last
// (its heading and the online shop's three enums, one without values), and the values row of a
// column using a shared enum, with the enum's name and how many columns share it.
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

const typeField = '[data-column-type="orders.status"]';
const typeList = '[role="listbox"][aria-label="Column types"]';
const enumGroupHeading = '[role="listbox"] p:text-is("Enums")';
const enumOption = (enumName: string) => `[role="listbox"] [role="option"]:has-text("${enumName}")`;

for (const theme of themes) {
  test(`CO-09.5 and CV-19.4 the type picker's Enums group and a shared enum's values row match the design preview in the ${theme} theme`, async ({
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
        .locator('[data-table-node="orders"] [data-column-row="orders.status"]')
        .dblclick();
      await side.page.locator(typeField).click();
      await expect(
        side.page
          .getByRole("listbox", { name: "Column types" })
          .getByText("Enums", { exact: true }),
      ).toBeVisible();
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
    }

    // The whole list, one visible page at a time: both lists are as long and as tall.
    const listHeights = async (page: (typeof preview)["page"]) =>
      page.locator(typeList).evaluate((list) => ({
        scrollHeight: list.scrollHeight,
        clientHeight: list.clientHeight,
      }));
    const previewHeights = await listHeights(preview.page);
    expect(await listHeights(real.page)).toEqual(previewHeights);
    const comparisons = [];
    const scrollTops: number[] = [];
    for (
      let scrollTop = 0;
      scrollTop < previewHeights.scrollHeight - previewHeights.clientHeight;
      scrollTop += previewHeights.clientHeight
    ) {
      scrollTops.push(scrollTop);
    }
    // The last page ends at the list's end, where the Enums group is.
    scrollTops.push(previewHeights.scrollHeight - previewHeights.clientHeight);
    for (const scrollTop of scrollTops) {
      for (const side of [preview, real]) {
        await side.page
          .locator(typeList)
          .evaluate((list, top) => (list.scrollTop = top), scrollTop);
        await side.page.waitForTimeout(300);
      }
      comparisons.push(
        await compareElements(
          testInfo,
          preview,
          real,
          `type list scrolled to ${scrollTop}`,
          typeList,
          typeList,
        ),
      );
    }

    comparisons.push(
      await compareElements(
        testInfo,
        preview,
        real,
        "Enums heading",
        enumGroupHeading,
        enumGroupHeading,
      ),
    );
    for (const enumName of ["fulfillment_status", "payment_method", "coupon_kind"]) {
      comparisons.push(
        await compareElements(
          testInfo,
          preview,
          real,
          `${enumName} option`,
          enumOption(enumName),
          enumOption(enumName),
        ),
      );
    }

    // Picking the shared enum opens its values row with the name and the shared count.
    const valuesRow = '[data-enum-values="orders.status"]';
    for (const side of [preview, real]) {
      await side.page.locator(enumOption("payment_method")).click();
      await expect(side.page.getByText("shared by 2 columns")).toBeVisible();
      await side.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    comparisons.push(
      await compareElements(
        testInfo,
        preview,
        real,
        "shared enum values row",
        valuesRow,
        valuesRow,
      ),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}
