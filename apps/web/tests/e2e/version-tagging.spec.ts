// Tagging, listing and deleting versions on the real editor of the static build, where they are
// kept in browser storage (VH-01.1, VH-01.2, VH-01.4, VH-02.1, VH-02.3). The server build's half
// is in tests/server/version-tagging.spec.ts, the design preview's in
// version-history-preview.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import {
  blogId,
  chooseFileMenuItem,
  downloadWithSaveAs,
  openBlogFromTheList,
  renameDiagram,
  saveAsDialog,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import { goOfflineAfterPrefetch } from "./offline-pages";
import {
  confirmTag,
  deleteVersion,
  historyTab,
  openHistoryTab,
  readStoredVersions,
  tagButton,
  tagDialog,
  tagDialogName,
  tagDialogNote,
  tagVersion,
  versionNames,
  versionRow,
} from "./version-pages";

// Edits stay unsaved until the test saves or tags.
test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

/** The blog diagram, saved in this browser and open. */
async function openSavedBlog(page: Page) {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
}

/** Makes every write to the saved documents fail as a full browser storage does, or stops that. */
async function setStorageFull(page: Page, isFull: boolean) {
  await page.evaluate((isFull) => {
    const testWindow = window as unknown as { isStorageFull?: boolean };
    if (testWindow.isStorageFull === undefined) {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...record: Parameters<typeof put>) {
        if (testWindow.isStorageFull) {
          throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
        }
        return put.apply(this, record);
      };
    }
    testWindow.isStorageFull = isFull;
  }, isFull);
}

test("VH-01.1 the panel, File and the command palette open Tag a version; Cancel and Escape tag nothing", async ({
  page,
}) => {
  await openSavedBlog(page);
  await openHistoryTab(page);
  await expect(historyTab(page)).toContainText("No versions yet.");

  await tagButton(page).click();
  await expect(tagDialogName(page)).toBeFocused();
  await expect(confirmTag(page)).toBeDisabled();
  await tagDialogName(page).fill("   ");
  await expect(confirmTag(page)).toBeDisabled();
  await tagDialogName(page).fill("a".repeat(101));
  await expect(confirmTag(page)).toBeDisabled();
  await tagDialogName(page).fill("Not tagged");
  await tagDialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(tagDialog(page)).toHaveCount(0);

  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette.getByRole("combobox").fill("tag a version");
  await expect(palette.getByRole("option").first()).toContainText("Tag a version");
  await page.keyboard.press("Enter");
  await expect(tagDialogName(page)).toHaveValue("");
  await tagDialogName(page).fill("Not tagged");
  await page.keyboard.press("Escape");
  await expect(tagDialog(page)).toHaveCount(0);
  await expect(historyTab(page)).toContainText("No versions yet.");
  expect(await readStoredVersions(page)).toEqual([]);

  await chooseFileMenuItem(page, "Tag a version");
  await tagDialogName(page).fill("  Release 1  ");
  await page.keyboard.press("Enter");
  await expect(versionNames(page)).toHaveText(["Release 1"]);
});

test("VH-01.2 tagging saves unsaved changes first, so the version has them", async ({ page }) => {
  await openSavedBlog(page);
  await renameDiagram(page, "Company blog");
  await expect(page.getByTestId("saved-state")).toHaveText(/^unsaved changes/);
  await tagVersion(page, "Renamed");
  await expect(page.getByTestId("saved-state")).toHaveText("saved now · in this browser");
  const [version] = await readStoredVersions(page);
  expect(version).toMatchObject({ diagramId: blogId, name: "Renamed", note: "", author: null });
  expect(JSON.parse(version?.documentText ?? "{}").name).toBe("Company blog");
});

test("VH-01.2 a diagram never saved asks Save as first; cancelled, Tag a version keeps its fields", async ({
  page,
}) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await openHistoryTab(page);
  await expect(historyTab(page)).toContainText("No versions yet.");
  await tagButton(page).click();
  await tagDialogName(page).fill("First version");
  await tagDialogNote(page).fill("Before the review");
  await confirmTag(page).click();

  // Escape closes Save as alone, and the focus is back in Tag a version.
  await expect(saveAsDialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(saveAsDialog(page)).toHaveCount(0);
  await expect(tagDialog(page).getByRole("alert")).toContainText("The diagram is not saved yet.");
  await expect(tagDialogName(page)).toHaveValue("First version");
  await expect(tagDialogNote(page)).toHaveValue("Before the review");
  await expect(confirmTag(page)).toBeFocused();
  expect(await readStoredVersions(page)).toEqual([]);

  await page.keyboard.press("Enter");
  await saveAsDialog(page).getByText("Browser", { exact: true }).click();
  await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
  await expect(saveAsDialog(page)).toHaveCount(0);
  await expect(tagDialog(page)).toHaveCount(0);
  await expect(versionNames(page)).toHaveText(["First version"]);
  await expect(page.getByTestId("saved-state")).toHaveText("saved now · in this browser");
  const [version] = await readStoredVersions(page);
  expect(JSON.parse(version?.documentText ?? "{}")).toMatchObject({ id: blogId, name: "Blog" });
});

test("VH-01.2 a save that fails tags nothing and the dialog says why", async ({ page }) => {
  await openSavedBlog(page);
  await renameDiagram(page, "Company blog");
  await setStorageFull(page, true);
  await chooseFileMenuItem(page, "Tag a version");
  await tagDialogName(page).fill("Too much");
  await confirmTag(page).click();
  await expect(tagDialog(page).getByRole("alert")).toContainText("Browser storage is full");
  await expect(tagDialogName(page)).toHaveValue("Too much");
  expect(await readStoredVersions(page)).toEqual([]);

  await setStorageFull(page, false);
  await confirmTag(page).click();
  await expect(tagDialog(page)).toHaveCount(0);
  const [version] = await readStoredVersions(page);
  expect(JSON.parse(version?.documentText ?? "{}").name).toBe("Company blog");
});

test("VH-02.1 VH-02.3 VH-01.4 versions are listed newest first, also after a reload, until deleted", async ({
  page,
}) => {
  await openSavedBlog(page);
  await openHistoryTab(page);
  await tagVersion(page, "First draft");
  await tagVersion(page, "Reviewed", "After the review");
  await expect(versionNames(page)).toHaveText(["Reviewed", "First draft"]);

  await page.reload();
  await expect(versionNames(page)).toHaveText(["Reviewed", "First draft"]);
  await expect(historyTab(page).locator("[data-version-note]")).toHaveText(["After the review"]);
  await expect(historyTab(page).locator("[data-version-author]")).toHaveCount(0);
  const taggedTimes = historyTab(page).locator("time");
  await expect(taggedTimes).toHaveCount(2);
  const taggedAt = (await taggedTimes.first().getAttribute("datetime")) ?? "";
  const taggedTimeInWords = await page.evaluate(
    (time) =>
      new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
        new Date(time),
      ),
    taggedAt,
  );
  await expect(taggedTimes.first()).toHaveText(taggedTimeInWords);

  await deleteVersion(page, "Reviewed");
  await expect(versionNames(page)).toHaveText(["First draft"]);
  await expect(versionRow(page, "First draft")).toBeFocused();
  await page.reload();
  await expect(versionNames(page)).toHaveText(["First draft"]);
  expect((await readStoredVersions(page)).map(({ name }) => name)).toEqual(["First draft"]);
});

test("VH-01.4 Save as > Download writes no version, and deleting the diagram deletes its versions", async ({
  page,
}) => {
  await openSavedBlog(page);
  await tagVersion(page, "Only in the browser", "A note of the version");
  const downloadedText = await downloadWithSaveAs(page);
  expect(JSON.parse(downloadedText)).toMatchObject({ id: blogId, name: "Blog" });
  expect(downloadedText).not.toContain("Only in the browser");
  expect(downloadedText).not.toContain("A note of the version");
  await expect(saveAsDialog(page)).toHaveCount(0);
  expect(await readStoredVersions(page)).toHaveLength(1);

  await page.goto(`${basePath}/`);
  await page.getByRole("button", { name: "Actions for Blog" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page
    .getByRole("dialog", { name: 'Delete "Blog"?' })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  expect(await readStoredVersions(page)).toEqual([]);
});

test("PG-08.6 a tab that is read-only lists the versions, and says why it cannot tag or delete", async ({
  page,
  context,
}) => {
  await openSavedBlog(page);
  await tagVersion(page, "First draft");
  const secondTab = await context.newPage();
  await secondTab.goto(`${basePath}/d/${blogId}`);
  await expect(secondTab.getByTestId("read-only-banner")).toBeVisible();
  await openHistoryTab(secondTab);
  await expect(versionNames(secondTab)).toHaveText(["First draft"]);
  await expect(tagButton(secondTab)).toBeDisabled();
  await expect(historyTab(secondTab)).toContainText("open in another tab, so it is read-only here");
  await versionRow(secondTab, "First draft").press("Shift+F10");
  await expect(secondTab.getByRole("menuitem", { name: "Delete version" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await secondTab.keyboard.press("Escape");

  await secondTab.getByRole("button", { name: "Edit here" }).click();
  await expect(tagButton(secondTab)).toBeEnabled();
  await expect(tagButton(page)).toBeHidden();
  await openHistoryTab(page);
  await expect(tagButton(page)).toBeDisabled();
});

test("PG-10.2 a version is tagged and deleted with the network gone", async ({ page }) => {
  await openSavedBlog(page);
  const failedRequestUrls = await goOfflineAfterPrefetch(page);
  await openHistoryTab(page);
  await tagVersion(page, "Offline");
  await expect(versionNames(page)).toHaveText(["Offline"]);
  await deleteVersion(page, "Offline");
  await expect(historyTab(page)).toContainText("No versions yet.");
  await expect(tagButton(page)).toBeFocused();
  expect(failedRequestUrls).toEqual([]);
});
