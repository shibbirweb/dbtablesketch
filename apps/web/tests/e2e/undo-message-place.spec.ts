// The undo message stands above the canvas controls (SE-04.4; owner, 2026-12-24), so Undo and Redo
// there can be pressed one after the other: the same steps on both pages, on a desktop and a phone.
import { expect, test } from "@playwright/test";

import { boxOf, clickHeader, openSample, sides } from "./canvas-behavior-pages";
import { closeIssuesPanel } from "./design-parity-pages";

const screens = [
  { name: "a desktop", width: 1280, height: 800 },
  { name: "a phone", width: 390, height: 844 },
];

for (const side of sides) {
  for (const { name, width, height } of screens) {
    test(`SE-04.4 the undo message leaves Undo and Redo free on ${name} (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await page.keyboard.press("ArrowRight");
      // On a phone an open panel lies over the canvas and its controls.
      await closeIssuesPanel(page);
      await page.getByRole("button", { name: "Toggle the left panel" }).click();
      await expect(page.getByRole("tablist", { name: "Left panel" })).toBeHidden();
      await page.setViewportSize({ width, height });
      const controls = page.locator("[data-canvas-controls]");
      const message = (text: string) =>
        page.locator("[data-sonner-toast]").filter({ hasText: text });

      await controls.getByRole("button", { name: "Undo" }).click();
      const undone = message("Undone: Table users moved");
      await expect(undone).toBeVisible();
      await expect
        .poll(async () => {
          const messageBox = await boxOf(undone);
          return messageBox.y + messageBox.height <= (await boxOf(controls)).y;
        })
        .toBe(true);
      await controls.getByRole("button", { name: "Redo" }).click();
      await expect(message("Redone: Table users moved")).toBeVisible();
    });
  }
}
