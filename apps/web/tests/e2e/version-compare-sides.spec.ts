// Choosing both sides of a comparison (VH-08.2) on the static build: any version or the current
// diagram in each selector, and Swap, on the canvas and in the list. The server build's half is in
// tests/server/version-compare-sides.spec.ts, every fixture pair in compared-pair.svelte.test.ts.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import { card, clickHeader } from "./canvas-behavior-pages";
import {
  blogFileText,
  blogId,
  openBlogFromTheList,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import {
  changeList,
  chooseSide,
  compareBar,
  compareCounts,
  comparedCanvas,
  comparedChange,
  compareView,
  compareWithCurrent,
  exitCompare,
  expectComparison,
  expectSides,
  listRow,
  newerSide,
  nextChange,
  olderSide,
  showUnchanged,
  swapSides,
} from "./version-compare-pages";
import {
  openHistoryTab,
  readStoredVersions,
  replaceVersionDocument,
  tagVersion,
  versionRow,
} from "./version-pages";

test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

const currentName = "the current diagram";
const [, postsTable] = (
  JSON.parse(blogFileText) as { schema: { tables: { id: string }[] } }
).schema.tables.map((table) => table.id) as [string, string];

const comparedPosts = (page: Page) =>
  comparedCanvas(page).locator(`[data-table-node="${postsTable}"]`);
const canvasView = (page: Page) =>
  comparedCanvas(page).locator(".svelte-flow__viewport").getAttribute("style");

/**
 * The blog with "First draft", which has both tables, and "Without posts", tagged after the posts
 * table was deleted, compared from the first one's menu.
 */
async function openBlogWithTwoVersions(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await clickHeader(page, postsTable);
  await page.keyboard.press("Delete");
  await expect(card(page, postsTable)).toHaveCount(0);
  // Tagging saves the change first.
  await tagVersion(page, "Without posts");
  await expect(versionRow(page, "Without posts")).toBeVisible();
  await compareWithCurrent(page, "First draft");
}

async function openPreviewComparison(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${basePath}/d/online-shop?compare=first-draft`);
  await expectComparison(page, "First draft");
}

test("VH-08.2 two versions are compared, and Swap turns the removed into the added", async ({
  page,
}) => {
  await openBlogWithTwoVersions(page);
  await expect(olderSide(page).locator("option")).toHaveText([
    "Current diagram",
    /^Without posts, tagged .*\d/,
    /^First draft, tagged .*\d/,
  ]);
  await chooseSide(newerSide(page), "Without posts");
  await expectSides(page, "First draft", "Without posts");
  await expect(compareCounts(page)).toHaveText("0 added, 0 changed, 2 removed");
  await expect(comparedPosts(page)).toHaveAttribute("data-change", "removed");

  await nextChange(page).click();
  await expect(comparedChange(page)).toContainText("1 of 2:");
  await swapSides(page).click();
  await expectSides(page, "Without posts", "First draft");
  await expect(compareCounts(page)).toHaveText("2 added, 0 changed, 0 removed");
  await expect(comparedPosts(page)).toHaveAttribute("data-change", "added");
  await expect(comparedChange(page)).toHaveText("");
  await expect(olderSide(page).locator("option:checked")).toHaveText(/^Without posts, tagged /);
  await expect(newerSide(page).locator("option:checked")).toHaveText(/^First draft, tagged /);

  // The editor behind gets the focus back at the version compare mode was opened from.
  await exitCompare(page).click();
  await expect(comparedCanvas(page)).toHaveCount(0);
  await expect(versionRow(page, "First draft")).toBeFocused();
});

test("VH-08.2 the same side twice has no differences", async ({ page }) => {
  await openBlogWithTwoVersions(page);
  for (const [sideName, name] of [
    ["First draft", "First draft"],
    ["Current diagram", currentName],
  ] as const) {
    await chooseSide(olderSide(page), sideName);
    await chooseSide(newerSide(page), sideName);
    await expectSides(page, name, name);
    await expect(compareCounts(page)).toHaveText("No differences");
    await expect(nextChange(page)).toBeDisabled();
  }
});

test("VH-08.2 the list stays open with its switch over another pair, and turns with Swap", async ({
  page,
}) => {
  await openPreviewComparison(page);
  const viewBefore = await canvasView(page);
  await compareView(page, "List").click();
  await showUnchanged(page).check();
  await expect(listRow(page, "Table archived_orders")).toHaveAttribute("data-change", "removed");

  await swapSides(page).click();
  await expectSides(page, currentName, "First draft");
  await expect(compareCounts(page)).toHaveText("6 added, 9 changed, 9 removed");
  await expect(changeList(page)).toBeVisible();
  await expect(showUnchanged(page)).toBeChecked();
  await expect(changeList(page).getByRole("columnheader")).toHaveText([currentName, "First draft"]);
  await expect(listRow(page, "Table archived_orders")).toHaveAttribute("data-change", "added");
  await expect(listRow(page, "Table wishlists")).toHaveAttribute("data-change", "removed");

  // The new pair's canvas is drawn now, where the old one looked.
  await compareView(page, "Canvas").click();
  await expect(comparedCanvas(page).locator('[data-table-node="archived_orders"]')).toHaveAttribute(
    "data-change",
    "added",
  );
  await expect.poll(() => canvasView(page)).toBe(viewBefore);
});

test("VH-08.2 the canvas looks at the same place after Swap", async ({ page }) => {
  await openPreviewComparison(page);
  await nextChange(page).click();
  await nextChange(page).click();
  const lastSeenColumn = comparedCanvas(page).locator('[data-column-row="users.last_seen_at"]');
  await expect(lastSeenColumn).toBeInViewport();
  const viewBefore = await canvasView(page);
  await swapSides(page).click();
  await expect(lastSeenColumn).toHaveAttribute("data-change", "removed");
  await expect.poll(() => canvasView(page)).toBe(viewBefore);
});

test("VH-08.2 in the list a change of another pair is shown on its canvas", async ({ page }) => {
  await openPreviewComparison(page);
  await compareView(page, "List").click();
  await swapSides(page).click();
  await expectSides(page, currentName, "First draft");
  await changeList(page)
    .getByRole("button", { name: "Show on canvas: Table archived_orders, added" })
    .click();
  await expect(
    comparedCanvas(page).locator('[data-table-node="archived_orders"]'),
  ).toBeInViewport();
  await expect(
    comparedCanvas(page).locator('.svelte-flow__node.selected[data-id="archived_orders"]'),
  ).toHaveCount(1);
});

test("VH-08.2 a version that cannot be read is taken back with a word", async ({ page }) => {
  await openBlogWithTwoVersions(page);
  const versions = await readStoredVersions(page);
  const laterVersion = versions.find(({ name }) => name === "Without posts");
  await replaceVersionDocument(page, laterVersion!.id, "{");
  await chooseSide(newerSide(page), "Without posts");
  await expect(page.getByText("The file is not valid JSON.")).toBeVisible();
  await expect(newerSide(page).locator("option:checked")).toHaveText("Current diagram");
  await expectSides(page, "First draft", currentName);
  await expect(compareCounts(page)).toHaveText("0 added, 0 changed, 2 removed");
});

test("VH-08.2 VH-05.4 two versions stay open when another tab takes the editing over", async ({
  page,
  context,
}) => {
  await openBlogWithTwoVersions(page);
  const secondTab = await context.newPage();
  await secondTab.goto(`${basePath}/d/${blogId}`);
  await expect(secondTab.getByTestId("read-only-banner")).toBeVisible();
  await page.bringToFront();
  await chooseSide(newerSide(page), "Without posts");
  await expectSides(page, "First draft", "Without posts");

  await secondTab.getByRole("button", { name: "Edit here" }).click();
  await expect(secondTab.getByTestId("read-only-banner")).toHaveCount(0);
  // Still behind compare mode, so it is there but cannot be reached.
  await expect(page.getByTestId("read-only-banner")).toHaveCount(1);
  await expectSides(page, "First draft", "Without posts");
  // The diagram as it is open now can still be chosen.
  await chooseSide(olderSide(page), "Current diagram");
  await expectSides(page, currentName, "Without posts");
  await expect(compareCounts(page)).toHaveText("No differences");
});

test("VH-08.2 the keyboard chooses a side and swaps, and Escape on a selector leaves", async ({
  page,
}) => {
  await openPreviewComparison(page);
  await olderSide(page).focus();
  // On Linux and Windows an arrow key changes a closed selector.
  await page.keyboard.press("ArrowUp");
  await expectSides(page, "Reviewed with the team", currentName);
  await page.keyboard.press("Tab");
  await expect(swapSides(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expectSides(page, currentName, "Reviewed with the team");
  await expect(swapSides(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(newerSide(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(comparedCanvas(page)).toHaveCount(0);
});

test("VH-08.2 at 360 px a long name is cut inside its selector", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openPreviewComparison(page);
  await chooseSide(newerSide(page), "Reviewed with the team");
  await expectSides(page, "First draft", "Reviewed with the team");
  for (const control of [olderSide(page), swapSides(page), newerSide(page)]) {
    await expect(control).toBeInViewport({ ratio: 1 });
  }
  const overflow = await compareBar(page).evaluate((bar) => bar.scrollWidth - bar.clientWidth);
  expect(overflow).toBe(0);
});
