// Choosing both sides of a comparison (VH-08.2) on the server build, against the real binary: two
// versions, the current diagram's unsaved change, and a version deleted in another browser.
import {
  chooseSide,
  compareCounts,
  compareWithCurrent,
  expectSides,
  newerSide,
  olderSide,
  swapSides,
} from "../e2e/version-compare-pages";
import { deleteVersion, openHistoryTab, tagVersion } from "../e2e/version-pages";
import {
  onlineShopId,
  openOnlineShopFromServer,
  pageInAnotherBrowser,
  turnAutosaveOff,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

test("VH-08.2 two versions are compared and swapped, and one deleted meanwhile is taken back with a word", async ({
  page,
  browser,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShopFromServer(page);
  await turnAutosaveOff(page);
  await tagVersion(page, "First draft");
  await tagVersion(page, "Second draft");
  await openHistoryTab(page);
  await page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
  await expect(page.getByTestId("status-bar")).toContainText("18 tables");
  await compareWithCurrent(page, "First draft");
  await expect(compareCounts(page)).toHaveText("1 added, 0 changed, 0 removed");
  await swapSides(page).click();
  await expectSides(page, "the current diagram", "First draft");
  await expect(compareCounts(page)).toHaveText("0 added, 0 changed, 1 removed");
  await chooseSide(olderSide(page), "Second draft");
  await expectSides(page, "Second draft", "First draft");
  await expect(compareCounts(page)).toHaveText("No differences");
  await chooseSide(olderSide(page), "Current diagram");
  await expectSides(page, "the current diagram", "First draft");

  const otherPage = await pageInAnotherBrowser(browser, new URL(page.url()).origin);
  await otherPage.setViewportSize({ width: 1600, height: 1000 });
  await otherPage.goto(`/d/${onlineShopId}`);
  await expect(otherPage.getByTestId("editor-title")).toHaveText("Online shop");
  await openHistoryTab(otherPage);
  await deleteVersion(otherPage, "Second draft");
  await otherPage.context().close();

  await page.bringToFront();
  await chooseSide(newerSide(page), "Second draft");
  await expect(
    page.getByText("This version is no longer there. It may have been deleted."),
  ).toBeVisible();
  await expect(newerSide(page).locator("option:checked")).toHaveText(/^First draft, tagged /);
  await expect(newerSide(page).locator("option", { hasText: "Second draft" })).toHaveCount(0);
  await expectSides(page, "the current diagram", "First draft");
  await expect(compareCounts(page)).toHaveText("0 added, 0 changed, 1 removed");
});
