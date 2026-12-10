// The left panel (NV-01.1): Tables and Inspector tabs, resizable, toggled with Ctrl/Cmd+Shift+\
// and remembered after a reload. Both pages render the same panel over the same layout state.
import { expect, test, type Page } from "@playwright/test";

import { boxOf, openSample, sides, type Side } from "./canvas-behavior-pages";

const panel = (page: Page) => page.getByRole("complementary", { name: "Left panel" });
const tabList = (page: Page) => page.getByRole("tablist", { name: "Left panel" });
const resizeHandle = (page: Page) => page.getByRole("separator", { name: "Resize the left panel" });
// A diagram opened from a file is not kept by a plain reload, so the real page opens it again.
async function reopen(page: Page, side: Side): Promise<void> {
  if (side === "preview") {
    await page.reload();
  } else {
    await openSample(page, side);
  }
}
const toggleKeys = "ControlOrMeta+Shift+Backslash";

for (const side of sides) {
  test(`NV-01.1 the left panel has Tables and Inspector tabs (${side})`, async ({ page }) => {
    await openSample(page, side);
    const tablesTab = tabList(page).getByRole("tab", { name: "Tables" });
    const inspectorTab = tabList(page).getByRole("tab", { name: "Inspector" });
    await expect(tablesTab).toBeVisible();
    await expect(inspectorTab).toBeVisible();

    await inspectorTab.click();
    await expect(inspectorTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel", { name: "Inspector" })).toBeVisible();

    await inspectorTab.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(tablesTab).toHaveAttribute("aria-selected", "true");
  });

  test(`NV-01.1 the left panel resizes by its edge, within its limits (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    const startWidth = (await boxOf(panel(page))).width;
    const handleBox = await boxOf(resizeHandle(page));
    const handleX = handleBox.x + handleBox.width / 2;
    const handleY = handleBox.y + handleBox.height / 2;

    await page.mouse.move(handleX, handleY);
    await page.mouse.down();
    await page.mouse.move(handleX + 120, handleY, { steps: 5 });
    await page.mouse.up();
    expect((await boxOf(panel(page))).width).toBeCloseTo(startWidth + 120, -1);
    await expect(resizeHandle(page)).toHaveAttribute(
      "aria-valuenow",
      String(Math.round(startWidth + 120)),
    );

    const widenedBox = await boxOf(resizeHandle(page));
    await page.mouse.move(widenedBox.x + widenedBox.width / 2, handleY);
    await page.mouse.down();
    await page.mouse.move(widenedBox.x + 900, handleY, { steps: 5 });
    await page.mouse.up();
    await expect(resizeHandle(page)).toHaveAttribute("aria-valuenow", "560");

    await resizeHandle(page).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(resizeHandle(page)).toHaveAttribute("aria-valuenow", "544");
  });

  test(`NV-01.1 Ctrl/Cmd+Shift+\\ toggles the left panel, also while typing (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await expect(tabList(page)).toBeVisible();
    await page.keyboard.press(toggleKeys);
    await expect(tabList(page)).toHaveCount(0);
    await page.keyboard.press(toggleKeys);
    await expect(tabList(page)).toBeVisible();

    await tabList(page).getByRole("tab", { name: "Tables" }).click();
    const searchField = page.getByRole("searchbox", { name: "Search tables" });
    await searchField.focus();
    await page.keyboard.press(toggleKeys);
    await expect(tabList(page)).toHaveCount(0);
  });

  test(`NV-01.1 the left panel's width, tab and closed state are remembered after a reload (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await resizeHandle(page).focus();
    const startWidth = Number(await resizeHandle(page).getAttribute("aria-valuenow"));
    for (let press = 0; press < 3; press += 1) {
      await page.keyboard.press("ArrowRight");
    }
    await tabList(page).getByRole("tab", { name: "Inspector" }).click();
    await expect(resizeHandle(page)).toHaveAttribute("aria-valuenow", String(startWidth + 48));

    await reopen(page, side);
    await expect(tabList(page)).toBeVisible();
    await expect(resizeHandle(page)).toHaveAttribute("aria-valuenow", String(startWidth + 48));
    await expect(tabList(page).getByRole("tab", { name: "Inspector" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await page.keyboard.press(toggleKeys);
    await expect(tabList(page)).toHaveCount(0);
    await reopen(page, side);
    await expect(page.getByTestId("status-bar")).toBeVisible();
    await expect(tabList(page)).toHaveCount(0);
  });
}
