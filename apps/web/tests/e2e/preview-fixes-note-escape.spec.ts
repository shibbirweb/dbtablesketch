// Escape on a note being written (SN-01.1), the same steps on the design preview and on the real
// editor (CV-19): writing in a new, empty note and pressing Escape right away keeps the text, as
// clicking away does. The preview once dropped it and showed the empty note's hint.
import { expect, test } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

for (const side of sides) {
  test(`SN-01.1 Escape right after writing in a new note saves the text (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    const notesBefore = await page.locator("[data-note-node]").count();
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("n");
    const field = page.getByRole("textbox", { name: "Note text" });
    await expect(field).toBeFocused();
    await expect(page.locator("[data-note-node]")).toHaveCount(notesBefore + 1);

    await page.keyboard.type("Ship on Fridays");
    await page.keyboard.press("Escape");

    await expect(field).toHaveCount(0);
    await expect(page.locator("[data-note-node]")).toHaveCount(notesBefore + 1);
    await expect(page.locator("[data-note-node]", { hasText: "Ship on Fridays" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Empty note, double-click to write" }),
    ).toHaveCount(0);
  });
}
