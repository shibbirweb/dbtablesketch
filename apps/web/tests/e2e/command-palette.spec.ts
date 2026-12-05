// The command palette on both canvases (NV-03.1): Ctrl/Cmd+K opens one search over actions and
// tables with the view actions first, Up, Down and Enter run the chosen action, Reset all
// positions is offered, and a table name goes to the table, opened in the Tables list and on
// screen. Escape closes it.
import { expect, test, type Page } from "@playwright/test";

import { boxOf, card, openSample, sides, waitUntilStill } from "./canvas-behavior-pages";

const palette = (page: Page) => page.getByRole("dialog", { name: "Command palette" });
const search = (page: Page) =>
  palette(page).getByRole("combobox", { name: "Search actions, tables and columns" });
const options = (page: Page) => palette(page).getByRole("option");
const modifier = process.platform === "darwin" ? "Meta" : "Control";
const firstActions = [
  "Present",
  "Focus on the selection",
  "Show every column",
  "Show key columns only",
  "Show table names only",
  "Hide line labels",
  "Label lines with their kind",
  "Label lines with their constraint name",
];

/** Opens the palette with Ctrl/Cmd+K and waits for the search field to take the cursor. */
async function openPalette(page: Page) {
  await page.keyboard.press(`${modifier}+k`);
  await expect(palette(page)).toBeVisible();
  await expect(search(page)).toBeFocused();
}

for (const side of sides) {
  test.describe(`command palette (${side})`, () => {
    test(`NV-03.1 Ctrl/Cmd+K opens the palette with the view actions first; Escape closes (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openPalette(page);
      await expect(options(page).nth(firstActions.length - 1)).toBeVisible();
      const optionTexts = await options(page).allTextContents();
      firstActions.forEach((label, index) => {
        expect(optionTexts[index]?.trim().startsWith(label), `option ${index}: ${label}`).toBe(
          true,
        );
      });
      await page.keyboard.press("Escape");
      await expect(palette(page)).toHaveCount(0);
    });

    test(`NV-03.1 Up, Down and Enter run the chosen action (${side})`, async ({ page }) => {
      await openSample(page, side);
      await expect(card(page, "orders").locator("[data-column-row]")).toHaveCount(6);
      await openPalette(page);
      await search(page).fill("table names");
      await expect(options(page).first()).toContainText("Show table names only");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowUp");
      await expect(options(page).first()).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("Enter");
      await expect(palette(page)).toHaveCount(0);
      await expect(page.locator("[data-table-node] [data-column-row]")).toHaveCount(0);
    });

    test(`NV-03.1 the palette offers Reset all positions (${side})`, async ({ page }) => {
      await openSample(page, side);
      await openPalette(page);
      await search(page).fill("reset all");
      await expect(options(page).first()).toContainText("Reset all positions");
      await page.keyboard.press("Enter");
      const resetDialog = page.getByRole("dialog", {
        name: "Are you sure you want to reset all positions?",
      });
      await expect(resetDialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(resetDialog).toHaveCount(0);
    });

    test(`NV-03.1 a table name goes to the table, opened in the Tables list and on screen (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openPalette(page);
      await search(page).fill("orders");
      const tablesHeading = palette(page).getByText("Tables", { exact: true });
      await expect(tablesHeading).toBeVisible();
      const ordersOption = options(page).filter({ hasText: /^\s*orders\s*6 cols/ });
      await expect(ordersOption).toHaveCount(1);
      const optionTexts = await options(page).allTextContents();
      const ordersIndex = optionTexts.findIndex((text) => /^\s*orders\s*6 cols/.test(text));
      for (let step = 0; step < ordersIndex; step++) {
        await page.keyboard.press("ArrowDown");
      }
      await expect(ordersOption).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("Enter");
      await expect(palette(page)).toHaveCount(0);
      await expect(card(page, "orders")).toHaveClass(/ring-2/);
      const tablesList = page.getByRole("tabpanel", { name: "Tables" });
      await expect(
        tablesList.locator('[data-table-item="orders"] [aria-expanded="true"]').first(),
      ).toBeVisible();
      await waitUntilStill(card(page, "orders"));
      const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
      const ordersBox = await boxOf(card(page, "orders"));
      const ordersMiddle = {
        x: ordersBox.x + ordersBox.width / 2,
        y: ordersBox.y + ordersBox.height / 2,
      };
      expect(ordersMiddle.x).toBeGreaterThan(canvasBox.x);
      expect(ordersMiddle.x).toBeLessThan(canvasBox.x + canvasBox.width);
      expect(ordersMiddle.y).toBeGreaterThan(canvasBox.y);
      expect(ordersMiddle.y).toBeLessThan(canvasBox.y + canvasBox.height);
    });
  });
}
