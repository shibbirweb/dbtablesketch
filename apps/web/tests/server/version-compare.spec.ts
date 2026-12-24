// Compare with current on the server build, against the real binary (VH-05.2 to VH-05.4): from the
// version's menu and its page, sending the server no change, with a revision conflict's question
// still reaching the person.
import type { Page } from "@playwright/test";

import {
  compareCounts,
  comparedCanvas,
  comparedChange,
  compareWithCurrent,
  exitCompare,
  expectComparison,
  nextChange,
} from "../e2e/version-compare-pages";
import {
  openHistoryTab,
  openVersionPreview,
  tagVersion,
  versionBar,
  versionRow,
} from "../e2e/version-pages";
import {
  failSaves,
  isOnlineShopSave,
  onlineShopId,
  openOnlineShopFromServer,
  pageInAnotherBrowser,
  renameDiagram,
  storedDiagram,
  turnAutosaveOff,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

/** Add table on the canvas: one unsaved change. */
async function addTable(page: Page): Promise<void> {
  await page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
  await expect(page.getByTestId("status-bar")).toContainText("18 tables");
}

test("VH-02.3 VH-05.2 VH-05.4 comparing shows the unsaved change, saves nothing, and undo works after it", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await turnAutosaveOff(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await addTable(page);
  const { revision } = await storedDiagram(page);
  const saves: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "PUT" && new URL(request.url()).pathname.endsWith(onlineShopId)) {
      saves.push(request.url());
    }
  });

  await compareWithCurrent(page, "First draft");
  await expect(compareCounts(page)).toHaveText("1 added, 0 changed, 0 removed");
  await nextChange(page).click();
  await expect(comparedChange(page)).toContainText(/Table .*, added/);
  await expect(
    comparedCanvas(page).locator('[data-table-node][data-change="added"]'),
  ).toBeInViewport();
  await page.keyboard.press("ControlOrMeta+s");
  await exitCompare(page).click();
  await expect(comparedCanvas(page)).toHaveCount(0);
  await expect(versionRow(page, "First draft")).toBeFocused();
  await expect(page.getByTestId("saved-state")).toHaveText(/^unsaved changes/);
  expect(saves).toEqual([]);
  expect((await storedDiagram(page)).revision).toBe(revision);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByTestId("status-bar")).toContainText("17 tables");
});

test("VH-03.1 Compare with current on a version's page opens it in the editor, once", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  const versionPage = await openVersionPreview(page, "First draft");
  await versionBar(versionPage).getByRole("link", { name: "Compare with current" }).click();
  await expectComparison(versionPage, "First draft");
  await expect(compareCounts(versionPage)).toHaveText("No differences");
  await expect(versionPage).toHaveURL(`/d/${onlineShopId}`);
  await versionPage.keyboard.press("Escape");
  await expect(comparedCanvas(versionPage)).toHaveCount(0);
  await expect(versionPage.getByTestId("editor-title")).toHaveText("Online shop");
});

test("VH-05.4 a revision conflict asks over it, and Reload closes it with a word", async ({
  page,
  browser,
}) => {
  await openOnlineShopFromServer(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  const otherPage = await pageInAnotherBrowser(browser, new URL(page.url()).origin);
  await otherPage.goto(`/d/${onlineShopId}`);
  await expect(otherPage.getByTestId("editor-title")).toHaveText("Online shop");
  await renameDiagram(otherPage, "Saved elsewhere");
  const savedElsewhere = otherPage.waitForResponse(isOnlineShopSave);
  await otherPage.keyboard.press("ControlOrMeta+s");
  expect((await savedElsewhere).status()).toBe(200);
  await otherPage.context().close();

  // The hidden tab saves at once (SV-06.9). On a slow machine autosave comes first, so the save's
  // answer is held back until compare mode is open.
  await page.bringToFront();
  let sendHeldSave: () => void = () => {};
  const isCompareModeOpen = new Promise<void>((resolve) => {
    sendHeldSave = resolve;
  });
  await failSaves(page, async (route) => {
    await isCompareModeOpen;
    await route.continue();
  });
  const conflictingSave = page.waitForResponse(isOnlineShopSave);
  await addTable(page);
  await compareWithCurrent(page, "First draft");
  sendHeldSave();
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect((await conflictingSave).status()).toBe(409);
  const question = page.getByRole("dialog", { name: "Saved somewhere else" });
  await expect(question).toBeVisible();
  await expect(comparedCanvas(page)).toHaveCount(1);
  await question.getByRole("button", { name: "Reload" }).click();
  await expect(
    page.getByText("The comparison was closed, because the diagram was opened again."),
  ).toBeVisible();
  await expect(comparedCanvas(page)).toHaveCount(0);
  await expect(page.getByTestId("editor-title")).toHaveText("Saved elsewhere");
});
