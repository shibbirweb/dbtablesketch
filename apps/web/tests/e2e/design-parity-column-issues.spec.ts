// The Issues panel's column entries match the design preview pixel for pixel: the online shop's
// coupons.kind, an enum with no values yet (CO-09.6), and users.name typed ltree(3), a type
// PostgreSQL does not know, kept as a custom type (CO-03.3), light and dark.
import { expect, test, type Page } from "@playwright/test";

import {
  comparisonLevels,
  compareElements,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  themes,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

const issueAbout = (message: string) => `aside[aria-label="Issues"] li:has-text("${message}")`;

/** Opens the Issues panel when it is closed. */
async function openIssuesPanel(page: Page) {
  const issuesToggle = page.getByRole("button", { name: "Toggle the issues panel" });
  if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
    await issuesToggle.click();
  }
}

for (const theme of themes) {
  test(`CO-09.6 the empty enum issue and CO-03.3 the custom type issue match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );

    const emptyEnumIssue = issueAbout("coupons.kind is an enum with no values yet");
    for (const side of [preview, real]) {
      await openIssuesPanel(side.page);
      await side.page.locator(emptyEnumIssue).scrollIntoViewIfNeeded();
      await expect(side.page.locator(emptyEnumIssue)).toBeInViewport();
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    const comparisons = [
      await compareElements(
        testInfo,
        preview,
        real,
        "empty enum issue",
        emptyEnumIssue,
        emptyEnumIssue,
      ),
    ];

    const customTypeIssue = issueAbout("users.name uses ltree(3)");
    for (const side of [preview, real]) {
      await side.page
        .locator('[data-table-node="users"] [data-column-row="users.name"]')
        .dblclick();
      const typeField = side.page.locator('[data-column-type="users.name"]');
      await typeField.fill("ltree(3)");
      await typeField.press("Tab");
      await side.page.locator(customTypeIssue).scrollIntoViewIfNeeded();
      await expect(side.page.locator(customTypeIssue)).toBeInViewport();
      await side.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    comparisons.push(
      await compareElements(
        testInfo,
        preview,
        real,
        "custom type issue",
        customTypeIssue,
        customTypeIssue,
      ),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}
