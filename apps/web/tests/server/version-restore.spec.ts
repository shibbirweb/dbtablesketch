// Restoring a version in the server build's editor, against the real binary (VH-04.1, VH-04.3): a
// new revision, and SV-06.10's question when the diagram was saved elsewhere.
import type { Page } from "@playwright/test";

import {
  askToRestoreVersion,
  confirmRestore,
  openHistoryTab,
  openVersionPreview,
  restoreQuestion,
  tagCurrentFirst,
  tagVersion,
  versionBar,
  versionNames,
} from "../e2e/version-pages";
import {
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

const versionsAddress = `/api/diagrams/${onlineShopId}/versions`;

type VersionAnswer = { version_id: string; name: string; revision: number };

async function versionsOnServer(page: Page): Promise<VersionAnswer[]> {
  const answer = await page.request.get(versionsAddress);
  expect(answer.status()).toBe(200);
  return (await answer.json()) as VersionAnswer[];
}

async function versionText(page: Page, version: VersionAnswer | undefined): Promise<string> {
  return (await page.request.get(`${versionsAddress}/${version?.version_id}`)).text();
}

async function saveNow(page: Page): Promise<void> {
  const saving = page.waitForResponse(isOnlineShopSave);
  await page.keyboard.press("ControlOrMeta+s");
  expect((await saving).status()).toBe(200);
}

test("VH-04.1 VH-04.3 restoring gives a new revision and keeps the earlier versions", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await turnAutosaveOff(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await renameDiagram(page, "Corner shop");
  await saveNow(page);
  const { revision } = await storedDiagram(page);
  const [firstDraft] = await versionsOnServer(page);
  const asTagged = await versionText(page, firstDraft);

  await askToRestoreVersion(page, "First draft");
  await restoreQuestion(page, "First draft").getByRole("button", { name: "Cancel" }).click();
  await expect(restoreQuestion(page, "First draft")).toHaveCount(0);
  expect(await storedDiagram(page)).toEqual({ revision, name: "Corner shop" });
  expect(await versionsOnServer(page)).toHaveLength(1);

  await askToRestoreVersion(page, "First draft");
  const saving = page.waitForResponse(isOnlineShopSave);
  await confirmRestore(page, "First draft").click();
  const save = await saving;
  expect(save.status()).toBe(200);
  expect(new URL(save.url()).searchParams.get("base_revision")).toBe(String(revision));
  await expect(restoreQuestion(page, "First draft")).toHaveCount(0);
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  await expect(versionNames(page)).toHaveText(["Before restoring First draft", "First draft"]);
  expect(await storedDiagram(page)).toEqual({ revision: revision + 1, name: "Online shop" });
  const [taggedFirst, stillThere] = await versionsOnServer(page);
  expect(taggedFirst).toMatchObject({ name: "Before restoring First draft", revision });
  expect(await versionText(page, stillThere)).toBe(asTagged);

  // Without the box: one more revision, no more versions.
  await askToRestoreVersion(page, "Before restoring First draft");
  await tagCurrentFirst(page).uncheck();
  await confirmRestore(page, "Before restoring First draft").click();
  await expect(page.getByTestId("editor-title")).toHaveText("Corner shop");
  await expect
    .poll(() => storedDiagram(page))
    .toEqual({ revision: revision + 2, name: "Corner shop" });
  expect(await versionsOnServer(page)).toHaveLength(2);
});

test("VH-04.3 a diagram saved in another browser asks the save's question after the restore", async ({
  page,
  browser,
}) => {
  await openOnlineShopFromServer(page);
  await turnAutosaveOff(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await renameDiagram(page, "Corner shop");
  await saveNow(page);

  const otherPage = await pageInAnotherBrowser(browser, new URL(page.url()).origin);
  await otherPage.goto(`/d/${onlineShopId}`);
  await expect(otherPage.getByTestId("editor-title")).toHaveText("Corner shop");
  await renameDiagram(otherPage, "Saved elsewhere");
  await saveNow(otherPage);
  const stored = await storedDiagram(page);

  await askToRestoreVersion(page, "First draft");
  await tagCurrentFirst(page).uncheck();
  await confirmRestore(page, "First draft").click();
  const question = page.locator("[data-revision-conflict-dialog]");
  await expect(question).toBeVisible();
  await expect(restoreQuestion(page, "First draft")).toHaveCount(0);
  // The restored version is open, unsaved, and the server still has the other browser's.
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  expect(await storedDiagram(page)).toEqual(stored);

  await question.getByRole("button", { name: "Reload" }).click();
  await expect(question).toHaveCount(0);
  await expect(page.getByTestId("editor-title")).toHaveText("Saved elsewhere");
  expect(await storedDiagram(page)).toEqual(stored);
  await otherPage.context().close();
});

test("VH-04.1 Restore on the version's page asks in the editor", async ({ page }) => {
  await openOnlineShopFromServer(page);
  await turnAutosaveOff(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await renameDiagram(page, "Corner shop");
  await saveNow(page);
  const versionPage = await openVersionPreview(page, "First draft");
  await page.close();
  await versionBar(versionPage).getByRole("link", { name: "Restore" }).click();
  await expect(restoreQuestion(versionPage, "First draft")).toBeVisible();
  await expect(versionPage).toHaveURL(`/d/${onlineShopId}`);
  await confirmRestore(versionPage, "First draft").click();
  await expect(versionPage.getByTestId("editor-title")).toHaveText("Online shop");
  await expect.poll(async () => (await storedDiagram(versionPage)).name).toBe("Online shop");
});
