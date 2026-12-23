// Compare with current on the static build (VH-05.2 to VH-05.4): a version against the open diagram
// with its unsaved changes, over the editor, which comes back as it was. The server build's half is
// in tests/server/version-compare.spec.ts, how it is drawn in version-compare-preview.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import { hasRecoveryDraft } from "./browser-storage";
import { card, clickHeader } from "./canvas-behavior-pages";
import { coreWorkerOf, crashWorker } from "./core-worker-pages";
import {
  blogFileText,
  blogId,
  openBlogFromTheList,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import {
  compareCounts,
  comparedCanvas,
  comparedChange,
  compareWithCurrent,
  exitCompare,
  expectComparison,
  nextChange,
  previousChange,
} from "./version-compare-pages";
import {
  openHistoryTab,
  openVersionPreview,
  readStoredVersions,
  readWholeBrowserStorage,
  tagVersion,
  versionBar,
  versionRow,
} from "./version-pages";

// Edits stay unsaved until the test saves.
test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

const [usersTable, postsTable] = (
  JSON.parse(blogFileText) as { schema: { tables: { id: string }[] } }
).schema.tables.map((table) => table.id) as [string, string];

const statusBar = (page: Page) => page.getByTestId("status-bar");
const savedState = (page: Page) => page.getByTestId("saved-state");
const selectedNodes = (page: Page) => page.locator(".svelte-flow__node.selected");
const comparedTable = (page: Page, tableId: string) =>
  comparedCanvas(page).locator(`[data-table-node="${tableId}"]`);

/** The blog, saved in this browser with one version, "First draft", and the History tab open. */
async function openTaggedBlog(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
}

/** Deletes the posts table, without saving. */
async function deletePosts(page: Page): Promise<void> {
  await clickHeader(page, postsTable);
  await page.keyboard.press("Delete");
  await expect(card(page, postsTable)).toHaveCount(0);
  await expect(statusBar(page)).toContainText("1 table");
}

test("VH-02.3 VH-05.2 VH-05.3 a version's menu compares it with the unsaved diagram, step by step", async ({
  page,
}) => {
  await openTaggedBlog(page);
  await deletePosts(page);
  await compareWithCurrent(page, "First draft");
  await expect(compareCounts(page)).toHaveText("0 added, 0 changed, 2 removed");
  await expect(comparedTable(page, postsTable)).toHaveAttribute("data-change", "removed");
  await expect(comparedTable(page, usersTable)).not.toHaveAttribute("data-change");

  await nextChange(page).click();
  await expect(comparedChange(page)).toContainText("1 of 2:");
  await expect(comparedChange(page)).toContainText("Table posts, removed");
  await expect(comparedTable(page, postsTable)).toBeInViewport();
  await previousChange(page).click();
  await expect(comparedChange(page)).toContainText(/2 of 2:\s+Relationship .*, removed/);
  await nextChange(page).click();
  await expect(comparedChange(page)).toContainText("1 of 2:");
});

test("VH-05.4 leaving brings the editor back as it was, with nothing stored and undo working", async ({
  page,
}) => {
  await openTaggedBlog(page);
  await deletePosts(page);
  await clickHeader(page, usersTable);
  await expect(savedState(page)).toHaveText(/^unsaved changes/);
  await expect.poll(() => hasRecoveryDraft(page, blogId)).toBe(true);
  const view = page.locator(".svelte-flow__viewport");
  const viewBefore = await view.getAttribute("style");
  const storageBefore = await readWholeBrowserStorage(page);

  for (const leave of [
    () => exitCompare(page).click(),
    () => page.keyboard.press("Escape"),
  ] as const) {
    await compareWithCurrent(page, "First draft");
    await expect(page.getByRole("navigation", { name: "Menu" })).toHaveCount(0);
    await nextChange(page).click();
    await leave();
    await expect(comparedCanvas(page)).toHaveCount(0);
    await expect(versionRow(page, "First draft")).toBeFocused();
    await expect(selectedNodes(page)).toHaveCount(1);
    await expect(selectedNodes(page)).toHaveAttribute("data-id", usersTable);
    expect(await view.getAttribute("style")).toBe(viewBefore);
    await expect(savedState(page)).toHaveText(/^unsaved changes/);
  }
  expect(await readWholeBrowserStorage(page)).toBe(storageBefore);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(card(page, postsTable)).toBeVisible();
  await expect(statusBar(page)).toContainText("2 tables");
});

test("VH-05.4 keys, paste and a dropped file change nothing behind it", async ({ page }) => {
  await openTaggedBlog(page);
  await deletePosts(page);
  await compareWithCurrent(page, "First draft");

  const usersNode = comparedCanvas(page).locator(`.svelte-flow__node[data-id="${usersTable}"]`);
  await usersNode.focus();
  for (const key of [
    "Enter",
    "Delete",
    "Backspace",
    "ControlOrMeta+z",
    "ControlOrMeta+v",
    "ControlOrMeta+s",
    "ControlOrMeta+k",
    "ControlOrMeta+i",
    "t",
    "n",
    "F6",
  ]) {
    await page.keyboard.press(key);
  }
  const dataTransfer = await page.evaluateHandle((text) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], "blog.dbts.json", { type: "application/json" }));
    return transfer;
  }, blogFileText);
  for (const dragEvent of ["dragenter", "dragover", "drop"]) {
    await page.dispatchEvent("body", dragEvent, { dataTransfer });
  }
  await expect(page.getByTestId("file-drop-target")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await exitCompare(page).click();
  await expect(comparedCanvas(page)).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(selectedNodes(page)).toHaveCount(0);
  await expect(statusBar(page)).toContainText("1 table");
  await expect(savedState(page)).toHaveText(/^unsaved changes/);
});

test("VH-05.2 without a difference the bar says so and there is nothing to step to", async ({
  page,
}) => {
  await openTaggedBlog(page);
  await compareWithCurrent(page, "First draft");
  await expect(compareCounts(page)).toHaveText("No differences");
  await expect(nextChange(page)).toBeDisabled();
  await expect(previousChange(page)).toBeDisabled();
});

test("VH-05.4 leaving closes compare mode's core and its import worker", async ({ page }) => {
  await openTaggedBlog(page);
  // Every core session has two workers, its core's and its import's.
  const workerCount = () => page.workers().length;
  await expect.poll(workerCount).toBe(2);
  await compareWithCurrent(page, "First draft");
  await expect.poll(workerCount).toBe(4);
  await exitCompare(page).click();
  await expect.poll(workerCount).toBe(2);
});

test("VH-03.1 Compare with current on a version's page opens it once, also in a read-only tab", async ({
  page,
}) => {
  await openTaggedBlog(page);
  const versionPage = await openVersionPreview(page, "First draft");
  await versionBar(versionPage).getByRole("link", { name: "Compare with current" }).click();
  await expectComparison(versionPage, "First draft");
  await expect(versionPage).toHaveURL(`${basePath}/d/${blogId}`);
  await versionPage.keyboard.press("Escape");
  await expect(comparedCanvas(versionPage)).toHaveCount(0);
  await expect(versionPage.getByTestId("read-only-banner")).toBeVisible();

  await versionPage.reload();
  await expect(statusBar(versionPage)).toContainText("2 tables");
  await expect(comparedCanvas(versionPage)).toHaveCount(0);
});

test("VH-05.2 a version that is gone says so and opens nothing", async ({ page }) => {
  await openTaggedBlog(page);
  await page.goto(`${basePath}/d/${blogId}?compare=no-such-version`);
  await expect(
    page.getByText("This version is no longer there. It may have been deleted."),
  ).toBeVisible();
  await expect(comparedCanvas(page)).toHaveCount(0);
  await expect(statusBar(page)).toContainText("2 tables");
});

test("VH-05.4 another tab that takes the editing over closes it with a word", async ({
  page,
  context,
}) => {
  await openTaggedBlog(page);
  const secondTab = await context.newPage();
  await secondTab.goto(`${basePath}/d/${blogId}`);
  await expect(secondTab.getByTestId("read-only-banner")).toBeVisible();
  await page.bringToFront();
  await compareWithCurrent(page, "First draft");

  await secondTab.getByRole("button", { name: "Edit here" }).click();
  await expect(
    page.getByText("The comparison was closed, because the diagram is now edited in another tab."),
  ).toBeVisible();
  await expect(comparedCanvas(page)).toHaveCount(0);
  await expect(page.getByTestId("read-only-banner")).toBeVisible();
});

test("VH-05.4 a restart of the editor's core closes it with a word", async ({ page }) => {
  await openTaggedBlog(page);
  const editorCore = await coreWorkerOf(page);
  await compareWithCurrent(page, "First draft");
  await crashWorker(editorCore);
  await expect(
    page.getByText("The comparison was closed, because the diagram was opened again."),
  ).toBeVisible();
  await expect(comparedCanvas(page)).toHaveCount(0);
  await expect(statusBar(page)).toContainText("2 tables");
});

test("VH-05.4 leaving the page asks about unsaved changes over it, and Escape answers only that", async ({
  page,
}) => {
  await openTaggedBlog(page);
  await deletePosts(page);
  await compareWithCurrent(page, "First draft");
  await page.evaluate(() => history.back());
  const question = page.getByRole("dialog", { name: "Save changes before leaving?" });
  await expect(question).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(comparedCanvas(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(comparedCanvas(page)).toHaveCount(0);
  await expect(statusBar(page)).toContainText("1 table");
});

test("VH-05.2 the first visit's question waits until compare mode is left", async ({ page }) => {
  await openTaggedBlog(page);
  const [version] = await readStoredVersions(page);
  await page.evaluate(() => localStorage.removeItem("dbtablesketch.saving-preferences"));
  await page.goto(`${basePath}/d/${blogId}?compare=${version?.id}`);
  await expectComparison(page, "First draft");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await exitCompare(page).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
