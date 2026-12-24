// Share and Manage access on the server build, against the real binary (SH-02, DM-09): the steps of
// the design preview (tests/e2e/sharing-manage-access.spec.ts), and what the server and visitors
// see of them.
import type { Page } from "@playwright/test";

import { chooseFileMenuItem } from "../e2e/diagram-files";
import {
  accessChoice,
  accessDialog,
  checkBadgeOpensManageAccess,
  checkNewLink,
  checkPublicAndPrivate,
  checkShareMenuOfAPrivateDiagram,
  checkSharingByKeyboard,
  checkSharingWithAxe,
  checkViewAccessInSettings,
  linkField,
  newLinkDialog,
  openManageAccess,
  publicBadge,
  shareButton,
  sharingThemes,
  shownLink,
  toastText,
} from "../e2e/manage-access-pages";
import { expectNotShared, expectSharedView } from "../e2e/shared-view-pages";
import { openSnapshotDialog } from "../e2e/snapshot-link-pages";
import { cardOf, countListRequests, goBackThroughTheLogo } from "./dashboard-pages";
import {
  onlineShopId,
  openOnlineShop,
  openOnlineShopFromServer,
  storedDiagram,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, recordApiRequests, setVisibility } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const isVisibilityAddress = (url: URL) => url.pathname.endsWith("/visibility");

/** What the server says about the online shop to its owner. */
async function storedAccess(page: Page): Promise<{ visibility: string; share_id: string | null }> {
  const answer = await page.request.get(`/api/diagrams/${onlineShopId}`);
  const { visibility, share_id } = await answer.json();
  return { visibility, share_id };
}

test("SH-02.1 the Share menu says why a private diagram has no link", async ({ page }) => {
  await openOnlineShopFromServer(page);
  await checkShareMenuOfAPrivateDiagram(page);
});

test("SH-02.2 SH-02.3 DM-09.1 a diagram goes public, its link is copied, and it goes private", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const sent = recordApiRequests(page);
  await checkPublicAndPrivate(page);
  const visibilityRequest = `PUT /api/diagrams/${onlineShopId}/visibility`;
  expect(sent.filter((request) => request === visibilityRequest)).toHaveLength(2);
  expect(await storedAccess(page)).toEqual({ visibility: "private", share_id: null });
  expect((await storedDiagram(page)).revision).toBe(1);
});

test("SH-02.2 SH-02.3 DM-09.3 the link opens for a visitor, and the dashboard's card follows", async ({
  page,
  browser,
  server,
}) => {
  await openOnlineShopFromServer(page);
  await openManageAccess(page);
  await accessChoice(page, "Public").check();
  const link = await shownLink(page);
  expect(link).toBe(`${server.origin}/s/${(await storedAccess(page)).share_id}`);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(link);
  await expectSharedView(visitor, "Online shop");

  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  const sent = recordApiRequests(page);
  const listRequests = countListRequests(page);
  await goBackThroughTheLogo(page);
  const card = cardOf(page, onlineShopId);
  await expect(card.locator("[data-diagram-visibility]")).toHaveText("Public");
  await expect(card.getByRole("link")).toHaveAccessibleName(/, 17 tables, public, edited /);
  // The list says it: no document is loaded for the badge.
  expect(listRequests()).toBe(1);
  expect(sent).not.toContain(`GET /api/diagrams/${onlineShopId}`);

  await setVisibility(page.request, "private");
  await page.reload();
  await expect(card.locator("[data-diagram-visibility]")).toHaveText("Private");
  await expect(card.getByRole("link")).toHaveAccessibleName(/, 17 tables, private, edited /);
});

test("SH-02.2 a request that fails puts the choice back and says why", async ({ page }) => {
  await openOnlineShopFromServer(page);
  await page.route(isVisibilityAddress, (route) =>
    route.fulfill({
      status: 500,
      json: { error: { code: "internal", message: "Something went wrong here." } },
    }),
  );
  await openManageAccess(page);
  await accessChoice(page, "Public").click();
  await expect(toastText(page, "The access was not changed")).toBeVisible();
  await expect(toastText(page, "Something went wrong here.")).toBeVisible();
  await expect(accessChoice(page, "Private")).toBeChecked();
  await expect(accessChoice(page, "Public")).not.toBeChecked();
  await expect(linkField(page)).toHaveCount(0);
  await expect(publicBadge(page)).toHaveCount(0);
  expect((await storedAccess(page)).visibility).toBe("private");

  await page.unroute(isVisibilityAddress);
  await accessChoice(page, "Public").check();
  await shownLink(page);
});

test("SH-02.3 where the browser refuses the clipboard the link is selected to copy by hand", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  // As on a server without HTTPS.
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }),
  );
  await openManageAccess(page);
  await accessChoice(page, "Public").check();
  const link = await shownLink(page);
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);

  await shareButton(page).click();
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await expect(toastText(page, "The link was not copied").first()).toBeVisible();
  await expect(accessDialog(page)).toBeVisible();
  await accessDialog(page).getByRole("button", { name: "Copy", exact: true }).click();
  await expect(linkField(page)).toBeFocused();
  const selected = await linkField(page).evaluate((field: HTMLInputElement) =>
    field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0),
  );
  expect(selected).toBe(link);
});

test("DM-09.2 the Public badge opens Manage access", async ({ page }) => {
  await openOnlineShopFromServer(page);
  await checkBadgeOpensManageAccess(page);
});

test("SH-02.4 a new link opens the diagram, and the old one says it is not shared", async ({
  page,
  browser,
  server,
}) => {
  await openOnlineShopFromServer(page);
  const { oldLink, newLink } = await checkNewLink(page);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(oldLink);
  await expectNotShared(visitor);
  await visitor.goto(newLink);
  await expectSharedView(visitor, "Online shop");

  // Made private in another browser: there is no link to replace.
  await setVisibility(page.request, "private");
  await accessDialog(page).getByRole("button", { name: "New link" }).click();
  await newLinkDialog(page).getByRole("button", { name: "New link" }).click();
  await expect(toastText(page, "The new link was not made")).toBeVisible();
  await expect(newLinkDialog(page)).toHaveCount(0);
  await expect(accessChoice(page, "Private")).toBeChecked();
});

test("SH-02.5 View access in Diagram settings is no undo step and leaves nothing unsaved", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await checkViewAccessInSettings(page);
  expect((await storedDiagram(page)).revision).toBe(1);
});

test("SH-02.5 a refused View access is said in Diagram settings, and nothing else is changed", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await page.route(isVisibilityAddress, (route) => route.abort());
  await chooseFileMenuItem(page, "Diagram settings");
  const settings = page.getByRole("dialog", { name: "Diagram settings" });
  await settings.getByRole("textbox", { name: "Name" }).fill("Corner market");
  await accessChoice(page, "Public").check();
  await settings.getByRole("button", { name: "Apply" }).click();
  await expect(settings.getByRole("alert")).toContainText("Could not reach the server.");
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");

  // The form is as it was, so Apply can be tried again.
  await page.unroute(isVisibilityAddress);
  await settings.getByRole("button", { name: "Apply" }).click();
  await expect(settings).toHaveCount(0);
  await expect(page.getByTestId("editor-title")).toHaveText("Corner market");
  await expect(publicBadge(page)).toBeVisible();
});

test("SH-02.6 Share and Manage access work by keyboard", async ({ page }) => {
  await openOnlineShopFromServer(page);
  await checkSharingByKeyboard(page);
});

for (const theme of sharingThemes) {
  test(`SH-02.6 axe finds nothing on Share and Manage access, ${theme.colorScheme}`, async ({
    page,
  }) => {
    await openOnlineShopFromServer(page);
    await checkSharingWithAxe(page, theme);
  });
}

test("DM-09.1 a public diagram has its badge when it is opened, and the playground only a snapshot link", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await setVisibility(page.request, "public");
  await page.reload();
  await expect(publicBadge(page)).toBeVisible();
  await openOnlineShop(page);
  await expect(publicBadge(page)).toBeVisible();

  await page.goto("/draw/d/online-shop");
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  await expect(publicBadge(page)).toHaveCount(0);
  await openSnapshotDialog(page);
  await expect(page.getByRole("menu")).toHaveCount(0);
});
