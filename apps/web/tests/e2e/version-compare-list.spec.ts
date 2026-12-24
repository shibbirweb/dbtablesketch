// Compare mode's changes as a list (VH-08.1, VH-08.3): on the design preview, which compares the
// online shop pair, and on the real editor with an edited blog and with 2,000 tables. What the rows
// say is in change-list.test.ts.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import { card, clickHeader } from "./canvas-behavior-pages";
import { generateDiagram, openDiagramFile } from "./canvas-diagrams";
import {
  blogFileText,
  openBlogFromTheList,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import {
  changeList,
  compareCounts,
  comparedCanvas,
  comparedChange,
  compareView,
  compareWithCurrent,
  expectComparison,
  listRow,
  nextChange,
  previousChange,
  showUnchanged,
} from "./version-compare-pages";
import {
  openHistoryTab,
  readStoredVersions,
  replaceVersionDocument,
  tagVersion,
} from "./version-pages";

test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

async function openPreviewList(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${basePath}/d/online-shop?compare=first-draft`);
  await expectComparison(page, "First draft");
  await compareView(page, "List").click();
  await expect(changeList(page)).toBeVisible();
}

const currentRow = (page: Page) => changeList(page).locator('tr[aria-current="true"]');

/** The whole row; scrolled to the end, the list can cut a fraction of a pixel off the last one. */
const expectCurrentRowInView = (page: Page) =>
  expect(currentRow(page)).toBeInViewport({ ratio: 0.95 });

test("VH-08.1 the list has a column for each side, and Show unchanged stays while compare mode is open", async ({
  page,
}) => {
  await openPreviewList(page);
  await expect(compareView(page, "List")).toHaveAttribute("aria-pressed", "true");
  await expect(changeList(page).getByRole("columnheader", { name: "First draft" })).toBeVisible();
  await expect(
    changeList(page).getByRole("columnheader", { name: "the current diagram" }),
  ).toBeVisible();
  await expect(listRow(page, "email renamed to email_address")).toBeVisible();

  await expect(listRow(page, "payments")).toHaveCount(0);
  await showUnchanged(page).check();
  await expect(listRow(page, "payments").first()).toBeVisible();
  await compareView(page, "Canvas").click();
  await expect(changeList(page)).toHaveCount(0);
  await compareView(page, "List").click();
  await expect(showUnchanged(page)).toBeChecked();
  await expect(listRow(page, "payments").first()).toBeVisible();
});

test("VH-08.3 Previous and Next go through the same changes in the list, and the canvas follows", async ({
  page,
}) => {
  await openPreviewList(page);
  await expect(compareCounts(page)).toHaveText("9 added, 9 changed, 6 removed");
  await previousChange(page).click();
  await expect(comparedChange(page)).toContainText(/24 of 24:\s+Note .*, removed/);
  await expect(currentRow(page)).toHaveAttribute("data-change", "removed");
  await expectCurrentRowInView(page);
  await nextChange(page).click();
  await nextChange(page).click();
  await expect(comparedChange(page)).toContainText("Column last_seen_at in users, added");
  await expect(currentRow(page)).toContainText("last_seen_at");
  await expectCurrentRowInView(page);

  await compareView(page, "Canvas").click();
  await expect(comparedChange(page)).toContainText("2 of 24:");
  await expect(
    comparedCanvas(page).locator('[data-column-row="users.last_seen_at"]'),
  ).toBeInViewport();
});

test("VH-08.1 the keyboard reaches the rows, and Show on canvas goes to the object", async ({
  page,
}) => {
  await openPreviewList(page);
  await showUnchanged(page).focus();
  // Canvas, List, Previous, Next, Exit compare, then the list and its first row's button.
  for (const target of [
    compareView(page, "Canvas"),
    compareView(page, "List"),
    previousChange(page),
    nextChange(page),
    page.getByRole("button", { name: "Exit compare" }),
    changeList(page),
    changeList(page).getByRole("button").first(),
  ]) {
    await page.keyboard.press("Tab");
    await expect(target).toBeFocused();
  }

  await changeList(page)
    .getByRole("button", { name: "Show on canvas: Table archived_orders, removed" })
    .press("Enter");
  await expect(changeList(page)).toHaveCount(0);
  await expect(comparedChange(page)).toContainText("Table archived_orders, removed");
  await expect(
    comparedCanvas(page).locator('[data-table-node="archived_orders"]'),
  ).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(comparedCanvas(page)).toHaveCount(0);
});

test("VH-08.1 the list keeps its place, and Escape in it leaves compare mode", async ({ page }) => {
  await openPreviewList(page);
  await showUnchanged(page).check();
  await page.setViewportSize({ width: 1000, height: 500 });
  await changeList(page).evaluate((list) => (list.scrollTop = 300));
  await expect.poll(() => changeList(page).evaluate((list) => list.scrollTop)).toBe(300);
  await compareView(page, "Canvas").click();
  await compareView(page, "List").click();
  await expect.poll(() => changeList(page).evaluate((list) => list.scrollTop)).toBe(300);
  await page.keyboard.press("Escape");
  await expect(comparedCanvas(page)).toHaveCount(0);
});

test("VH-08.1 at 360 px the list fits the width of the screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openPreviewList(page);
  await expect(showUnchanged(page)).toBeInViewport({ ratio: 1 });
  const overflow = await changeList(page).evaluate((list) => list.scrollWidth - list.clientWidth);
  expect(overflow).toBe(0);
});

test("VH-08.1 VH-08.3 the real editor lists the unsaved changes", async ({ page }) => {
  const [, postsTable] = (
    JSON.parse(blogFileText) as { schema: { tables: { id: string }[] } }
  ).schema.tables.map((table) => table.id);
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await clickHeader(page, postsTable!);
  await page.keyboard.press("Delete");
  await expect(card(page, postsTable!)).toHaveCount(0);

  await compareWithCurrent(page, "First draft");
  await expect(compareCounts(page)).toHaveText("0 added, 0 changed, 2 removed");
  await compareView(page, "List").click();
  await expect(changeList(page).locator('tr[data-change="removed"]')).toHaveCount(2);
  await expect(listRow(page, "Table").filter({ hasText: "posts" }).first()).toBeVisible();
  await expect(listRow(page, "users")).not.toHaveCount(0);
});

test("VH-08.1 with 2,000 changed tables few rows are in the page, and showing the list is no long task", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const diagram = generateDiagram(2000);
  await openDiagramFile(page, diagram);
  await saveInBrowser(page);
  await tagVersion(page, "Shorter names");
  const [version] = await readStoredVersions(page);
  await replaceVersionDocument(
    page,
    version!.id,
    diagram.text.replaceAll(/"params":\s*\[\s*120\s*\]/g, '"params":[80]'),
  );
  await page.goto(`${basePath}/d/${diagram.id}?compare=${version!.id}`);
  await expect(compareCounts(page)).toHaveText("0 added, 2000 changed, 0 removed", {
    timeout: 60_000,
  });
  await expect(page.getByTestId("drawing-progress")).toHaveCount(0);

  await page.evaluate(() => {
    const longTasks: number[] = [];
    new PerformanceObserver((list) => {
      longTasks.push(...list.getEntries().map((entry) => entry.duration));
    }).observe({ type: "longtask" });
    Object.assign(window, { longTasks });
  });
  const takeLongTasks = () =>
    page.evaluate(() => {
      const { longTasks } = window as unknown as { longTasks: number[] };
      return longTasks.splice(0);
    });
  // Where the time went, for the message of a failure.
  const browserSession = await page.context().newCDPSession(page);
  await browserSession.send("Performance.enable");
  const readDurations = async () => {
    const { metrics } = await browserSession.send("Performance.getMetrics");
    return ["RecalcStyleDuration", "LayoutDuration", "ScriptDuration"].map((metricName) => ({
      metricName,
      seconds: metrics.find(({ name }) => name === metricName)?.value ?? 0,
    }));
  };
  // A shared runner can stop any task for a while, so one of the tries has to be free of them.
  await expect(async () => {
    await compareView(page, "Canvas").click();
    await page.waitForTimeout(500);
    await takeLongTasks();
    const durationsBefore = await readDurations();
    await compareView(page, "List").click();
    await expect(listRow(page, "table_0001").first()).toBeVisible();
    await page.waitForTimeout(300);
    const longTasks = await takeLongTasks();
    const spent = (await readDurations()).map(
      ({ metricName, seconds }, position) =>
        `${metricName} ${Math.round((seconds - durationsBefore[position]!.seconds) * 1000)} ms`,
    );
    expect(longTasks, spent.join(", ")).toEqual([]);
  }).toPass({ timeout: 60_000 });

  const rowsInPage = () => changeList(page).locator("tr[data-row-key]").count();
  expect(await rowsInPage()).toBeLessThan(100);
  // The last change is far below, and its row comes into view.
  await previousChange(page).click();
  await expect(comparedChange(page)).toContainText("Column name in table_2000, changed");
  await expect(currentRow(page)).toContainText("name: varchar(80) to varchar(120)");
  await expectCurrentRowInView(page);
  expect(await rowsInPage()).toBeLessThan(100);
});
