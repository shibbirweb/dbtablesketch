// The schema's issues in the editor (EX-12.2, EX-12.3), the same steps on the design preview and
// on the real editor where the preview has the case (CV-19): the Issues panel lists the core's
// issues and Show on canvas selects their table, tables with issues show a badge that goes with
// the fix, the status bar counts them, and a diagram with issues still exports, saves and edits.
// The online shop's reviews table has no primary key on both pages.
import { readFileSync } from "node:fs";

import { expect, test, type Download, type Page } from "@playwright/test";

import { card, openSample, sides } from "./canvas-behavior-pages";
import { downloadWithSaveAs } from "./diagram-files";

test.use({ viewport: { width: 1600, height: 1000 } });

const issuesPanel = (page: Page) => page.getByRole("complementary", { name: "Issues" });

const issueAbout = (page: Page, message: string) =>
  issuesPanel(page).locator("li", { hasText: message });

const issueBadge = (page: Page, tableId: string) =>
  card(page, tableId).locator(`[data-issue-badge="${tableId}"]`);

/** The status bar's issue count, which opens the Issues panel. */
const statusIssueCount = (page: Page) =>
  page.getByTestId("status-bar").getByRole("button", { name: /^\d+ warnings?$/ });

/** Opens the Issues panel when it is closed. */
async function openIssuesPanel(page: Page) {
  const issuesToggle = page.getByRole("button", { name: "Toggle the issues panel" });
  if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
    await issuesToggle.click();
  }
  await expect(issuesPanel(page)).toBeVisible();
}

/** Types a column's type in the Tables list and leaves the field, which keeps the text. */
async function typeColumnType(page: Page, tableId: string, columnId: string, typeText: string) {
  await card(page, tableId).locator(`[data-column-row="${columnId}"]`).dblclick();
  const typeField = page.locator(`[data-column-type="${columnId}"]`);
  await expect(typeField).toBeVisible();
  await typeField.fill(typeText);
  await typeField.press("Tab");
  await expect(
    card(page, tableId).locator(`[data-column-row="${columnId}"]`).getByTestId("column-type"),
  ).toHaveText(typeText);
}

/** Undoes the last change with the keyboard, from outside any field. */
async function undo(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ControlOrMeta+z");
}

for (const side of sides) {
  test.describe(`schema issues on the ${side} page`, () => {
    test(`EX-12.2 the Issues panel lists a core issue and Show on canvas selects its table (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openIssuesPanel(page);
      const reviewsIssue = issueAbout(page, "reviews has no primary key");
      await expect(reviewsIssue).toHaveCount(1);
      await expect(reviewsIssue.getByRole("img", { name: "Warning" })).toBeVisible();
      await expect(card(page, "reviews")).not.toHaveClass(/ring-2/);

      await reviewsIssue.getByRole("button", { name: "Show on canvas: reviews" }).click();
      await expect(card(page, "reviews")).toHaveClass(/ring-2/);
      await expect(card(page, "reviews")).toBeInViewport();
    });

    test(`EX-12.2 a badge appears with an issue and goes when it is fixed (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openIssuesPanel(page);
      const badge = issueBadge(page, "users");
      await expect(badge).toHaveCount(0);

      await typeColumnType(page, "users", "users.email", "geopoint");
      await expect(issueAbout(page, "users.email uses geopoint")).toHaveCount(1);
      await expect(badge).toHaveText("1");

      await typeColumnType(page, "users", "users.email", "text");
      await expect(issueAbout(page, "users.email uses")).toHaveCount(0);
      await expect(badge).toHaveCount(0);
    });

    test(`EX-12.3 the status bar shows the issue count and a diagram with issues still exports (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openIssuesPanel(page);
      await expect(issueAbout(page, "reviews has no primary key")).toHaveCount(1);
      const issueTotal = await issuesPanel(page).locator("li").count();
      expect(issueTotal).toBeGreaterThan(0);
      await expect(statusIssueCount(page)).toHaveText(
        `${issueTotal} ${issueTotal === 1 ? "warning" : "warnings"}`,
      );

      // File > Export downloads the whole diagram, issues and all, with no step in between. The
      // preview writes only JSON; the real editor writes the core's SQL.
      await page.getByRole("button", { name: "File", exact: true }).click();
      await page.getByRole("menuitem", { name: "Export", exact: true }).click();
      await page.getByRole("menuitem", { name: /^Export\.\.\./ }).click();
      const dialog = page.getByRole("dialog", { name: "Export" });
      await expect(dialog).toBeVisible();
      await dialog.getByText(side === "real" ? "PostgreSQL" : "JSON", { exact: true }).click();
      const downloadPromise: Promise<Download> = page.waitForEvent("download");
      await dialog.getByRole("button", { name: "Download" }).click();
      const exportedText = readFileSync(await (await downloadPromise).path(), "utf8");
      expect(exportedText).toContain("reviews");
      if (side === "real") {
        expect(exportedText).toMatch(/CREATE TABLE [^\s(]*reviews/);
      }
      await expect(dialog).toBeHidden();
    });
  });
}

test.describe("schema issues on the real page", () => {
  test("EX-12.2 a relationship issue locates its table and badges it (real)", async ({ page }) => {
    await openSample(page, "real");
    await openIssuesPanel(page);
    const badge = issueBadge(page, "orders");
    const badgeCountBefore = (await badge.count()) === 0 ? 0 : Number(await badge.textContent());
    const mismatch = issueAbout(page, "orders.user_id and users.id have different types");
    await expect(mismatch).toHaveCount(0);

    await typeColumnType(page, "orders", "orders.user_id", "bigint");
    await expect(mismatch).toHaveCount(1);
    await expect(mismatch.getByRole("img", { name: "Warning" })).toBeVisible();
    await expect(badge).toHaveText(String(badgeCountBefore + 1));

    await mismatch.getByRole("button", { name: "Show on canvas: orders" }).click();
    await expect(card(page, "orders")).toHaveClass(/ring-2/);

    await undo(page);
    await expect(mismatch).toHaveCount(0);
  });

  test("EX-12.3 a diagram with issues saves and keeps editing (real)", async ({ page }) => {
    await openSample(page, "real");
    await openIssuesPanel(page);
    await expect(issueAbout(page, "reviews has no primary key")).toHaveCount(1);

    // An edit that adds an issue applies like any other.
    await typeColumnType(page, "users", "users.email", "geopoint");
    await expect(issueAbout(page, "users.email uses geopoint")).toHaveCount(1);

    // Saving is not held back by the issues: the file holds the diagram as it is.
    const savedText = await downloadWithSaveAs(page);
    expect(savedText).toContain('"geopoint"');
    expect(savedText).toContain('"reviews"');

    // Editing goes on after the save.
    await typeColumnType(page, "users", "users.phone", "text");
    await expect(issueAbout(page, "reviews has no primary key")).toHaveCount(1);
  });
});
