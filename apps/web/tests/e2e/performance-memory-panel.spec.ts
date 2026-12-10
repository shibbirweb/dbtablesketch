// The memory and performance panel (PF-02): off by default, turned on from View > Memory and
// performance and remembered; its popover shows every metric of D12 with "not available in this
// browser" where the browser hides one; past 80% of a known limit the summary turns amber and one
// toast suggests the simpler view or Save to file. The design preview has no panel.
import { expect, test, type Page } from "@playwright/test";

import { openSample } from "./canvas-behavior-pages";
import { openSavedShopEditor } from "./saving-editor-pages";
import { generateDiagram, openDiagramFile, waitForCanvas } from "./canvas-diagrams";

const viewMenuButton = (page: Page) =>
  page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "View" });
const memoryPanelItem = (page: Page) =>
  page.getByRole("menuitemcheckbox", { name: "Memory and performance" });
const memorySummary = (page: Page) => page.getByTestId("memory-summary");
const warningToast = (page: Page) =>
  page.getByText("The browser is close to its memory or storage limit.");

async function turnOnMemoryPanel(page: Page): Promise<void> {
  await viewMenuButton(page).click();
  await memoryPanelItem(page).click();
  // A checked item keeps the menu open: it shows the new state, then Escape closes the menu.
  await expect(memoryPanelItem(page)).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(memoryPanelItem(page)).toBeHidden();
  await expect(memorySummary(page)).toBeVisible();
}

/** The value beside a label in the popover. */
const memoryRow = (page: Page, label: string) =>
  page
    .getByTestId("memory-details")
    .locator("dt", { hasText: new RegExp(`^${label}$`) })
    .locator("+ dd");

test("PF-02.1 the memory panel is off by default, turned on from View and remembered after a reload", async ({
  page,
}) => {
  await openSavedShopEditor(page, "real");
  await expect(memorySummary(page)).toHaveCount(0);

  await turnOnMemoryPanel(page);

  await page.reload();
  await waitForCanvas(page);
  await expect(memorySummary(page)).toBeVisible();
});

test('PF-02.2 the popover shows every metric, with "not available in this browser" where the browser hides one', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "deviceMemory", {
      configurable: true,
      get: () => undefined,
    });
  });
  await openDiagramFile(page, generateDiagram(12));
  await turnOnMemoryPanel(page);
  await memorySummary(page).click();

  await expect(memoryRow(page, "Tables")).toHaveText("12");
  await expect(memoryRow(page, "Device memory")).toHaveText("not available in this browser");
  await expect(memoryRow(page, "Storage")).toContainText(" of ");
  await expect
    .poll(async () => memoryRow(page, "Frame rate").textContent(), { timeout: 5000 })
    .toMatch(/\d+ fps/);
  await expect(memoryRow(page, "Core memory")).toHaveText(/\d|not available in this browser/);
});

test("PF-02.3 past 80% of the storage quota the summary turns amber and one toast suggests a simpler view or Save to file", async ({
  page,
}) => {
  await page.addInitScript(() => {
    StorageManager.prototype.estimate = async () => ({
      usage: 850_000_000,
      quota: 1_000_000_000,
    });
  });
  await openDiagramFile(page, generateDiagram(12));
  await turnOnMemoryPanel(page);

  await expect(memorySummary(page)).toHaveAttribute("data-warning", "true");
  await expect(warningToast(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save to file" })).toBeVisible();
  await page.getByRole("button", { name: "Names only" }).click();
  await expect(warningToast(page)).toBeHidden();
  await expect(page.locator("[data-column-row]")).toHaveCount(0);

  // One more refresh of the monitor: the toast is not offered again this session.
  await page.waitForTimeout(2500);
  await expect(warningToast(page)).toHaveCount(0);
});

test("PF-02.1 the design preview has no memory panel", async ({ page }) => {
  await openSample(page, "preview");
  await viewMenuButton(page).click();
  await expect(memoryPanelItem(page)).toHaveCount(0);
  await expect(memorySummary(page)).toHaveCount(0);
});
