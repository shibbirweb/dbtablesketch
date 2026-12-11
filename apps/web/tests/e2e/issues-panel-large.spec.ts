// The Issues panel with a large diagram (PF-01.3): it is virtualized, so thousands of issues keep
// fewer than 100 rows in the page while scrolling, and the rows drawn still work.
import { expect, test, type Page } from "@playwright/test";

import { generateDiagram, openDiagramFile, tableNode } from "./canvas-diagrams";

test.use({ viewport: { width: 1600, height: 1000 } });

const issuesPanel = (page: Page) => page.getByRole("complementary", { name: "Issues" });

const rowsInPage = (page: Page) =>
  page.getByTestId("issues-list").locator("li[data-issue-id]").count();

test("PF-01.3 with 5,000 issues the Issues panel keeps fewer than 100 rows in the page while scrolling, and Show on canvas works from the last one", async ({
  page,
}) => {
  test.setTimeout(120_000);
  // No table has a primary key: a warning for each of the 5,000 tables (and one for each line
  // that ends at a column that is not unique).
  await openDiagramFile(page, generateDiagram(5000, { withoutPrimaryKeysEvery: 1 }));
  const issuesToggle = page.getByRole("button", { name: "Toggle the issues panel" });
  if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
    await issuesToggle.click();
  }
  await expect(issuesPanel(page)).toBeVisible();
  const list = page.getByTestId("issues-list");
  await expect(
    list.locator("li", { hasText: "table_0001 has no primary key" }).first(),
  ).toBeVisible();
  const issueCount = Number(await issuesPanel(page).locator("h2 + span").first().textContent());
  expect(issueCount).toBeGreaterThanOrEqual(5000);
  expect(await rowsInPage(page)).toBeLessThan(100);

  // Halfway down, the rows there are drawn and still fewer than 100.
  await list.evaluate((element) => (element.scrollTop = element.scrollHeight / 2));
  await expect(
    list.locator("li", { hasText: /table_2\d{3} has no primary key/ }).first(),
  ).toBeVisible();
  expect(await rowsInPage(page)).toBeLessThan(100);

  // Scrolling to the end draws the last issue, still fewer than 100 rows (the cards drawn on
  // the way are measured, so the end can move once: scroll again until it holds).
  const lastIssue = list.locator("li[data-issue-id]").last();
  await expect(async () => {
    await list.evaluate((element) => (element.scrollTop = element.scrollHeight));
    await expect(lastIssue).toContainText("table_5000", { timeout: 1000 });
    await expect(lastIssue).toBeInViewport({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  expect(await rowsInPage(page)).toBeLessThan(100);

  // Its Show on canvas brings the table, far from the first view, onto the canvas, selected.
  await lastIssue.getByRole("button", { name: "Show on canvas: table_5000" }).click();
  await expect(tableNode(page, "table_5000")).toBeVisible();
  await expect(tableNode(page, "table_5000")).toHaveClass(/selected/);
});
