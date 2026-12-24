// The versions of a public diagram on the server build, against the real binary (VH-06): what a
// visitor who is not signed in sees of them. `page` is the owner's.
import type { APIRequestContext } from "@playwright/test";

import { card } from "../e2e/canvas-behavior-pages";
import { expectEmbed } from "../e2e/embed-pages";
import {
  checkComparisonFromTheVersionPage,
  checkHistoryFitsAPhone,
  checkSharedHistory,
  historyButton,
  openSharedHistory,
  openSharedVersion,
  sharedHistory,
  sharedVersion,
} from "../e2e/shared-history-pages";
import {
  expectNoAxeViolationsInBothThemes,
  expectSharedView,
  sharedMessage,
} from "../e2e/shared-view-pages";
import {
  comparedCanvas,
  compareCounts,
  compareWithCurrent,
  exitCompare,
} from "../e2e/version-compare-pages";
import { drawnTables, expectVersionCannotBeEdited, versionBar } from "../e2e/version-pages";
import { admin } from "./account-steps";
import { onlineShopId, storedDiagram, storeOnlineShop } from "./diagram-steps";
import { expect, test } from "./server-fixture";
import {
  openVisitorPage,
  recordApiRequests,
  saveWithGiftCards,
  setVisibility,
  shareOnlineShop,
} from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const privateNote = "Only for the team";

/** Tags the stored shop as its owner; returns the version's id. */
async function tagStoredShop(
  ownerRequest: APIRequestContext,
  versionName: string,
  revision: number,
): Promise<string> {
  const answer = await ownerRequest.post(`/api/diagrams/${onlineShopId}/versions`, {
    data: { name: versionName, note: privateNote, revision },
  });
  expect(answer.status()).toBe(201);
  return ((await answer.json()) as { version_id: string }).version_id;
}

test("VH-06.1 signed out, History lists the versions' names and dates and nothing of the owner's", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  await tagStoredShop(page.request, "First draft", 1);
  await saveWithGiftCards(page.request);
  await tagStoredShop(page.request, "With gift cards", 2);
  const shareId = await shareOnlineShop(page.request);

  const visitor = await openVisitorPage(browser, server.origin);
  const sent = recordApiRequests(visitor);
  await visitor.goto(`/s/${shareId}`);
  await expectSharedView(visitor, "Online shop");
  const listAddress = `/api/shared/${shareId}/versions`;
  expect(sent).not.toContain(`GET ${listAddress}`);
  const listAnswer = visitor.waitForResponse((answer) => answer.url().endsWith(listAddress));
  await checkSharedHistory(visitor, ["With gift cards", "First draft"]);
  const listText = await (await listAnswer).text();
  for (const ownersOwn of [privateNote, admin.name, admin.email]) {
    expect(listText).not.toContain(ownersOwn);
    await expect(visitor.getByText(ownersOwn)).toHaveCount(0);
  }
  expect(sent.filter((request) => !/^(GET|HEAD) /.test(request))).toEqual([]);
});

test("VH-06.3 a version opens read-only without Restore, and is compared with the current diagram", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const versionId = await tagStoredShop(page.request, "First draft", 1);
  await saveWithGiftCards(page.request);
  const shareId = await shareOnlineShop(page.request);

  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(`/s/${shareId}`);
  await expectSharedView(visitor, "Online shop");
  await openSharedHistory(visitor);
  const versionPage = await openSharedVersion(visitor, "First draft");
  await expect(versionPage).toHaveURL(`/s/${shareId}/versions/${versionId}`);
  await expect(card(versionPage, "gift_cards")).toHaveCount(0);
  await expect(card(versionPage, "orders")).toHaveCount(1);
  await expect(versionPage.getByText(privateNote)).toHaveCount(0);
  await expectVersionCannotBeEdited(versionPage, ["users", "orders"]);
  await checkComparisonFromTheVersionPage(versionPage, "First draft", `/s/${shareId}`);
  await expect(card(versionPage, "gift_cards")).toHaveCount(1);

  // The same from the list, which gets the focus back.
  await compareWithCurrent(visitor, "First draft");
  await expect(compareCounts(visitor)).toHaveText(/^[1-9]\d* added, /);
  await expect(
    comparedCanvas(visitor).locator('[data-table-node][data-change="added"]'),
  ).toHaveCount(1);
  await exitCompare(visitor).click();
  await expect(sharedVersion(visitor, "First draft")).toBeFocused();
  await expect(card(visitor, "gift_cards")).toHaveCount(1);
  expect((await storedDiagram(page)).revision).toBe(2);
});

test("VH-06.3 a wrong version and a diagram that is private again look the same, and the embed has no History", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const versionId = await tagStoredShop(page.request, "First draft", 1);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  const sent = recordApiRequests(visitor);
  await visitor.goto(`/embed/${shareId}`);
  await expectEmbed(visitor.mainFrame(), "Online shop");
  await expect(historyButton(visitor)).toHaveCount(0);
  await expect(sharedHistory(visitor)).toHaveCount(0);
  expect(sent.filter((request) => request.includes("/versions"))).toEqual([]);

  const expectVersionNotShared = async (path: string) => {
    await visitor.goto(path);
    await expect(sharedMessage(visitor)).toHaveText("This version is not shared.");
    await expect(visitor.getByRole("main")).toContainText(
      "It may have been deleted, or its diagram is no longer shared.",
    );
    await expect(versionBar(visitor)).toHaveCount(0);
    await expect(visitor.getByRole("link")).toHaveCount(0);
    await expect(drawnTables(visitor)).toHaveCount(0);
  };
  await expectVersionNotShared(`/s/${shareId}/versions/no-such-version`);
  await expectVersionNotShared(`/s/abc/versions/${versionId}`);
  await setVisibility(page.request, "private");
  await expectVersionNotShared(`/s/${shareId}/versions/${versionId}`);
});

test("VH-06.1 a diagram without versions says so, on a phone too, and axe finds nothing", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(`/s/${shareId}`);
  await expectSharedView(visitor, "Online shop");
  await openSharedHistory(visitor);
  await expect(sharedHistory(visitor)).toContainText("No versions yet.");
  await expectNoAxeViolationsInBothThemes(visitor, "the shared view with an empty history");
  await checkHistoryFitsAPhone(visitor);
});
