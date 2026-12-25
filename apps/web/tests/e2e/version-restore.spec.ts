// Restoring a version on the static build (VH-04): from the History tab and from the version's own
// page, saved at once in browser storage and the linked file. The server build's half is in
// tests/server/version-restore.spec.ts, the design preview's in version-history-preview.spec.ts.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import { hasRecoveryDraft, readSavedDocumentText } from "./browser-storage";
import { chooseDeviceFile, putDeviceFile, readDeviceFile, useDeviceFiles } from "./device-files";
import {
  blogFileText,
  blogId,
  openBlogFromTheList,
  renameDiagram,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import {
  askToRestoreVersion,
  confirmRestore,
  historyTab,
  openHistoryTab,
  openVersionPreview,
  readStoredVersions,
  replaceVersionDocument,
  restoreQuestion,
  tagCurrentFirst,
  tagVersion,
  versionBar,
  versionNames,
  versionRow,
} from "./version-pages";

// Edits stay unsaved until the test saves, tags or restores.
test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

const diagramTitle = (page: Page) => page.getByTestId("editor-title");
const savedState = (page: Page) => page.getByTestId("saved-state");

/** The blog tagged as "First draft", then renamed to "Company blog" without saving. */
async function openEditedBlog(page: Page) {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await renameDiagram(page, "Company blog");
}

/** A document without what every change stamps. */
function withoutChangeTime(documentText: string | null) {
  const document = JSON.parse(documentText ?? "{}");
  delete document.meta.updated_at;
  delete document.meta.app_version;
  return document;
}

function readFixture(path: string): string {
  return readFileSync(
    new URL(`../../../../packages/file-format/fixtures/${path}`, import.meta.url),
    "utf8",
  );
}

test("VH-04.1 VH-04.3 Restore asks, tags the current diagram first, and saves the version at once", async ({
  page,
}) => {
  await openEditedBlog(page);
  const [firstDraft] = await readStoredVersions(page);
  const savedBefore = await readSavedDocumentText(page, blogId);

  await askToRestoreVersion(page, "First draft");
  await restoreQuestion(page, "First draft").getByRole("button", { name: "Cancel" }).click();
  await expect(restoreQuestion(page, "First draft")).toHaveCount(0);
  await expect(diagramTitle(page)).toHaveText("Company blog");
  expect(await readSavedDocumentText(page, blogId)).toBe(savedBefore);
  expect(await readStoredVersions(page)).toEqual([firstDraft]);

  await askToRestoreVersion(page, "First draft");
  await confirmRestore(page, "First draft").click();
  await expect(restoreQuestion(page, "First draft")).toHaveCount(0);
  await expect(diagramTitle(page)).toHaveText("Blog");
  await expect(savedState(page)).toHaveText("saved now · in this browser");
  await expect(versionNames(page)).toHaveText(["Before restoring First draft", "First draft"]);
  const versions = await readStoredVersions(page);
  expect(versions.find(({ id }) => id === firstDraft?.id)).toEqual(firstDraft);
  // The unsaved rename was saved and is in the version tagged first.
  const taggedFirst = versions.find(({ name }) => name === "Before restoring First draft");
  expect(JSON.parse(taggedFirst?.documentText ?? "{}").name).toBe("Company blog");
  expect(withoutChangeTime(await readSavedDocumentText(page, blogId))).toEqual(
    withoutChangeTime(firstDraft?.documentText ?? null),
  );
});

test("VH-04.1 VH-04.2 without the box nothing is tagged, and undo takes the restore back", async ({
  page,
}) => {
  await openEditedBlog(page);
  await askToRestoreVersion(page, "First draft");
  await tagCurrentFirst(page).uncheck();
  await confirmRestore(page, "First draft").click();
  await expect(diagramTitle(page)).toHaveText("Blog");
  await expect(savedState(page)).toHaveText("saved now · in this browser");
  await expect(versionNames(page)).toHaveText(["First draft"]);
  await expect(versionRow(page, "First draft")).toBeFocused();

  await page.keyboard.press("ControlOrMeta+z");
  await expect(diagramTitle(page)).toHaveText("Company blog");
  await expect(savedState(page)).toHaveText(/^unsaved changes/);
});

test("VH-04.3 restoring writes the linked file too", async ({ page }) => {
  await useDeviceFiles(page);
  await page.goto(`${basePath}/`);
  await putDeviceFile(page, "blog.dbts.json", blogFileText);
  await chooseDeviceFile(page, "open", "blog.dbts.json");
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(diagramTitle(page)).toHaveText("Blog");
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await renameDiagram(page, "Company blog");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByText("Saved to blog.dbts.json")).toBeVisible();
  expect(JSON.parse((await readDeviceFile(page, "blog.dbts.json")) ?? "{}").name).toBe(
    "Company blog",
  );

  await askToRestoreVersion(page, "First draft");
  await tagCurrentFirst(page).uncheck();
  await confirmRestore(page, "First draft").click();
  await expect(restoreQuestion(page, "First draft")).toHaveCount(0);
  await expect(savedState(page)).toContainText("saved now");
  const fileText = await readDeviceFile(page, "blog.dbts.json");
  expect(JSON.parse(fileText ?? "{}").name).toBe("Blog");
  expect(await readSavedDocumentText(page, blogId)).toBe(fileText);
});

test("VH-04.3 a linked file changed on disk asks its question over the restored diagram", async ({
  page,
}) => {
  await useDeviceFiles(page);
  await page.goto(`${basePath}/`);
  await putDeviceFile(page, "blog.dbts.json", blogFileText);
  await chooseDeviceFile(page, "open", "blog.dbts.json");
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(diagramTitle(page)).toHaveText("Blog");
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await renameDiagram(page, "Company blog");
  await putDeviceFile(
    page,
    "blog.dbts.json",
    blogFileText.replace('"name": "Blog"', '"name": "Blog from elsewhere"'),
  );

  await askToRestoreVersion(page, "First draft");
  await tagCurrentFirst(page).uncheck();
  await confirmRestore(page, "First draft").click();
  const question = page.getByRole("dialog", { name: "The file changed on disk" });
  await expect(question).toBeVisible();
  await expect(restoreQuestion(page, "First draft")).toHaveCount(0);
  await expect(diagramTitle(page)).toHaveText("Blog");
  await question.getByRole("button", { name: "Overwrite" }).click();
  await expect(question).toHaveCount(0);
  await expect
    .poll(async () => JSON.parse((await readDeviceFile(page, "blog.dbts.json")) ?? "{}").name)
    .toBe("Blog");
});

test("VH-04.1 Restore on the version's page asks in the editor, once", async ({ page }) => {
  await openEditedBlog(page);
  await saveInBrowser(page);
  const versionPage = await openVersionPreview(page, "First draft");
  // The diagram is not open in another tab any more.
  await page.close();
  await versionBar(versionPage).getByRole("link", { name: "Restore" }).click();
  await expect(restoreQuestion(versionPage, "First draft")).toBeVisible();
  await expect(versionPage).toHaveURL(`${basePath}/d/${blogId}`);
  await versionPage.reload();
  await expect(diagramTitle(versionPage)).toHaveText("Company blog");
  await expect(versionNames(versionPage)).toHaveText(["First draft"]);
  await expect(restoreQuestion(versionPage, "First draft")).toHaveCount(0);
});

test("VH-04.1 with the diagram open in another tab, Restore on the page asks after Edit here", async ({
  page,
}) => {
  await openEditedBlog(page);
  await saveInBrowser(page);
  const versionPage = await openVersionPreview(page, "First draft");
  await versionBar(versionPage).getByRole("link", { name: "Restore" }).click();
  await expect(versionPage.getByTestId("read-only-banner")).toBeVisible();
  await expect(versionNames(versionPage)).toHaveText(["First draft"]);
  await expect(restoreQuestion(versionPage, "First draft")).toHaveCount(0);

  await versionPage.getByRole("button", { name: "Edit here" }).click();
  await expect(restoreQuestion(versionPage, "First draft")).toBeVisible();
  await confirmRestore(versionPage, "First draft").click();
  await expect(diagramTitle(versionPage)).toHaveText("Blog");
  await expect(versionNames(versionPage)).toHaveText([
    "Before restoring First draft",
    "First draft",
  ]);
  expect(JSON.parse((await readSavedDocumentText(versionPage, blogId)) ?? "{}").name).toBe("Blog");
});

test("VH-04.1 the question from the address waits for the recovery offer's answer", async ({
  page,
  context,
}) => {
  await openEditedBlog(page);
  const [firstDraft] = await readStoredVersions(page);
  // The draft of the unsaved rename.
  await expect.poll(() => hasRecoveryDraft(page, blogId)).toBe(true);
  await page.close({ runBeforeUnload: false });
  const reopened = await context.newPage();
  await reopened.goto(`${basePath}/d/${blogId}?restore=${firstDraft?.id}`);
  const offer = reopened.getByTestId("recovery-offer");
  await expect(offer).toBeVisible();
  await expect(reopened).toHaveURL(`${basePath}/d/${blogId}`);
  await expect(restoreQuestion(reopened, "First draft")).toHaveCount(0);
  await offer.getByRole("button", { name: "Restore changes" }).click();
  await expect(restoreQuestion(reopened, "First draft")).toBeVisible();
  await expect(diagramTitle(reopened)).toHaveText("Company blog");
});

test("VH-04.1 an unknown version in the address says so and leaves the diagram as it is", async ({
  page,
}) => {
  await openEditedBlog(page);
  await saveInBrowser(page);
  await page.goto(`${basePath}/d/${blogId}?restore=no-such-version`);
  await expect(page.getByText("This version is not in this browser")).toBeVisible();
  await expect(page).toHaveURL(`${basePath}/d/${blogId}`);
  await expect(diagramTitle(page)).toHaveText("Company blog");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("VH-04.4 a version of a newer app changes nothing, and its Restore is then disabled", async ({
  page,
}) => {
  await openEditedBlog(page);
  const [stored] = await readStoredVersions(page);
  await replaceVersionDocument(
    page,
    stored?.id ?? "",
    readFixture("newer/blog-version-9.dbts.json"),
  );
  await askToRestoreVersion(page, "First draft");
  await confirmRestore(page, "First draft").click();
  await expect(restoreQuestion(page, "First draft").getByRole("alert")).toHaveText(
    "This version was tagged by a newer app.",
  );
  await expect(confirmRestore(page, "First draft")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(restoreQuestion(page, "First draft")).toHaveCount(0);
  await expect(diagramTitle(page)).toHaveText("Company blog");
  await expect(savedState(page)).toHaveText(/^unsaved changes/);
  expect(await readStoredVersions(page)).toHaveLength(1);

  await versionRow(page, "First draft").press("Shift+F10");
  const restoreItem = page.getByRole("menuitem", { name: "Restore" });
  await expect(restoreItem).toHaveAttribute("aria-disabled", "true");
  await expect(restoreItem).toContainText("This version was tagged by a newer app.");
});

test("VH-04.4 an older version is restored upgraded, and stays stored as it was", async ({
  page,
}) => {
  await openEditedBlog(page);
  const [stored] = await readStoredVersions(page);
  const olderText = readFixture("upgrade/blog-version-1.dbts.json");
  await replaceVersionDocument(page, stored?.id ?? "", olderText);
  await askToRestoreVersion(page, "First draft");
  await tagCurrentFirst(page).uncheck();
  await confirmRestore(page, "First draft").click();
  await expect(restoreQuestion(page, "First draft")).toHaveCount(0);
  await expect(diagramTitle(page)).toHaveText(JSON.parse(olderText).name);
  const saved = JSON.parse((await readSavedDocumentText(page, blogId)) ?? "{}");
  expect(saved.id).toBe(blogId);
  expect(saved.format_version).toBe(JSON.parse(blogFileText).format_version);
  expect((await readStoredVersions(page))[0]?.documentText).toBe(olderText);
  await expect(historyTab(page)).toBeVisible();
});
