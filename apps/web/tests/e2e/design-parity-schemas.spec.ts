// Schemas match the design preview pixel for pixel: the Schema field in the Inspector (DB-09.1), its
// name field (DB-09.2) and the prefix on the canvas and in the Tables list (DB-09.3), light and dark.
import { expect, test } from "@playwright/test";

import {
  comparisonLevels,
  compareElements,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  themes,
  type Comparison,
} from "./design-parity-pages";
import { addSchema, canvasPrefix, schemaButton, showInspector } from "./tables-schemas-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

for (const theme of themes) {
  test(`DB-09.1 DB-09.2 DB-09.3 and CV-19.4 schemas match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const pages = [preview, real];
    const comparisons: Comparison[] = [];
    const compare = async (label: string, selector: string) => {
      for (const { page, canvasBox } of pages) {
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.mouse.move(canvasBox.x + 4, canvasBox.y + 4);
        await page.waitForTimeout(300);
      }
      comparisons.push(await compareElements(testInfo, preview, real, label, selector, selector));
    };

    for (const { page } of pages) {
      await page.locator('[data-table-node="users"] .table-header').click({
        position: { x: 40, y: 12 },
      });
      await showInspector(page);
      await addSchema(page, "core");
      await expect(canvasPrefix(page, "users")).toBeVisible();
    }
    await compare("Schema field", "[data-schema-field]");
    await compare("table header with a schema", '[data-table-node="users"] .table-header');
    for (const { page } of pages) {
      await schemaButton(page, "Rename schema core").click();
      await page.locator("[data-schema-field] input").fill("public");
      await page.locator("[data-schema-field] input").press("Enter");
      await expect(page.locator("[data-schema-field] [role=alert]")).toBeVisible();
    }
    await compare("refused name", "[data-schema-field]");
    for (const { page } of pages) {
      await page.locator("[data-schema-field] input").press("Escape");
      await page.getByRole("tab", { name: "Tables" }).click();
    }
    await compare(
      "name in the Tables list",
      '[data-table-item="users"] button[aria-expanded="true"]',
    );
    expectNoDifferences(comparisons);
    await close();
  });
}
