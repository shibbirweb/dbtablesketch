// The Issues panel's steps on either page (EX-12), shared by the issues specs.
import { expect, type Page } from "@playwright/test";

import { card } from "./canvas-behavior-pages";

export const issuesPanel = (page: Page) => page.getByRole("complementary", { name: "Issues" });

export const issueAbout = (page: Page, message: string) =>
  issuesPanel(page).locator("li", { hasText: message });

export const issueBadge = (page: Page, tableId: string) =>
  card(page, tableId).locator(`[data-issue-badge="${tableId}"]`);

/** The number a table's issue badge shows, 0 when it has none. */
export async function issueBadgeCount(page: Page, tableId: string): Promise<number> {
  const badge = issueBadge(page, tableId);
  return (await badge.count()) === 0 ? 0 : Number(await badge.textContent());
}

/** The status bar's issue count, which opens the Issues panel. */
export const statusIssueCount = (page: Page) =>
  page.getByTestId("status-bar").getByRole("button", { name: /^\d+ warnings?$/ });

/** Opens the Issues panel when it is closed. */
export async function openIssuesPanel(page: Page) {
  const issuesToggle = page.getByRole("button", { name: "Toggle the issues panel" });
  if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
    await issuesToggle.click();
  }
  await expect(issuesPanel(page)).toBeVisible();
}

/** Undoes the last change with the keyboard, from outside any field. */
export async function undo(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ControlOrMeta+z");
}
