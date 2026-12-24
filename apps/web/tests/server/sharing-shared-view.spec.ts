// The shared view of a public diagram on the server build, against the real binary (SH-01.5,
// SH-01.6, SH-03.6, SH-03.7). `page` is the owner's; visitors come in browsers of their own.
import type { APIRequestContext, Page } from "@playwright/test";

import { card, clickHeader } from "../e2e/canvas-behavior-pages";
import {
  expectFitsAPhone,
  expectNoAxeViolationsInBothThemes,
  expectNotShared,
  expectSharedShopIsReadOnly,
  expectSharedView,
  expectTablePanelWithoutInputs,
  openInEditor,
  sharedMessage,
  tablePanel,
} from "../e2e/shared-view-pages";
import { drawnTables } from "../e2e/version-pages";
import { openSignUpThroughApi, signUpMemberInPage } from "./account-steps";
import { onlineShopId, onlineShopText, storedDiagram, storeOnlineShop } from "./diagram-steps";
import { expect, test } from "./server-fixture";
import {
  openVisitorPage,
  recordApiRequests,
  setPageVisibility,
  setVisibility,
  shareOnlineShop,
} from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const checkEveryMilliseconds = 30_000;

/** The requests a visitor's page may send: the shared diagram, the source link and the owner check. */
function allowedRequests(shareId: string): string[] {
  return [
    `GET /api/shared/${shareId}`,
    "GET /api/instance/public",
    `HEAD /api/diagrams/${onlineShopId}`,
  ];
}

const sharedRequestsIn = (sent: string[]) =>
  sent.filter((request) => request.startsWith("GET /api/shared/")).length;

/** Saves the online shop as its owner, with a table more and a column more in `orders`. */
async function saveWithGiftCards(ownerRequest: APIRequestContext): Promise<void> {
  const shop = JSON.parse(onlineShopText);
  const users = shop.schema.tables.find((table: { id: string }) => table.id === "users");
  const orders = shop.schema.tables.find((table: { id: string }) => table.id === "orders");
  shop.schema.tables.push({
    ...users,
    id: "gift_cards",
    name: "gift_cards",
    group_id: null,
    columns: [{ ...users.columns[0], id: "gift_card_id" }],
    indexes: [],
    checks: [],
  });
  orders.columns.push({ ...orders.columns.at(-1), id: "gift_code", name: "gift_code" });
  // Over the orders, so it is in view wherever they are.
  shop.layout.tables.gift_cards = { ...shop.layout.tables.orders };
  const answer = await ownerRequest.put(`/api/diagrams/${onlineShopId}?base_revision=1`, {
    data: JSON.stringify(shop),
    headers: { "Content-Type": "application/json" },
  });
  expect(answer.status()).toBe(200);
}

const viewOf = (page: Page) => page.locator(".svelte-flow__viewport").getAttribute("style");

test("SH-01.5 signed out, the shared view is read-only and the server's revision stays", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  const sent = recordApiRequests(visitor);
  await visitor.goto(`/s/${shareId}`);
  await expectSharedView(visitor, "Online shop");
  await expect(visitor).toHaveURL(`/s/${shareId}`);
  await expect(visitor).toHaveTitle(/^Online shop \| /);
  await expectSharedShopIsReadOnly(visitor);
  await expectTablePanelWithoutInputs(visitor);
  await expect(openInEditor(visitor)).toHaveCount(0);

  expect(sent.filter((request) => !allowedRequests(shareId).includes(request))).toEqual([]);
  expect((await storedDiagram(page)).revision).toBe(1);
});

test("SH-01.6 the owner has Open in editor, another signed-in user does not", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  await openSignUpThroughApi(page.request, true);
  const member = await openVisitorPage(browser, server.origin);
  await signUpMemberInPage(member);
  const isOwnerAnswer = member.waitForResponse(
    (response) => response.request().method() === "HEAD",
  );
  await member.goto(`/s/${shareId}`);
  await expectSharedView(member, "Online shop");
  expect((await isOwnerAnswer).status()).toBe(404);
  await expect(openInEditor(member)).toHaveCount(0);

  await page.goto(`/s/${shareId}`);
  await expectSharedView(page, "Online shop");
  await expect(openInEditor(page)).toHaveAttribute("href", `/d/${onlineShopId}`);
  await expect(page.getByTestId("saved-state")).toHaveCount(0);
  await openInEditor(page).click();
  await expect(page).toHaveURL(`/d/${onlineShopId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
});

test("SH-03.6 a save shows after 30 seconds without a reload, keeping pan, zoom and selection", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.clock.install();
  const sent = recordApiRequests(visitor);
  const statuses: number[] = [];
  visitor.on("response", (response) => {
    if (new URL(response.url()).pathname === `/api/shared/${shareId}`) {
      statuses.push(response.status());
    }
  });
  await visitor.goto(`/s/${shareId}`);
  await expectSharedView(visitor, "Online shop");
  await visitor.emulateMedia({ reducedMotion: "reduce" });
  await visitor.keyboard.press("Shift+1");
  await visitor.keyboard.press("-");
  await clickHeader(visitor, "orders");
  await expect(tablePanel(visitor)).toBeVisible();
  const view = await viewOf(visitor);
  expect(sharedRequestsIn(sent)).toBe(1);

  await visitor.clock.runFor(checkEveryMilliseconds);
  await expect.poll(() => statuses).toEqual([200, 304]);

  await saveWithGiftCards(page.request);
  await expect(card(visitor, "gift_cards")).toHaveCount(0);
  await visitor.clock.runFor(checkEveryMilliseconds);
  await expect(card(visitor, "gift_cards")).toHaveCount(1);
  expect(statuses).toEqual([200, 304, 200]);
  await expect(tablePanel(visitor).locator('[data-shared-column="gift_code"]')).toHaveCount(1);
  await expect(visitor.locator(".svelte-flow__node.selected")).toHaveCount(1);
  expect(await viewOf(visitor)).toBe(view);
});

test("SH-03.6 a hidden page asks nothing, and asks at once when it is shown again", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.clock.install();
  const sent = recordApiRequests(visitor);
  await visitor.goto(`/s/${shareId}`);
  await expectSharedView(visitor, "Online shop");
  await setPageVisibility(visitor, "hidden");
  await saveWithGiftCards(page.request);
  await visitor.clock.runFor(4 * checkEveryMilliseconds);
  expect(sharedRequestsIn(sent)).toBe(1);
  await setPageVisibility(visitor, "visible");
  await expect(card(visitor, "gift_cards")).toHaveCount(1);
  expect(sharedRequestsIn(sent)).toBe(2);
});

test("SH-03.6 a failed check leaves the diagram, and the next one draws the save", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.clock.install();
  await visitor.goto(`/s/${shareId}`);
  await expectSharedView(visitor, "Online shop");
  await saveWithGiftCards(page.request);
  let failedChecks = 0;
  await visitor.route("**/api/shared/**", async (route) => {
    failedChecks += 1;
    await route.abort();
  });
  await visitor.clock.runFor(checkEveryMilliseconds);
  await expect.poll(() => failedChecks).toBe(1);
  await expectSharedView(visitor, "Online shop");
  await expect(card(visitor, "gift_cards")).toHaveCount(0);
  await visitor.unroute("**/api/shared/**");
  // The turn after the failed one is planned once its answer has reached the page.
  await expect(async () => {
    await visitor.clock.runFor(checkEveryMilliseconds);
    await expect(card(visitor, "gift_cards")).toHaveCount(1, { timeout: 1000 });
  }).toPass();
});

test("SH-03.7 a private diagram, an old share id and a wrong one say the same, without the app", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const oldShareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.clock.install();
  await visitor.goto(`/s/${oldShareId}`);
  await expectSharedView(visitor, "Online shop");

  // Already open, it says so at its next check.
  await setVisibility(page.request, "private");
  await visitor.clock.runFor(checkEveryMilliseconds);
  await expectNotShared(visitor);
  await expect(visitor).toHaveTitle(/^Not shared \| /);

  const newShareId = await shareOnlineShop(page.request);
  expect(newShareId).not.toBe(oldShareId);
  for (const wrongShareId of [oldShareId, "abc", "a".repeat(200)]) {
    await visitor.goto(`/s/${wrongShareId}`);
    await expectNotShared(visitor);
  }
  // The owner too: the link is no way to a diagram that is not shared.
  await page.goto(`/s/${oldShareId}`);
  await expectNotShared(page);

  await visitor.goto(`/s/${newShareId}`);
  await expectSharedView(visitor, "Online shop");
  expect((await page.request.delete(`/api/diagrams/${onlineShopId}`)).ok()).toBe(true);
  await visitor.clock.runFor(checkEveryMilliseconds);
  await expectNotShared(visitor);
});

test("SH-01.5 a document of a newer app is shown with a word about it", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  const newerShop = { ...JSON.parse(onlineShopText), format_version: 999 };
  await visitor.route("**/api/shared/**", (route) =>
    route.fulfill({ json: { revision: 1, updated_at: "", document: newerShop } }),
  );
  await visitor.goto(`/s/${shareId}`);
  await expectSharedView(visitor, "Online shop");
  await expect(visitor.getByRole("banner")).toContainText("Saved by a newer version of the app");
});

test("SH-01.5 a server that does not answer is said, and the page opens once it does", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.clock.install();
  await visitor.route("**/api/shared/**", (route) => route.abort());
  await visitor.goto(`/s/${shareId}`);
  await expect(sharedMessage(visitor)).toHaveText("The diagram could not be opened");
  await expect(drawnTables(visitor)).toHaveCount(0);
  await visitor.unroute("**/api/shared/**");
  await visitor.clock.runFor(checkEveryMilliseconds);
  await expectSharedView(visitor, "Online shop");
});

test("SH-01.5 SH-03.7 the shared view fits a phone, and axe finds nothing on it or its message", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(`/s/${shareId}`);
  await expectSharedView(visitor, "Online shop");
  await expectFitsAPhone(visitor);
  await expectNoAxeViolationsInBothThemes(visitor, "the shared view on a phone");
  await visitor.setViewportSize({ width: 1600, height: 1000 });
  await expectNoAxeViolationsInBothThemes(visitor, "the shared view with a selected table");
  await visitor.goto("/s/abc");
  await expectNotShared(visitor);
  await expectNoAxeViolationsInBothThemes(visitor, "a diagram that is not shared");
});
