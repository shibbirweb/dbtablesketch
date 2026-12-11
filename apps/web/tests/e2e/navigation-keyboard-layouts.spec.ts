// Shortcuts on other keyboard layouts (NV-09.2). Playwright's keyboard types with a US layout, so
// each test dispatches the key event a German, French, UK or macOS keyboard sends (its `key` and
// `code`) on the page, as the browser would. The design preview matches keys by hand and keeps
// its own gaps (keyboard-layouts D4), so the cases it does not pass run on the real page only.
import { expect, test, type Page } from "@playwright/test";

import {
  openSample,
  selectedTables,
  sides,
  tableCount,
  clickHeader,
} from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

type LayoutKeyEvent = {
  key: string;
  code: string;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
};

/** Sends one key press the way a keyboard with another layout reports it. */
async function pressOnLayout(page: Page, keyEvent: LayoutKeyEvent): Promise<void> {
  await page.evaluate((pressed) => {
    const eventOptions = {
      key: pressed.key,
      code: pressed.code,
      ctrlKey: pressed.ctrlKey ?? false,
      shiftKey: pressed.shiftKey ?? false,
      altKey: pressed.altKey ?? false,
      bubbles: true,
      cancelable: true,
    };
    document.body.dispatchEvent(new KeyboardEvent("keydown", eventOptions));
    document.body.dispatchEvent(new KeyboardEvent("keyup", eventOptions));
  }, keyEvent);
}

const zoomLevel = (page: Page) => page.locator("[data-zoom-level]");
const shortcutsSheet = (page: Page) => page.getByRole("dialog", { name: "Keyboard shortcuts" });
const leftPanelTabs = (page: Page) => page.getByRole("tablist", { name: "Left panel" });

/** The zoom once the view has stopped gliding (two reads 150 ms apart agree). */
async function settledZoom(page: Page): Promise<number> {
  let previous = await zoomPercent(page);
  for (let attempt = 0; attempt < 20; attempt++) {
    await page.waitForTimeout(150);
    const current = await zoomPercent(page);
    if (current === previous) {
      return current;
    }
    previous = current;
  }
  return previous;
}

async function zoomPercent(page: Page): Promise<number> {
  return Number.parseInt((await zoomLevel(page).textContent()) ?? "", 10);
}

for (const side of sides) {
  test.describe(`keyboard layouts (${side})`, () => {
    test(`NV-09.2 German Ctrl+Shift+7 (/ on Digit7) opens the shortcuts sheet (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await pressOnLayout(page, { key: "/", code: "Digit7", ctrlKey: true, shiftKey: true });
      await expect(shortcutsSheet(page)).toBeVisible();
    });

    test(`NV-09.2 French Shift+1 (1 on Digit1) fits the diagram to the view (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      // Zoom out first (the preview opens fitted already), then fit must change the zoom again.
      const opened = await zoomPercent(page);
      await pressOnLayout(page, { key: "-", code: "Slash" });
      await expect.poll(() => zoomPercent(page)).toBeLessThan(opened);
      const zoomedOut = await settledZoom(page);
      await pressOnLayout(page, { key: "1", code: "Digit1", shiftKey: true });
      await expect.poll(() => zoomPercent(page)).not.toBe(zoomedOut);
    });

    test(`NV-09.2 German - (on Slash) zooms out and = (Shift+Digit0) zooms in (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const start = await zoomPercent(page);
      await pressOnLayout(page, { key: "-", code: "Slash" });
      await expect.poll(() => zoomPercent(page)).toBeLessThan(start);
      const zoomedOut = await settledZoom(page);
      await pressOnLayout(page, { key: "=", code: "Digit0", shiftKey: true });
      await expect.poll(() => zoomPercent(page)).toBeGreaterThan(zoomedOut);
    });

    test(`NV-09.2 macOS Option+M (µ on KeyM) toggles the minimap (${side})`, async ({ page }) => {
      await openSample(page, side);
      const minimapCountBefore = await page.locator("[data-minimap]").count();
      await pressOnLayout(page, { key: "µ", code: "KeyM", altKey: true });
      await expect
        .poll(() => page.locator("[data-minimap]").count())
        .toBe(minimapCountBefore === 0 ? 1 : 0);
    });
  });
}

test.describe("keyboard layouts (real page only)", () => {
  test("NV-09.2 German Ctrl+Y (y on KeyZ) redoes, and Ctrl+- (- on Slash) does not open the shortcuts sheet", async ({
    page,
  }) => {
    await openSample(page, "real");
    await clickHeader(page, "users");
    await page.keyboard.press("ControlOrMeta+a");
    await expect(selectedTables(page).getByRole("heading")).toHaveText("17 tables selected");
    await page.keyboard.press("Delete");
    await expect(tableCount(page)).toContainText(/(^|\D)0 tables/);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);
    await pressOnLayout(page, { key: "y", code: "KeyZ", ctrlKey: true });
    await expect(tableCount(page)).toContainText(/(^|\D)0 tables/);

    await pressOnLayout(page, { key: "-", code: "Slash", ctrlKey: true });
    await expect(shortcutsSheet(page)).toHaveCount(0);
  });

  test("NV-09.2 UK Ctrl+Shift+\\ (| on IntlBackslash) toggles the left panel", async ({ page }) => {
    await openSample(page, "real");
    await expect(leftPanelTabs(page)).toBeVisible();
    await pressOnLayout(page, {
      key: "|",
      code: "IntlBackslash",
      ctrlKey: true,
      shiftKey: true,
    });
    await expect(leftPanelTabs(page)).toBeHidden();
  });
});
