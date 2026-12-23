// Compare mode on the design preview (VH-05.2 to VH-05.4), which always compares the online shop
// pair of the core's `diff` fixtures.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { openSample } from "./canvas-behavior-pages";
import { goOfflineAfterPrefetch } from "./offline-pages";
import {
  compareBar,
  compareCounts,
  comparedCanvas,
  comparedChange,
  expectComparison,
} from "./version-compare-pages";

const versionRow = (page: Page, versionName: string) =>
  page.getByRole("button", { name: new RegExp(`^${versionName}, tagged `) });
const table = (page: Page, tableId: string) =>
  comparedCanvas(page).locator(`[data-table-node="${tableId}"]`);
const columnRow = (page: Page, columnId: string) =>
  comparedCanvas(page).locator(`[data-column-row="${columnId}"]`);
const nextChange = (page: Page) => page.getByRole("button", { name: "Next change" });
const previousChange = (page: Page) => page.getByRole("button", { name: "Previous change" });

async function openComparison(page: Page) {
  await page.goto(`${basePath}/d/online-shop?compare=first-draft`);
  await expectComparison(page, "First draft");
}

async function openComparisonFromTheMenu(page: Page) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Version history" }).click();
  await versionRow(page, "First draft").press("Shift+F10");
  await page.getByRole("menuitem", { name: "Compare with current" }).click();
  await expectComparison(page, "First draft");
}

test.describe("compare mode on the design preview", () => {
  test.use({ viewport: { width: 1600, height: 1000 } });

  test.beforeEach(async ({ page }) => {
    // The view moves at once, without a glide to wait for.
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`VH-05.2 the pair is drawn with its marks, signs and counts, ${colorScheme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await openComparison(page);
      await expect(compareCounts(page)).toHaveText("9 added, 9 changed, 6 removed");

      await expect(table(page, "wishlists")).toHaveAttribute("data-change", "added");
      await expect(table(page, "users")).toHaveAttribute("data-change", "changed");
      await expect(table(page, "archived_orders")).toHaveAttribute("data-change", "removed");
      await expect(table(page, "payments")).not.toHaveAttribute("data-change");
      await expect(columnRow(page, "users.last_seen_at")).toHaveAttribute("data-change", "added");
      await expect(columnRow(page, "users.email")).toHaveAttribute("data-change", "changed");
      const removedColumn = columnRow(page, "users.phone");
      await expect(removedColumn).toHaveAttribute("data-change", "removed");
      await expect(removedColumn.locator("[data-column-name]")).toHaveCSS(
        "text-decoration-line",
        "line-through",
      );
      await expect(table(page, "archived_orders").getByTestId("table-name")).toHaveCSS(
        "text-decoration-line",
        "line-through",
      );
      const signOf = (columnId: string) =>
        columnRow(page, columnId).evaluate((row) => getComputedStyle(row, "::before").content);
      expect(await signOf("users.last_seen_at")).toBe('"+"');
      expect(await signOf("users.email")).toBe('"~"');
      expect(await signOf("users.phone")).toBe('"\u2212"');

      const canvas = comparedCanvas(page);
      await expect(
        canvas.locator('[data-relationship-edge="orders.user_id->users.id"]'),
      ).toHaveAttribute("data-change", "changed");
      await expect(canvas.locator('[data-group-region="supply"]')).toHaveAttribute(
        "data-change",
        "removed",
      );
      await expect(canvas.locator('[data-note-node="note-wishlists"]')).toHaveAttribute(
        "data-change",
        "added",
      );
    });
  }

  test("VH-05.2 a screen reader hears what happened to a table, a group and a note", async ({
    page,
  }) => {
    await openComparison(page);
    const canvas = comparedCanvas(page);
    await expect(canvas.getByRole("button", { name: /^Table wishlists, .*, added/ })).toBeVisible();
    await expect(
      canvas.getByRole("button", { name: /^Group Customers, .*, changed$/ }),
    ).toBeVisible();
    await expect(canvas.getByRole("button", { name: /^Note: .*, removed$/s })).toBeVisible();
  });

  test("VH-05.3 Next and Previous step through the changes, go round, and show each one", async ({
    page,
  }) => {
    await openComparison(page);
    await expect(comparedChange(page)).toHaveText("");
    await nextChange(page).click();
    await expect(comparedChange(page)).toHaveText(/^\s*1 of 24:\s+Enum wishlist_visibility, added/);
    await expect(table(page, "wishlists")).toBeInViewport();
    await nextChange(page).click();
    await expect(comparedChange(page)).toContainText("Column last_seen_at in users, added");
    await expect(columnRow(page, "users.last_seen_at")).toBeInViewport();
    await previousChange(page).click();
    await previousChange(page).click();
    // The last change is a removed note, which is still there to see.
    await expect(comparedChange(page)).toContainText("24 of 24:");
    await expect(comparedChange(page)).toContainText(/Note .*, removed/);
    await expect(
      comparedCanvas(page).locator('[data-note-node="note-ungrouped"]'),
    ).toBeInViewport();
  });

  test("VH-02.3 VH-05.4 it opens from a version's menu, and Exit compare and Escape leave the editor as it was", async ({
    page,
  }) => {
    await openSample(page, "preview");
    await openComparisonFromTheMenu(page);
    // Nothing behind it can be reached.
    await expect(page.getByRole("navigation", { name: "Menu" })).toHaveCount(0);
    await nextChange(page).click();
    await page.getByRole("button", { name: "Exit compare" }).click();
    await expect(comparedCanvas(page)).toHaveCount(0);
    await expect(versionRow(page, "First draft")).toBeFocused();
    await expect(page.getByTestId("status-bar")).toContainText("17 tables");

    await versionRow(page, "First draft").press("Shift+F10");
    await page.getByRole("menuitem", { name: "Compare with current" }).click();
    await expectComparison(page, "First draft");
    await page.keyboard.press("Escape");
    await expect(comparedCanvas(page)).toHaveCount(0);
    await expect(versionRow(page, "First draft")).toBeFocused();
  });

  test("VH-03.1 Compare with current on a version's page opens it in the editor, once", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop/versions/first-draft`);
    await page.getByRole("link", { name: "Compare with current" }).click();
    await expectComparison(page, "First draft");
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/d\/online-shop$/);
    await expect(page.getByTestId("status-bar")).toContainText("17 tables");
  });

  test("PG-10.2 compare mode works with the network gone", async ({ page }) => {
    await openSample(page, "preview");
    const failedRequestUrls = await goOfflineAfterPrefetch(page);
    await openComparisonFromTheMenu(page);
    expect(failedRequestUrls).toEqual([]);
  });
});

test("VH-05.2 at 360 px the bar wraps, and shows everything inside the screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openComparison(page);
  await nextChange(page).click();
  for (const part of [
    page.getByTestId("compare-title"),
    compareCounts(page),
    comparedChange(page),
    previousChange(page),
    nextChange(page),
    page.getByRole("button", { name: "Exit compare" }),
  ]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  const overflow = await compareBar(page).evaluate((bar) => bar.scrollWidth - bar.clientWidth);
  expect(overflow).toBe(0);
});
