// The Tables list's "Link to <table>.<column>?" suggestion under an unlinked `<name>_id` column
// (RL-01.3), the same steps on the design preview and on the real editor (CV-19): the online
// shop's reviews.user_id has no relationship, so its row suggests users.id; a click links it as
// one change, selecting nothing, and the suggestion goes; one undo brings it back.
import { expect, test, type Page } from "@playwright/test";

import { card, lines, openSample, sides, waitUntilStill } from "./canvas-behavior-pages";
import { undo } from "./issues-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const relationshipPopup = (page: Page) =>
  page.getByRole("dialog", { name: /^Relationship between/ });

const userIdRow = (page: Page) =>
  page.getByRole("tabpanel", { name: "Tables" }).locator('[data-column-editor="reviews.user_id"]');

const suggestion = (page: Page) =>
  userIdRow(page).getByRole("button", { name: "Link to users.id?", exact: true });

for (const side of sides) {
  test.describe(`link suggestion on the ${side} page`, () => {
    test(`RL-01.3 an unlinked _id column suggests its link, a click links it, and undo brings the suggestion back (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.keyboard.press("Shift+1");
      await waitUntilStill(card(page, "users"));
      await card(page, "reviews").locator('[data-column-row="reviews.rating"]').dblclick();
      await expect(userIdRow(page)).toBeVisible();
      await expect(suggestion(page)).toBeVisible();
      // Only the unlinked _id column suggests a link.
      await expect(
        page
          .getByRole("tabpanel", { name: "Tables" })
          .locator('[data-column-editor="reviews.product_id"]')
          .getByRole("button", { name: /^Link to / }),
      ).toHaveCount(0);
      const linesBefore = await lines(page).count();

      await suggestion(page).click();

      await expect(suggestion(page)).toHaveCount(0);
      await expect(lines(page)).toHaveCount(linesBefore + 1);
      // The suggestion selects nothing, so no line's popup opens.
      await expect(relationshipPopup(page)).toHaveCount(0);

      await undo(page);
      await expect(lines(page)).toHaveCount(linesBefore);
      await expect(suggestion(page)).toBeVisible();
    });
  });
}
