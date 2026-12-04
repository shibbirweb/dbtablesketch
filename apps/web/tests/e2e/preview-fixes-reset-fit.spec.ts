// Shift+1 right after the Reset all positions dialog closes (CV-05.1), the same steps on the
// design preview and on the real editor (CV-19): Fit to view works at once. The preview once
// matched only the `!` that Shift+1 types on US keyboards, so it did nothing where Shift+1 sends
// `1`, as in this browser; the real canvas matches the key's place.
import { expect, type Page, test } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const zoomLevel = (page: Page) => page.locator("[data-zoom-level]");
const resetDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Are you sure you want to reset all positions?" });

async function openResetDialog(page: Page) {
  await page.getByRole("button", { name: "More canvas options" }).click();
  await page.getByRole("menuitem", { name: "Reset all positions…" }).click();
  await expect(resetDialog(page)).toBeVisible();
}

/** Zooms to 100%, presses Shift+1 and expects the view to fit the diagram (below 100%). */
async function expectShiftOneFits(page: Page) {
  await page.keyboard.press("ControlOrMeta+0");
  await expect(zoomLevel(page)).toHaveText(/^100%/);
  await page.keyboard.press("Shift+1");
  await expect(zoomLevel(page)).not.toHaveText(/^100%/);
}

for (const side of sides) {
  test(`CV-05.1 Shift+1 fits the view right after the reset dialog closes (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);

    await openResetDialog(page);
    await resetDialog(page).getByRole("button", { name: "Cancel" }).click();
    await expect(resetDialog(page)).toHaveCount(0);
    await expectShiftOneFits(page);

    await openResetDialog(page);
    await page.keyboard.press("Escape");
    await expect(resetDialog(page)).toHaveCount(0);
    await expectShiftOneFits(page);

    await openResetDialog(page);
    await resetDialog(page).getByRole("button", { name: "Reset all positions" }).click();
    await expect(resetDialog(page)).toHaveCount(0);
    await expectShiftOneFits(page);
  });
}
