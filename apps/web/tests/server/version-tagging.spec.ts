// Tagging, listing and deleting versions in the server build's editor, against the real binary
// (VH-01.1, VH-01.2, VH-02.1, VH-02.3): the server keeps them, with their author.
import type { Page } from "@playwright/test";

import {
  confirmTag,
  deleteVersion,
  historyTab,
  openHistoryTab,
  tagButton,
  tagDialog,
  tagDialogName,
  tagDialogNote,
  tagVersion,
  versionNames,
} from "../e2e/version-pages";
import { admin } from "./account-steps";
import {
  failSaves,
  isOnlineShopSave,
  onlineShopId,
  openOnlineShop,
  openOnlineShopFromServer,
  pageInAnotherBrowser,
  renameDiagram,
  stopFailingSaves,
  storedDiagram,
  turnAutosaveOff,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const versionsAddress = `/api/diagrams/${onlineShopId}/versions`;

type VersionAnswer = { version_id: string; name: string; note: string; revision: number };

async function versionsOnServer(page: Page): Promise<VersionAnswer[]> {
  const answer = await page.request.get(versionsAddress);
  expect(answer.status()).toBe(200);
  return (await answer.json()) as VersionAnswer[];
}

test("VH-01.1 VH-02.1 VH-02.3 a version is tagged, listed with its author after a reload, and deleted on the server", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await openHistoryTab(page);
  await expect(historyTab(page)).toContainText("No versions yet.");
  await tagButton(page).click();
  await expect(confirmTag(page)).toBeDisabled();
  await tagDialogName(page).fill("Not tagged");
  await page.keyboard.press("Escape");
  await expect(tagDialog(page)).toHaveCount(0);
  expect(await versionsOnServer(page)).toEqual([]);

  await tagVersion(page, "First draft");
  await tagVersion(page, "Reviewed", "After the review");
  await expect(versionNames(page)).toHaveText(["Reviewed", "First draft"]);
  await page.reload();
  await expect(versionNames(page)).toHaveText(["Reviewed", "First draft"]);
  await expect(historyTab(page).locator("[data-version-note]")).toHaveText(["After the review"]);
  await expect(historyTab(page).locator("[data-version-author]")).toHaveText([
    admin.name,
    admin.name,
  ]);
  await expect(historyTab(page).locator("time")).toHaveCount(2);

  const [reviewed] = await versionsOnServer(page);
  expect(reviewed).toMatchObject({ name: "Reviewed", note: "After the review", revision: 1 });
  await deleteVersion(page, "Reviewed");
  await expect(versionNames(page)).toHaveText(["First draft"]);
  const deleted = await page.request.get(`${versionsAddress}/${reviewed?.version_id}`);
  expect(deleted.status()).toBe(404);
  expect((await versionsOnServer(page)).map(({ name }) => name)).toEqual(["First draft"]);
});

test("VH-01.2 tagging saves unsaved changes first; a save that fails tags nothing", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await turnAutosaveOff(page);
  await renameDiagram(page, "Corner shop");
  await failSaves(page, (route) => route.abort());
  await openHistoryTab(page);
  await tagButton(page).click();
  await tagDialogName(page).fill("Renamed");
  await tagDialogNote(page).fill("With its new name");
  await confirmTag(page).click();
  await expect(tagDialog(page).getByRole("alert")).toContainText("Could not reach the server");
  await expect(tagDialogName(page)).toHaveValue("Renamed");
  await expect(tagDialogNote(page)).toHaveValue("With its new name");
  expect(await versionsOnServer(page)).toEqual([]);

  await stopFailingSaves(page);
  await confirmTag(page).click();
  await expect(tagDialog(page)).toHaveCount(0);
  await expect(versionNames(page)).toHaveText(["Renamed"]);
  const { revision, name } = await storedDiagram(page);
  expect(name).toBe("Corner shop");
  const [version] = await versionsOnServer(page);
  expect(version?.revision).toBe(revision);
  const loaded = await page.request.get(`${versionsAddress}/${version?.version_id}`);
  expect((await loaded.json()).document.name).toBe("Corner shop");
});

test("VH-01.2 a diagram saved in another browser asks the save's question and tags nothing until it is answered", async ({
  page,
  browser,
}) => {
  await openOnlineShopFromServer(page);
  const otherPage = await pageInAnotherBrowser(browser, new URL(page.url()).origin);
  await otherPage.setViewportSize({ width: 1600, height: 1000 });
  await openOnlineShop(otherPage);
  const firstSave = page.waitForResponse(isOnlineShopSave);
  await renameDiagram(page, "Corner shop");
  expect((await firstSave).status()).toBe(200);

  await openHistoryTab(otherPage);
  await tagButton(otherPage).click();
  await tagDialogName(otherPage).fill("Release 1");
  await confirmTag(otherPage).click();
  const question = otherPage.locator("[data-revision-conflict-dialog]");
  await expect(question).toBeVisible();
  // Escape closes the question alone; tagging again asks it again.
  await otherPage.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(tagDialogName(otherPage)).toHaveValue("Release 1");
  await expect(tagDialog(otherPage).getByRole("alert")).toContainText(
    "This diagram was changed in another tab or browser.",
  );
  expect(await versionsOnServer(page)).toEqual([]);

  await confirmTag(otherPage).click();
  await question.getByRole("button", { name: "Reload" }).click();
  await expect(question).toHaveCount(0);
  await expect(otherPage.getByTestId("editor-title")).toHaveText("Corner shop");
  await expect(tagDialogName(otherPage)).toHaveValue("Release 1");
  await confirmTag(otherPage).click();
  await expect(versionNames(otherPage)).toHaveText(["Release 1"]);
  expect((await versionsOnServer(page)).map(({ revision }) => revision)).toEqual([
    (await storedDiagram(page)).revision,
  ]);
  await otherPage.context().close();
});
