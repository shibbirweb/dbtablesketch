// The embed on the server build, against the real binary (SH-03): its dialog, the embed on its own
// and in a page of another site, and what it asks the server. `page` is the owner's; visitors come
// in browsers of their own.
import type { BrowserContext, Page } from "@playwright/test";

import { card } from "../e2e/canvas-behavior-pages";
import {
  barButton,
  checkEmbedCanBeLookedAt,
  checkEmbedCannotBeEdited,
  checkEmbedFitsASmallFrame,
  checkEmbedFollowsTheSystemTheme,
  checkSnippetIsCopied,
  embedDialog,
  embedView,
  expectEmbed,
  openEmbedDialog,
  openInApp,
} from "../e2e/embed-pages";
import { allowClipboard, shareButton } from "../e2e/manage-access-pages";
import {
  expectNoAxeViolationsInBothThemes,
  expectNotShared,
  expectSharedView,
} from "../e2e/shared-view-pages";
import { onlineShopId, onlineShopText, storeOnlineShop } from "./diagram-steps";
import { frameNamed, startEmbeddingSite } from "./embedding-site";
import { expect, test } from "./server-fixture";
import {
  checkEveryMilliseconds,
  openVisitorPage,
  recordApiRequests,
  saveWithGiftCards,
  setPageVisibility,
  setVisibility,
  shareOnlineShop,
} from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

/** As in a frame of another site when the browser blocks third-party cookies: storage throws. */
async function blockBrowserStorage(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const refuse = () => {
      throw new DOMException("Access is denied for this document.", "SecurityError");
    };
    for (const name of ["localStorage", "sessionStorage", "indexedDB"]) {
      Object.defineProperty(window, name, { configurable: true, get: refuse });
    }
    Object.defineProperty(document, "cookie", { configurable: true, get: refuse, set: refuse });
  });
}

/** Everything the page throws from now on. */
function recordPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test("SH-03.1 Embed shows a preview and HTML whose title holds any name", async ({ page }) => {
  await allowClipboard(page);
  const shop = { ...JSON.parse(onlineShopText), name: 'The "best" <shop> & more' };
  await storeOnlineShop(page);
  const renamed = await page.request.put(`/api/diagrams/${onlineShopId}?base_revision=1`, {
    data: JSON.stringify(shop),
    headers: { "Content-Type": "application/json" },
  });
  expect(renamed.status()).toBe(200);
  const shareId = await shareOnlineShop(page.request);
  await page.goto(`/d/${onlineShopId}`);
  await expect(page.getByTestId("editor-title")).toHaveText(shop.name);
  const embedAddress = new URL(`/embed/${shareId}`, page.url()).href;
  const preview = await openEmbedDialog(page, shop.name);
  expect(preview.url()).toBe(embedAddress);
  await checkSnippetIsCopied(
    page,
    `<iframe src="${embedAddress}" title="The &quot;best&quot; &lt;shop&gt; &amp; more" width="100%" height="600" style="border: 0" allow="fullscreen" allowfullscreen></iframe>`,
  );
  await page.keyboard.press("Escape");
  await expect(embedDialog(page)).toHaveCount(0);
  await expect(shareButton(page)).toBeFocused();
});

test("SH-03.2 the embed is the read-only canvas with its bar, and opens the shared view", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(`/embed/${shareId}`);
  const embed = visitor.mainFrame();
  await expectEmbed(embed, "Online shop");
  await checkEmbedCanBeLookedAt(visitor, embed);
  await checkEmbedCannotBeEdited(visitor, embed);
  const opening = visitor.context().waitForEvent("page");
  await openInApp(embed).click();
  const sharedView = await opening;
  await expect(sharedView).toHaveURL(`/s/${shareId}`);
  await expectSharedView(sharedView, "Online shop");
});

test("SH-03.2 the embed fits a small frame, and its theme leaves the app's alone", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto("/login");
  await visitor.evaluate(() => localStorage.setItem("mode-watcher-mode", "dark"));
  await visitor.goto(`/embed/${shareId}`);
  const embed = visitor.mainFrame();
  await expectEmbed(embed, "Online shop");
  await checkEmbedFollowsTheSystemTheme(visitor, embed);
  await checkEmbedFitsASmallFrame(visitor, embed);
  await visitor.goto("/login");
  expect(await visitor.evaluate(() => localStorage.getItem("mode-watcher-mode"))).toBe("dark");
});

test("SH-03.4 another site can frame the embed, and not the shared view or the editor", async ({
  page,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const site = await startEmbeddingSite({
    embed: `${server.origin}/embed/${shareId}`,
    shared: `${server.origin}/s/${shareId}`,
    editor: `${server.origin}/d/${onlineShopId}`,
  });
  try {
    await page.goto(site.origin);
    const embed = await frameNamed(page, "embed");
    await expectEmbed(embed, "Online shop");
    await checkEmbedCanBeLookedAt(page, embed);

    const isFullScreen = () => embed.evaluate(() => document.fullscreenElement !== null);
    await barButton(embed, "Full screen").click();
    await expect.poll(isFullScreen).toBe(true);
    await expect(barButton(embed, "Exit full screen")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect.poll(isFullScreen).toBe(false);
    await expect(barButton(embed, "Full screen")).toBeVisible();

    // The browser shows its own page in place of the two it blocks.
    for (const name of ["shared", "editor"]) {
      const blocked = await frameNamed(page, name);
      await expect.poll(() => blocked.url()).toMatch(/^chrome-error:/);
      await expect(blocked.locator("[data-table-node]")).toHaveCount(0);
    }
  } finally {
    await site.close();
  }
});

test("SH-03.4 without the frame's permission there is no Full screen", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const site = await startEmbeddingSite(
    { embed: `${server.origin}/embed/${shareId}` },
    { isFullScreenAllowed: false },
  );
  try {
    const visitor = await openVisitorPage(browser, server.origin);
    await visitor.goto(site.origin);
    const embed = await frameNamed(visitor, "embed");
    await expectEmbed(embed, "Online shop");
    await expect(barButton(embed, "Full screen")).toHaveCount(0);
  } finally {
    await site.close();
  }
});

for (const visitorKind of ["a visitor whose browser blocks storage", "the signed-in owner"]) {
  test(`SH-03.5 the embed asks only for the shared diagram, for ${visitorKind}`, async ({
    page,
    browser,
    server,
  }) => {
    await storeOnlineShop(page);
    const shareId = await shareOnlineShop(page.request);
    const site = await startEmbeddingSite({ embed: `${server.origin}/embed/${shareId}` });
    try {
      let visitor = page;
      if (visitorKind !== "the signed-in owner") {
        visitor = await openVisitorPage(browser, server.origin);
        await blockBrowserStorage(visitor.context());
      }
      const sent = recordApiRequests(visitor);
      const errors = recordPageErrors(visitor);
      await visitor.goto(site.origin);
      const embed = await frameNamed(visitor, "embed");
      await expectEmbed(embed, "Online shop");
      await checkEmbedCanBeLookedAt(visitor, embed);
      // In the frame first, then as a page of its own, where the owner's cookies are sent.
      await visitor.goto(`${server.origin}/embed/${shareId}`);
      await expectEmbed(visitor.mainFrame(), "Online shop");
      await checkEmbedFollowsTheSystemTheme(visitor, visitor.mainFrame());
      expect(new Set(sent)).toEqual(new Set([`GET /api/shared/${shareId}`]));
      expect(errors).toEqual([]);
    } finally {
      await site.close();
    }
  });
}

test("SH-03.6 the embed draws a save after 30 seconds, keeping pan, zoom and selection", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.clock.install();
  const statuses: number[] = [];
  visitor.on("response", (response) => {
    if (new URL(response.url()).pathname === `/api/shared/${shareId}`) {
      statuses.push(response.status());
    }
  });
  await visitor.goto(`/embed/${shareId}`);
  const embed = visitor.mainFrame();
  await expectEmbed(embed, "Online shop");
  await visitor.emulateMedia({ reducedMotion: "reduce" });
  await barButton(embed, "Zoom out").click();
  await card(visitor, "orders").locator(".table-header").click();
  await expect(embed.locator(".svelte-flow__node.selected")).toHaveCount(1);
  const view = await embedView(embed);

  await visitor.clock.runFor(checkEveryMilliseconds);
  await expect.poll(() => statuses).toEqual([200, 304]);
  await saveWithGiftCards(page.request);
  await visitor.clock.runFor(checkEveryMilliseconds);
  await expect(card(visitor, "gift_cards")).toHaveCount(1);
  expect(statuses).toEqual([200, 304, 200]);
  await expect(embed.locator(".svelte-flow__node.selected")).toHaveCount(1);
  expect(await embedView(embed)).toEqual(view);

  // Hidden it asks nothing, and shown again it asks at once.
  await setPageVisibility(visitor, "hidden");
  await visitor.clock.runFor(4 * checkEveryMilliseconds);
  expect(statuses).toHaveLength(3);
  await setPageVisibility(visitor, "visible");
  await expect.poll(() => statuses).toEqual([200, 304, 200, 304]);
});

test("SH-03.7 an embed that is no longer shared says so, without the app", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const oldShareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.clock.install();
  await visitor.goto(`/embed/${oldShareId}`);
  await expectEmbed(visitor.mainFrame(), "Online shop");
  await setVisibility(page.request, "private");
  await visitor.clock.runFor(checkEveryMilliseconds);
  await expectNotShared(visitor);

  const newShareId = await shareOnlineShop(page.request);
  for (const wrongShareId of [oldShareId, "abc"]) {
    await visitor.goto(`/embed/${wrongShareId}`);
    await expectNotShared(visitor);
  }
  await visitor.goto(`/embed/${newShareId}`);
  await expectEmbed(visitor.mainFrame(), "Online shop");
  expect((await page.request.delete(`/api/diagrams/${onlineShopId}`)).ok()).toBe(true);
  await visitor.clock.runFor(checkEveryMilliseconds);
  await expectNotShared(visitor);
});

test("SH-03.2 SH-03.7 axe finds nothing on the embed and its message", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(`/embed/${shareId}`);
  await expectEmbed(visitor.mainFrame(), "Online shop");
  await expectNoAxeViolationsInBothThemes(visitor, "the embed");
  await visitor.goto("/embed/abc");
  await expectNotShared(visitor);
  await expectNoAxeViolationsInBothThemes(visitor, "an embed that is not shared");
});
