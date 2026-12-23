// A version's own page on the server build, against the real binary (VH-03): read-only, from the
// server, sending it no change.
import type { Page } from "@playwright/test";

import { answeredStorageState } from "../e2e/first-visit-answered";
import {
  drawnTables,
  expectVersionCanBeLookedAt,
  expectVersionCannotBeEdited,
  expectVersionPage,
  openHistoryTab,
  openVersionPreview,
  tagVersion,
  versionBar,
} from "../e2e/version-pages";
import { admin, openSignUpThroughApi, signUpMemberInPage } from "./account-steps";
import {
  isOnlineShopSave,
  onlineShopId,
  onlineShopText,
  openOnlineShopFromServer,
  renameDiagram,
  storedDiagram,
  turnAutosaveOff,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const versionsAddress = `/api/diagrams/${onlineShopId}/versions`;

async function firstVersionId(page: Page): Promise<string> {
  const answer = await page.request.get(versionsAddress);
  expect(answer.status()).toBe(200);
  const [version] = (await answer.json()) as { version_id: string }[];
  return version?.version_id ?? "";
}

test("VH-03.1 VH-03.2 the page is read-only, sends the server no change, and the diagram stays editable", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await turnAutosaveOff(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  const { revision } = await storedDiagram(page);

  const changesSent: string[] = [];
  page.context().on("request", (request) => {
    // The editor's own tab may still send the thumbnail of its last save.
    if (request.method() !== "GET" && request.frame().page() !== page) {
      changesSent.push(`${request.method()} ${request.url()}`);
    }
  });
  const versionPage = await openVersionPreview(page, "First draft");
  const versionId = await firstVersionId(page);
  await expect(versionPage).toHaveURL(`/d/${onlineShopId}/versions/${versionId}`);
  await expect(versionBar(versionPage).getByRole("link", { name: "Restore" })).toHaveAttribute(
    "href",
    `/d/${onlineShopId}?restore=${versionId}`,
  );
  await expectVersionCanBeLookedAt(versionPage, "orders");
  await expectVersionCannotBeEdited(versionPage, ["users", "orders"]);
  await versionPage.close();
  expect(changesSent).toEqual([]);
  expect((await storedDiagram(page)).revision).toBe(revision);

  const openPage = await openVersionPreview(page, "First draft");
  await page.bringToFront();
  await expect(page.getByTestId("read-only-banner")).toHaveCount(0);
  await renameDiagram(page, "Corner shop");
  const saving = page.waitForResponse(isOnlineShopSave);
  await page.keyboard.press("ControlOrMeta+s");
  expect((await saving).status()).toBe(200);
  await openPage.reload();
  await expectVersionPage(openPage, "First draft");
  expect(await storedDiagram(page)).toEqual({ revision: revision + 1, name: "Corner shop" });
});

test("VH-03.3 the server answers the version exactly as tagged after an edit and a save", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await tagVersion(page, "First draft");
  const versionAddress = `${versionsAddress}/${await firstVersionId(page)}`;
  const asTagged = await (await page.request.get(versionAddress)).text();
  expect(JSON.parse(asTagged).document).toEqual(JSON.parse(onlineShopText));

  const saving = page.waitForResponse(isOnlineShopSave);
  await renameDiagram(page, "Corner shop");
  await page.keyboard.press("ControlOrMeta+s");
  expect((await saving).status()).toBe(200);
  expect((await storedDiagram(page)).name).toBe("Corner shop");
  expect(await (await page.request.get(versionAddress)).text()).toBe(asTagged);
});

test("VH-03.3 an unknown version, and another user's, answer 404 and show the not found page", async ({
  page,
  browser,
}) => {
  await openOnlineShopFromServer(page);
  await tagVersion(page, "First draft");
  const versionId = await firstVersionId(page);
  await openSignUpThroughApi(page.request, true);
  const origin = new URL(page.url()).origin;
  const memberContext = await browser.newContext({
    baseURL: origin,
    storageState: answeredStorageState(origin),
  });
  const memberPage = await memberContext.newPage();
  await signUpMemberInPage(memberPage);

  for (const [visitor, unreadableId] of [
    [page, "no-such-version"],
    [memberPage, versionId],
  ] as const) {
    const answer = await visitor.request.get(`${versionsAddress}/${unreadableId}`);
    expect(answer.status()).toBe(404);
    expect(await answer.json()).toMatchObject({ error: { code: "not_found" } });
    await visitor.goto(`/d/${onlineShopId}/versions/${unreadableId}`);
    await expect(visitor.getByTestId("editor-problem")).toHaveText(
      "This version is not on this server",
    );
    await expect(drawnTables(visitor)).toHaveCount(0);
  }
  await memberContext.close();
});

test("VH-03.3 signed out, the page goes to sign-in and comes back", async ({ page, browser }) => {
  await openOnlineShopFromServer(page);
  await tagVersion(page, "First draft");
  const versionPath = `/d/${onlineShopId}/versions/${await firstVersionId(page)}`;
  const origin = new URL(page.url()).origin;
  const visitorContext = await browser.newContext({
    baseURL: origin,
    storageState: answeredStorageState(origin),
  });
  const visitor = await visitorContext.newPage();
  await visitor.goto(versionPath);
  await expect(visitor).toHaveURL((url) => url.pathname === "/login");
  await visitor.getByLabel("Email").fill(admin.email);
  await visitor.getByLabel("Password").fill(admin.password);
  await visitor.getByRole("button", { name: "Sign in" }).click();
  await expect(visitor).toHaveURL(versionPath);
  await expectVersionPage(visitor, "First draft");
  await visitorContext.close();
});
