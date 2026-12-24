// A version's own page on the static build (VH-03, VH-04.4): read-only, from browser storage,
// writing nothing. The server build's half is in tests/server/version-page.spec.ts.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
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
  drawnTables,
  expectVersionCanBeLookedAt,
  expectVersionCannotBeEdited,
  expectVersionPage,
  openHistoryTab,
  openVersionPreview,
  readStoredVersions,
  readWholeBrowserStorage,
  replaceVersionDocument,
  tagVersion,
  versionBar,
} from "./version-pages";

// Edits stay unsaved until the test saves.
test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

const [usersTable, postsTable] = (
  JSON.parse(blogFileText) as { schema: { tables: { id: string }[] } }
).schema.tables.map((table) => table.id) as [string, string];

/** The blog, saved in this browser with one version, "First draft", and the History tab open. */
async function openTaggedBlog(page: Page) {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
}

test("VH-03.1 Open preview shows the version read-only in a new tab, under its bar", async ({
  page,
}) => {
  await openTaggedBlog(page);
  const [stored] = await readStoredVersions(page);
  const versionPage = await openVersionPreview(page, "First draft");
  await expect(versionPage).toHaveURL(`${basePath}/d/${blogId}/versions/${stored?.id}`);
  await expect(drawnTables(versionPage)).toHaveCount(2);
  await expect(versionBar(versionPage).getByRole("link", { name: "Restore" })).toHaveAttribute(
    "href",
    `${basePath}/d/${blogId}?restore=${stored?.id}`,
  );
  await expect(
    versionBar(versionPage).getByRole("link", { name: "Compare with current" }),
  ).toHaveAttribute("href", `${basePath}/d/${blogId}?compare=${stored?.id}`);
  await expectVersionCanBeLookedAt(versionPage, usersTable);
  await expectVersionCannotBeEdited(versionPage, [usersTable, postsTable]);

  // The address opened directly.
  await versionPage.reload();
  await expectVersionPage(versionPage, "First draft");
});

test("VH-03.2 the page stores nothing, and the diagram stays editable in its own tab", async ({
  page,
}) => {
  await openTaggedBlog(page);
  // The editor saves its view shortly after it stops moving.
  await expect
    .poll(() =>
      page.evaluate((key) => localStorage.getItem(key), `dbtablesketch.viewport.${blogId}`),
    )
    .not.toBeNull();
  const storageBefore = await readWholeBrowserStorage(page);
  const versionPage = await openVersionPreview(page, "First draft");
  await expectVersionCanBeLookedAt(versionPage, usersTable);
  await expectVersionCannotBeEdited(versionPage, [usersTable, postsTable]);
  await expect(page.getByTestId("read-only-banner")).toHaveCount(0);
  await versionPage.close();
  expect(await readWholeBrowserStorage(page)).toBe(storageBefore);

  // With the page open, the first tab edits and saves, and the version stays as tagged.
  const [versionBefore] = await readStoredVersions(page);
  const openPage = await openVersionPreview(page, "First draft");
  await page.bringToFront();
  await renameDiagram(page, "Company blog");
  await saveInBrowser(page);
  await expect(page.getByTestId("saved-state")).toHaveText("saved now · in this browser");
  await openPage.reload();
  await expectVersionPage(openPage, "First draft");
  await openPage.close();
  expect(await readStoredVersions(page)).toEqual([versionBefore]);
  await expect(page.getByTestId("read-only-banner")).toHaveCount(0);
});

test("VH-03.3 an unknown version or diagram shows the not found page", async ({ page }) => {
  await openTaggedBlog(page);
  const [stored] = await readStoredVersions(page);
  for (const path of [
    `/d/${blogId}/versions/no-such-version`,
    `/d/no-such-diagram/versions/${stored?.id}`,
  ]) {
    await page.goto(`${basePath}${path}`);
    await expect(page.getByTestId("editor-problem")).toHaveText(
      "This version is not in this browser",
    );
    await expect(page.getByRole("link", { name: "Back to your diagrams" })).toBeVisible();
    await expect(drawnTables(page)).toHaveCount(0);
  }
});

test("VH-04.4 a version of a newer app opens read-only and Restore is disabled", async ({
  page,
}) => {
  await openTaggedBlog(page);
  const [stored] = await readStoredVersions(page);
  const newerText = readFileSync(
    new URL(
      "../../../../packages/file-format/fixtures/newer/blog-version-8.dbts.json",
      import.meta.url,
    ),
    "utf8",
  );
  await replaceVersionDocument(page, stored?.id ?? "", newerText);
  const versionPage = await openVersionPreview(page, "First draft");
  await expect(versionBar(versionPage)).toContainText("This version was tagged by a newer app.");
  await expect(versionBar(versionPage).getByRole("button", { name: "Restore" })).toBeDisabled();
  await expect(versionBar(versionPage).getByRole("link")).toHaveText(["Compare with current"]);
  await versionPage.close();
  expect((await readStoredVersions(page))[0]?.documentText).toBe(newerText);
});

test("VH-04.4 an older version is opened upgraded, and stays stored as it was", async ({
  page,
}) => {
  await openTaggedBlog(page);
  const [stored] = await readStoredVersions(page);
  const olderText = readFileSync(
    new URL(
      "../../../../packages/file-format/fixtures/upgrade/blog-version-1.dbts.json",
      import.meta.url,
    ),
    "utf8",
  );
  await replaceVersionDocument(page, stored?.id ?? "", olderText);
  const versionPage = await openVersionPreview(page, "First draft");
  await expect(versionBar(versionPage).getByRole("link", { name: "Restore" })).toBeVisible();
  await versionPage.close();
  expect((await readStoredVersions(page))[0]?.documentText).toBe(olderText);
});
