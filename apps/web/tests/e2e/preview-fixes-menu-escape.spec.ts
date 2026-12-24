// Escape while a right-click menu opens (SE-05.3), the same steps on the design preview and on
// the real editor (CV-19): the menu takes the focus a frame after it opens, and an Escape pressed
// before that once reached the canvas and cleared the selection. It only closes the menu.
import { expect, test } from "@playwright/test";

import { card, clickHeader, openSample, selectedTables, sides } from "./canvas-behavior-pages";
import { closeIssuesPanel } from "./design-parity-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

for (const side of sides) {
  test(`SE-05.3 Escape while a right-click menu opens only closes the menu and keeps the selection (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    const menu = page.locator("[data-canvas-context-menu]");
    // order_items is under the open Issues panel at 100%.
    await closeIssuesPanel(page);
    await clickHeader(page, "orders");
    await clickHeader(page, "order_items", ["Shift"]);
    await expect(selectedTables(page).getByRole("heading")).toHaveText("2 tables selected");

    await card(page, "order_items").locator(".table-header").click({ button: "right" });
    await expect(menu).toBeVisible();
    // The Escape of a key press before the menu has the focus: it comes from the page.
    await page.evaluate(() =>
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      ),
    );

    await expect(menu).toHaveCount(0);
    await expect(selectedTables(page).getByRole("heading")).toHaveText("2 tables selected");
  });
}
