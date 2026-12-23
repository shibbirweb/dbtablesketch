// The right panel's Issues and History tabs (NV-04), the same steps on the design preview and on
// the real editor: one tab shown at a time and remembered, each entry opening its own tab, and on
// a narrow screen a panel that starts closed, opens over the canvas and is reached with F6. The
// server build's half of NV-04.1 is in tests/server/version-right-panel.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { boxOf, card, openSample, sides, type Side } from "./canvas-behavior-pages";
import { goOfflineAfterPrefetch } from "./offline-pages";

const panel = (page: Page) => page.getByRole("complementary", { name: "Right panel" });
const issuesTab = (page: Page) => panel(page).getByRole("tab", { name: "Issues" });
const historyTab = (page: Page) => panel(page).getByRole("tab", { name: "History" });
const issuesContent = (page: Page) => panel(page).getByRole("tabpanel", { name: "Issues" });
const historyContent = (page: Page) => panel(page).getByRole("tabpanel", { name: "History" });
const panelToggle = (page: Page) => page.getByRole("button", { name: "Toggle the right panel" });

async function chooseMenuItem(page: Page, menuName: string, itemName: string) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: menuName, exact: true })
    .click();
  await page.getByRole("menuitem", { name: itemName }).click();
}

/** The design preview starts with two versions of its own; the real sample has none. */
async function expectHistoryShown(page: Page, side: Side) {
  await expect(historyTab(page)).toHaveAttribute("aria-selected", "true");
  if (side === "preview") {
    await expect(historyContent(page).getByRole("list", { name: "Versions" })).toBeVisible();
  } else {
    await expect(historyContent(page)).toContainText("No versions yet.");
  }
  await expect(issuesContent(page)).toHaveCount(0);
}

async function expectIssuesShown(page: Page) {
  await expect(issuesTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(issuesContent(page)).toContainText("reviews has no primary key");
  await expect(historyContent(page)).toHaveCount(0);
}

/** A diagram opened from a file is not kept by a plain reload, so the real page opens it again. */
async function reopen(page: Page, side: Side): Promise<void> {
  if (side === "preview") {
    await page.reload();
    await expect(card(page, "audit_events")).toBeVisible();
  } else {
    await openSample(page, side);
  }
}

/** The region that holds focus, when the region itself has it. */
const focusedRegion = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute("data-editor-region") ?? null);

for (const side of sides) {
  test.describe(`the right panel (${side})`, () => {
    test.use({ viewport: { width: 1600, height: 1000 } });

    test(`NV-04.1 the right panel shows Issues or History, one at a time (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await expectIssuesShown(page);
      await historyTab(page).click();
      await expectHistoryShown(page, side);

      await historyTab(page).press("ArrowLeft");
      await expect(issuesTab(page)).toBeFocused();
      await expectIssuesShown(page);
      await issuesTab(page).press("ArrowRight");
      await expect(historyTab(page)).toBeFocused();
      await expectHistoryShown(page, side);
    });

    test(`NV-04.1 the toggle and View > Toggle the right panel open it at the last tab used (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await historyTab(page).click();
      await panelToggle(page).click();
      await expect(panel(page)).toHaveCount(0);
      await panelToggle(page).click();
      await expectHistoryShown(page, side);

      await panel(page).getByRole("button", { name: "Close the right panel" }).click();
      await expect(panel(page)).toHaveCount(0);
      await chooseMenuItem(page, "View", "Toggle the right panel");
      await expectHistoryShown(page, side);
    });

    test(`NV-04.1 the right panel's tab and closed state are remembered after a reload (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await historyTab(page).click();
      await expectHistoryShown(page, side);
      await reopen(page, side);
      await expectHistoryShown(page, side);

      await panelToggle(page).click();
      await expect(panel(page)).toHaveCount(0);
      await reopen(page, side);
      await expect(panelToggle(page)).toHaveAttribute("aria-pressed", "false");
      await expect(panel(page)).toHaveCount(0);
      await panelToggle(page).click();
      await expectHistoryShown(page, side);
    });

    test(`NV-04.2 File > Version history and the command palette open the panel at History (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await panelToggle(page).click();
      await expect(panel(page)).toHaveCount(0);
      await chooseMenuItem(page, "File", "Version history");
      await expectHistoryShown(page, side);

      await issuesTab(page).click();
      await expectIssuesShown(page);
      await page.keyboard.press("ControlOrMeta+k");
      const palette = page.getByRole("dialog", { name: "Command palette" });
      await palette.getByRole("combobox").fill("version history");
      await expect(palette.getByRole("option").first()).toContainText("Version history");
      await page.keyboard.press("Enter");
      await expect(palette).toHaveCount(0);
      await expectHistoryShown(page, side);
    });

    test(`NV-04.2 the status bar's issue count and a table's warning badge open the panel at Issues (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await historyTab(page).click();
      await expectHistoryShown(page, side);
      await page
        .getByTestId("status-bar")
        .getByRole("button", { name: /^\d+ warnings?$/ })
        .click();
      await expectIssuesShown(page);

      await historyTab(page).click();
      await panelToggle(page).click();
      await expect(panel(page)).toHaveCount(0);
      // With the left panel closed too, order_items and its badge are in view on both pages.
      await page.getByRole("button", { name: "Toggle the left panel" }).click();
      await card(page, "order_items").locator('[data-issue-badge="order_items"]').click();
      await expectIssuesShown(page);
    });
  });

  test.describe(`the right panel at 800 px (${side})`, () => {
    test.use({ viewport: { width: 800, height: 900 } });

    test(`NV-04.3 at 800 px the panel starts closed, opens over the canvas and F6 reaches it on either tab (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await expect(panel(page)).toHaveCount(0);
      const canvas = page.locator("[data-editor-region=canvas]");
      const canvasWidth = (await boxOf(canvas)).width;

      await panelToggle(page).click();
      await expectIssuesShown(page);
      const canvasBox = await boxOf(canvas);
      expect(canvasBox.width).toBe(canvasWidth);
      expect((await boxOf(panel(page))).x).toBeLessThan(canvasBox.x + canvasBox.width);

      for (const tab of [issuesTab(page), historyTab(page)]) {
        await tab.click();
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        // The top bar, the left panel, the canvas, then the right panel.
        for (const region of ["top-bar", "left-panel", "canvas", "right-panel"]) {
          await page.keyboard.press("F6");
          expect(await focusedRegion(page)).toBe(region);
        }
      }
      await expectHistoryShown(page, side);
    });
  });
}

test("PG-10.2 the History tab opens with the network gone", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openSample(page, "real");
  const failedRequestUrls = await goOfflineAfterPrefetch(page);
  await historyTab(page).click();
  await expectHistoryShown(page, "real");
  expect(failedRequestUrls).toEqual([]);
});
