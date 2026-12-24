// The versions of the shared view in the design preview (VH-06): the app's own pages on the online
// shop. The server build runs the same steps in tests/server/sharing-history.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  checkComparisonFromTheVersionPage,
  checkHistoryFitsAPhone,
  checkSharedHistory,
  historyButton,
  openSharedHistory,
  openSharedVersion,
  sharedHistory,
} from "./shared-history-pages";
import { expectNoAxeViolationsInBothThemes, expectSharedView } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/shared-view`;

test.use({ viewport: { width: 1600, height: 1000 } });

test("VH-06.1 the design preview's shared view lists its versions, and closes the list again", async ({
  page,
}) => {
  await page.goto(previewAddress);
  await expectSharedView(page, "Online shop");
  await checkSharedHistory(page, ["Reviewed with the team", "First draft"]);
  await sharedHistory(page).getByRole("button", { name: "Close the history" }).click();
  await expect(sharedHistory(page)).toHaveCount(0);
  await expect(historyButton(page)).toBeFocused();
});

test("VH-06.3 a version of the design preview opens without Restore and is compared", async ({
  page,
}) => {
  await page.goto(previewAddress);
  await expectSharedView(page, "Online shop");
  await openSharedHistory(page);
  const versionPage = await openSharedVersion(page, "First draft");
  await expect(versionPage).toHaveURL(`${previewAddress}/first-draft`);
  await checkComparisonFromTheVersionPage(versionPage, "First draft", previewAddress);
});

test("VH-06.1 the design preview's list fits a phone, and axe finds nothing on it", async ({
  page,
}) => {
  await page.goto(previewAddress);
  await expectSharedView(page, "Online shop");
  await openSharedHistory(page);
  await expectNoAxeViolationsInBothThemes(page, "the shared view with its history");
  await checkHistoryFitsAPhone(page);
});
