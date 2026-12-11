// The canvas toolbar and the canvas controls match the design preview pixel for pixel (CV-19.4):
// the toolbar at the top (Add table, Add note, Add group), the control bar at the bottom right,
// its zoom menu (CV-17.4) and its canvas options menu, on the online shop, light and dark. Every
// other comparison hides them; here they are shown again on their own, so the grid and the
// issue badges stay hidden.
import { expect, test } from "@playwright/test";

import {
  type CanvasSide,
  type Comparison,
  comparisonLevels,
  compareElements,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  themes,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

const canvasToolbar = '[role="toolbar"][aria-label="Canvas tools"]';
const canvasControls = '[role="toolbar"][aria-label="Canvas controls"]';
const openMenu = '[data-slot="dropdown-menu-content"]';

/** Shows the toolbar and the controls the comparison style hides, through inline styles. */
async function showCanvasControls(side: CanvasSide) {
  await side.page.evaluate(
    (selectors) => {
      for (const element of document.querySelectorAll<HTMLElement>(selectors.join(", "))) {
        element.style.setProperty("visibility", "visible", "important");
      }
    },
    [canvasToolbar, canvasControls],
  );
}

/** Leaves the page still: nothing focused, the pointer over empty canvas. */
async function settle(side: CanvasSide) {
  await side.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
  await side.page.waitForTimeout(300);
}

for (const theme of themes) {
  test(`CV-19.4 the canvas toolbar, the canvas controls, the zoom menu and the canvas options menu match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const both = [preview, real];
    const comparisons: Comparison[] = [];
    for (const side of both) {
      await showCanvasControls(side);
      await expect(side.page.locator(canvasToolbar)).toBeVisible();
      await expect(side.page.locator(canvasControls)).toBeVisible();
      await settle(side);
    }
    comparisons.push(
      await compareElements(
        testInfo,
        preview,
        real,
        "canvas toolbar",
        canvasToolbar,
        canvasToolbar,
      ),
      await compareElements(
        testInfo,
        preview,
        real,
        "canvas controls",
        canvasControls,
        canvasControls,
      ),
    );

    // The zoom menu, opened from the zoom level.
    for (const side of both) {
      await side.page.locator(`${canvasControls} [data-zoom-level]`).click();
      await expect(side.page.getByRole("menuitem", { name: "Fit to view" })).toBeVisible();
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    comparisons.push(
      await compareElements(testInfo, preview, real, "zoom menu", openMenu, openMenu),
    );
    for (const side of both) {
      await side.page.keyboard.press("Escape");
      await expect(side.page.locator(openMenu)).toHaveCount(0);
    }

    // The canvas options menu, opened from the controls' `...` button.
    for (const side of both) {
      await side.page.getByRole("button", { name: "More canvas options" }).click();
      await expect(side.page.getByRole("menuitemcheckbox", { name: /Minimap/ })).toBeVisible();
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    comparisons.push(
      await compareElements(testInfo, preview, real, "canvas options menu", openMenu, openMenu),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}
