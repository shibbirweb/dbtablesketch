// Steps of History in the shared view and of a shared version's page (VH-06), shared by the design
// preview and the server build.
import { expect, type Page } from "@playwright/test";

import { clickHeader } from "./canvas-behavior-pages";
import { tablePanel } from "./shared-view-pages";
import { compareBar, exitCompare, expectComparison } from "./version-compare-pages";
import { drawnTables, expectVersionPage, versionBar } from "./version-pages";

export const historyButton = (page: Page) =>
  page.getByRole("button", { name: "History", exact: true });
export const sharedHistory = (page: Page) => page.getByRole("region", { name: "History" });
export const sharedVersion = (page: Page, versionName: string) =>
  sharedHistory(page).getByRole("button", { name: new RegExp(`^${versionName}, tagged .*\\d`) });
const listedVersions = (page: Page) => sharedHistory(page).getByRole("listitem");

export async function openSharedHistory(page: Page): Promise<void> {
  await historyButton(page).click();
  await expect(sharedHistory(page)).toBeVisible();
  await expect(historyButton(page)).toHaveAttribute("aria-expanded", "true");
}

/** VH-06.1: names and dates, newest first, and nothing that shows or changes more. */
export async function checkSharedHistory(page: Page, versionNames: string[]): Promise<void> {
  await openSharedHistory(page);
  await expect(sharedHistory(page).locator("[data-version-name]")).toHaveText(versionNames);
  for (const [position, versionName] of versionNames.entries()) {
    const version = listedVersions(page).nth(position);
    await expect(version.locator("time")).toHaveText(/\d/);
    await expect(sharedVersion(page, versionName)).toHaveAccessibleDescription("");
  }
  await expect(
    sharedHistory(page).locator("[data-version-note], [data-version-author]"),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tag a version" })).toHaveCount(0);

  await sharedVersion(page, versionNames[0]!).press("Shift+F10");
  await expect(page.getByRole("menuitem")).toHaveText(["Open preview", "Compare with current"]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** Opens a version from the list in its own tab, where it has no Restore (VH-06.3). */
export async function openSharedVersion(page: Page, versionName: string): Promise<Page> {
  const opening = page.context().waitForEvent("page");
  await sharedVersion(page, versionName).click();
  const versionPage = await opening;
  await expectVersionPage(versionPage, versionName);
  await expect(versionBar(versionPage).getByRole("link")).toHaveText(["Compare with current"]);
  await expect(versionPage.getByRole("button", { name: "Restore" })).toHaveCount(0);
  return versionPage;
}

/** Compare with current from a version's page opens the shared view comparing, once (VH-06.3). */
export async function checkComparisonFromTheVersionPage(
  versionPage: Page,
  versionName: string,
  sharedViewAddress: string,
): Promise<void> {
  await versionBar(versionPage).getByRole("link", { name: "Compare with current" }).click();
  await expectComparison(versionPage, versionName);
  await expect(versionPage).toHaveURL(sharedViewAddress);
  await expect(compareBar(versionPage)).toBeVisible();
  await exitCompare(versionPage).click();
  await expect(compareBar(versionPage)).toHaveCount(0);
  await expect(drawnTables(versionPage).first()).toBeVisible();
  await expect(historyButton(versionPage)).toBeFocused();
}

/**
 * History is beside the selected table; on a phone it takes the table's place, and nothing scrolls
 * sideways.
 */
export async function checkHistoryFitsAPhone(page: Page): Promise<void> {
  await clickHeader(page, "orders");
  await expect(tablePanel(page)).toBeVisible();
  await expect(sharedHistory(page)).toBeVisible();
  await page.setViewportSize({ width: 360, height: 700 });
  const historyBox = await sharedHistory(page).boundingBox();
  expect(historyBox?.width).toBe(360);
  await expect(tablePanel(page)).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
}
