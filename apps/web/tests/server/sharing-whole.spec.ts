// Sharing from start to end on the server build, against the real binary (SH-01 to SH-04, VH-06): a
// diagram is made public, looked at signed out and embedded in another site, saved, given a new link
// and made private, and every old address opens nothing. And a tab that did not know (SH-04.2).
import type { APIRequestContext, Page, Response } from "@playwright/test";

import { card } from "../e2e/canvas-behavior-pages";
import { expectEmbed } from "../e2e/embed-pages";
import {
  accessChoice,
  accessDialog,
  newLinkDialog,
  openManageAccess,
  publicBadge,
  shownLink,
} from "../e2e/manage-access-pages";
import { expectNotShared, expectSharedView, sharedMessage } from "../e2e/shared-view-pages";
import {
  onlineShopId,
  openOnlineShopFromServer,
  renameDiagram,
  storedDiagram,
} from "./diagram-steps";
import { frameNamed, startEmbeddingSite } from "./embedding-site";
import { expect, test } from "./server-fixture";
import { openVisitorPage, setVisibility } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const nextUpload = (page: Page): Promise<Response> =>
  page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      new URL(response.url()).pathname.endsWith("/share-image"),
  );

async function save(page: Page): Promise<void> {
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
}

const shareIdOf = (link: string) => new URL(link).pathname.replace("/s/", "");

async function readImage(request: APIRequestContext, shareId: string): Promise<Buffer> {
  const answer = await request.get(`/api/shared/${shareId}/image.png`);
  expect(answer.status()).toBe(200);
  return answer.body();
}

test("SH-01.3 SH-02.4 SH-03.7 SH-04.3 VH-06.2 a diagram is shared, saved, given a new link and made private", async ({
  page,
  browser,
  server,
}) => {
  test.setTimeout(120_000);
  await openOnlineShopFromServer(page);
  const tagged = await page.request.post(`/api/diagrams/${onlineShopId}/versions`, {
    data: { name: "First draft", note: "", revision: 1 },
  });
  const { version_id: versionId } = (await tagged.json()) as { version_id: string };
  const visitor = await openVisitorPage(browser, server.origin);

  /** Every address of a share id opens nothing, in the browser and on the API. */
  const expectNothingOpens = async (shareId: string) => {
    for (const path of [`/s/${shareId}`, `/embed/${shareId}`]) {
      await visitor.goto(path);
      await expectNotShared(visitor);
    }
    await visitor.goto(`/s/${shareId}/versions/${versionId}`);
    await expect(sharedMessage(visitor)).toHaveText("This version is not shared.");
    for (const path of ["", "/image.png", "/versions", `/versions/${versionId}`]) {
      const answer = await visitor.request.get(`/api/shared/${shareId}${path}`);
      expect(answer.status(), path).toBe(404);
    }
  };

  const firstUpload = nextUpload(page);
  await openManageAccess(page);
  await accessChoice(page, "Public").check();
  const oldShareId = shareIdOf(await shownLink(page));
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  expect((await firstUpload).status()).toBe(204);
  const firstImage = await readImage(visitor.request, oldShareId);

  const site = await startEmbeddingSite({ embed: `${server.origin}/embed/${oldShareId}` });
  try {
    const siteVisitor = await visitor.context().newPage();
    await siteVisitor.goto(site.origin);
    await expectEmbed(await frameNamed(siteVisitor, "embed"), "Online shop");
    await visitor.goto(`/s/${oldShareId}`);
    await expectSharedView(visitor, "Online shop");

    const secondUpload = nextUpload(page);
    await page
      .getByRole("toolbar", { name: "Canvas tools" })
      .getByRole("button", { name: "Table", exact: true })
      .click();
    await expect(page.getByTestId("status-bar")).toContainText("18 tables");
    await save(page);
    expect((await secondUpload).status()).toBe(204);
    const secondImage = await readImage(visitor.request, oldShareId);
    expect(secondImage.equals(firstImage)).toBe(false);
    await visitor.reload();
    await expectSharedView(visitor, "Online shop");
    const answer = await visitor.request.get(`/api/shared/${oldShareId}`);
    const { document } = (await answer.json()) as {
      document: { schema: { tables: { id: string }[] } };
    };
    expect(document.schema.tables).toHaveLength(18);
    await visitor.keyboard.press("Shift+1");
    await expect(card(visitor, document.schema.tables.at(-1)!.id)).toHaveCount(1);

    const thirdUpload = nextUpload(page);
    await openManageAccess(page);
    await accessDialog(page).getByRole("button", { name: "New link" }).click();
    await newLinkDialog(page).getByRole("button", { name: "New link" }).click();
    await expect(newLinkDialog(page)).toHaveCount(0);
    expect((await thirdUpload).status()).toBe(204);
    const newShareId = shareIdOf(await shownLink(page));
    expect(newShareId).not.toBe(oldShareId);
    await siteVisitor.reload();
    await expect((await frameNamed(siteVisitor, "embed")).getByTestId("shared-message")).toHaveText(
      "This diagram is not shared.",
    );
    await expectNothingOpens(oldShareId);
    await visitor.goto(`/s/${newShareId}`);
    await expectSharedView(visitor, "Online shop");
    await readImage(visitor.request, newShareId);

    await accessChoice(page, "Private").check();
    await page.keyboard.press("Escape");
    await expect(publicBadge(page)).toHaveCount(0);
    await expect
      .poll(async () => (await visitor.request.get(`/api/shared/${newShareId}`)).status())
      .toBe(404);
    await expectNothingOpens(newShareId);
    await expectNothingOpens(oldShareId);
  } finally {
    await site.close();
  }
});

test("SH-04.2 DM-09.1 a tab open before the diagram was made public in another one follows at its next save", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await expect(publicBadge(page)).toHaveCount(0);

  const otherTab = await page.context().newPage();
  await otherTab.goto(`/d/${onlineShopId}`);
  await expect(otherTab.getByTestId("editor-title")).toHaveText("Online shop");
  await openManageAccess(otherTab);
  await accessChoice(otherTab, "Public").check();
  const shareId = shareIdOf(await shownLink(otherTab));
  await otherTab.close();
  await page.bringToFront();
  await expect(publicBadge(page)).toHaveCount(0);

  const upload = nextUpload(page);
  await renameDiagram(page, "Corner shop");
  await save(page);
  await expect(publicBadge(page)).toBeVisible();
  const sent = await upload;
  expect(sent.status()).toBe(204);
  expect(new URL(sent.url()).searchParams.get("revision")).toBe(
    String((await storedDiagram(page)).revision),
  );
  await readImage(page.request, shareId);
  await openManageAccess(page);
  expect(shareIdOf(await shownLink(page))).toBe(shareId);
  await page.keyboard.press("Escape");

  await setVisibility(page.request, "private");
  await renameDiagram(page, "Village shop");
  await save(page);
  await expect(publicBadge(page)).toHaveCount(0);
});
