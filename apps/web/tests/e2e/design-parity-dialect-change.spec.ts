// The status bar's dialect menu and the Issues panel's entries after a switch match the design
// preview pixel for pixel (DB-14.1, DB-14.2): the closed menu button, the open menu's PostgreSQL
// and MySQL entries (the real editor also lists MariaDB, DB-02.1, SQLite, DB-10.1, and SQL
// Server, DB-15.1, which the preview does not),
// and the entries for users.id (uuid to char(36)) and audit_events.ip_address (inet to
// varchar(45)) after switching the online shop to MySQL, light and dark.
import { expect, test } from "@playwright/test";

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

const menuButton = '[aria-label="Dialect: PostgreSQL. Change the dialect"]';
const dialectMenu = '[role="menu"]';
const dialectEntry = (dialectName: string) => `[role="menuitemradio"]:has-text("${dialectName}")`;
const issueAbout = (message: string) => `aside[aria-label="Issues"] li:has-text("${message}")`;

for (const theme of themes) {
  test(`DB-14.1 the dialect menu and DB-14.2 the switch's issues match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    for (const side of [preview, real]) {
      await expect(side.page.locator(menuButton)).toBeVisible();
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    const comparisons = [
      await compareElements(testInfo, preview, real, "dialect button", menuButton, menuButton),
    ];

    for (const { side, entryCount } of [
      { side: preview, entryCount: 2 },
      { side: real, entryCount: 5 },
    ]) {
      await side.page.locator(menuButton).click();
      await expect(side.page.locator(dialectMenu)).toBeVisible();
      await expect(side.page.getByRole("menuitemradio")).toHaveCount(entryCount);
      await side.page.waitForTimeout(300);
    }
    for (const dialectName of ["PostgreSQL", "MySQL"]) {
      const entry = dialectEntry(dialectName);
      comparisons.push(
        await compareElements(testInfo, preview, real, `${dialectName} entry`, entry, entry),
      );
    }

    const usersIdIssue = issueAbout("users.id changed from uuid to char(36)");
    const ipAddressIssue = issueAbout("audit_events.ip_address changed from inet to varchar(45)");
    for (const side of [preview, real]) {
      await side.page.getByRole("menuitemradio", { name: "MySQL" }).click();
      await expect(side.page.locator(dialectMenu)).toHaveCount(0);
      const issuesToggle = side.page.getByRole("button", { name: "Toggle the issues panel" });
      if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
        await issuesToggle.click();
      }
      await expect(side.page.locator(usersIdIssue)).toBeVisible();
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    comparisons.push(
      await compareElements(testInfo, preview, real, "users.id issue", usersIdIssue, usersIdIssue),
    );

    // The ip_address entry is far down the list of 40: scrolled into view on both pages.
    for (const side of [preview, real]) {
      await side.page.locator(ipAddressIssue).scrollIntoViewIfNeeded();
      await expect(side.page.locator(ipAddressIssue)).toBeInViewport();
      await side.page.waitForTimeout(300);
    }
    comparisons.push(
      await compareElements(
        testInfo,
        preview,
        real,
        "ip_address issue",
        ipAddressIssue,
        ipAddressIssue,
      ),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}
