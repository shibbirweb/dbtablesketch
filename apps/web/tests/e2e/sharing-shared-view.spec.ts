// The shared view in the design preview (SH-01.5, SH-03.7): the app's own page on the online shop.
// The server build runs the same steps in tests/server/sharing-shared-view.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { clickHeader } from "./canvas-behavior-pages";
import {
  expectFitsAPhone,
  expectNoAxeViolationsInBothThemes,
  expectNotShared,
  expectSharedShopIsReadOnly,
  expectSharedView,
  expectTablePanelWithoutInputs,
  openInEditor,
  tablePanel,
} from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/shared-view`;

test.use({ viewport: { width: 1600, height: 1000 } });

test("SH-01.5 the design preview shows the shared view, read-only, with the selected table", async ({
  page,
}) => {
  await page.goto(previewAddress);
  await expectSharedView(page, "Online shop");
  await expect(openInEditor(page)).toHaveAttribute("href", `${basePath}/d/online-shop`);
  await expectSharedShopIsReadOnly(page);
  await expectTablePanelWithoutInputs(page);
});

test("SH-01.5 the design preview's shared view fits a phone", async ({ page }) => {
  await page.goto(previewAddress);
  await expectSharedView(page, "Online shop");
  await expectFitsAPhone(page);
});

test("SH-01.5 SH-03.7 axe finds nothing on the design preview's shared view and its message", async ({
  page,
}) => {
  await page.goto(previewAddress);
  await expectSharedView(page, "Online shop");
  await clickHeader(page, "orders");
  await expect(tablePanel(page)).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "the shared view with a selected table");

  await page.goto(`${previewAddress}/not-shared`);
  await expectNotShared(page);
  await expectNoAxeViolationsInBothThemes(page, "a diagram that is not shared");
});
