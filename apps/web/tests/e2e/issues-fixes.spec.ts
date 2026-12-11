// The Issues panel's one-click fixes (EX-12.5), the same steps on the design preview and on the
// real editor (CV-19): each fix is one change after which its issue goes, and one undo brings the
// issue back. The online shop has the cases on both pages: reviews has no primary key and an
// unlinked user_id, order_items.order_id has no index, and the line from shipments to orders made
// one-to-one is not unique.
import { expect, test, type Page } from "@playwright/test";

import {
  card,
  exposedLinePoint,
  openSample,
  sides,
  waitUntilStill,
  type Side,
} from "./canvas-behavior-pages";
import { issueAbout, issueBadgeCount, openIssuesPanel, undo } from "./issues-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const relationshipPopup = (page: Page) =>
  page.getByRole("dialog", { name: /^Relationship between/ });

/** Opens the online shop with every table in view, so every card and its badge is drawn. */
async function openShopInView(page: Page, side: Side) {
  await openSample(page, side);
  await page.keyboard.press("Shift+1");
  await waitUntilStill(card(page, "users"));
}

/** Clicks the fix button of the issue with this message. */
async function applyFix(page: Page, message: string, fixLabel: string) {
  const issue = issueAbout(page, message);
  await expect(issue).toHaveCount(1);
  await issue.getByRole("button", { name: fixLabel, exact: true }).click();
}

for (const side of sides) {
  test.describe(`issue fixes on the ${side} page`, () => {
    test(`EX-12.5 Add an id primary key adds a first uuid column id, and undo brings the issue back (${side})`, async ({
      page,
    }) => {
      await openShopInView(page, side);
      await openIssuesPanel(page);
      const message = "reviews has no primary key";
      const badgeBefore = await issueBadgeCount(page, "reviews");

      await applyFix(page, message, "Add an id primary key");

      await expect(issueAbout(page, message)).toHaveCount(0);
      const firstRow = card(page, "reviews").locator("[data-column-row]").first();
      await expect(firstRow).toContainText("id");
      await expect(firstRow.getByTestId("column-type")).toHaveText("uuid");
      await expect.poll(() => issueBadgeCount(page, "reviews")).toBe(badgeBefore - 1);

      await undo(page);
      await expect(issueAbout(page, message)).toHaveCount(1);
      await expect.poll(() => issueBadgeCount(page, "reviews")).toBe(badgeBefore);
    });

    test(`EX-12.5 Link to links an unlinked _id column to its suggested column, and undo brings the issue back (${side})`, async ({
      page,
    }) => {
      await openShopInView(page, side);
      await openIssuesPanel(page);
      const message = "reviews.user_id looks like a foreign key but has no relationship";
      // reviews.user_id is the second part of a unique index, so once linked it has no index.
      const noIndexMessage = "reviews.user_id is a foreign key without an index";
      await expect(issueAbout(page, noIndexMessage)).toHaveCount(0);

      await applyFix(page, message, "Link to users.id");

      await expect(issueAbout(page, message)).toHaveCount(0);
      await expect(issueAbout(page, noIndexMessage)).toHaveCount(1);
      // The fix selects nothing, so no line's popup opens.
      await expect(relationshipPopup(page)).toHaveCount(0);

      await undo(page);
      await expect(issueAbout(page, message)).toHaveCount(1);
      await expect(issueAbout(page, noIndexMessage)).toHaveCount(0);
    });

    test(`EX-12.5 Add an index indexes a foreign key, and undo brings the issue back (${side})`, async ({
      page,
    }) => {
      await openShopInView(page, side);
      await openIssuesPanel(page);
      const message = "order_items.order_id is a foreign key without an index";
      const badgeBefore = await issueBadgeCount(page, "order_items");

      await applyFix(page, message, "Add an index");

      await expect(issueAbout(page, message)).toHaveCount(0);
      await expect.poll(() => issueBadgeCount(page, "order_items")).toBe(badgeBefore - 1);

      await undo(page);
      await expect(issueAbout(page, message)).toHaveCount(1);
      await expect.poll(() => issueBadgeCount(page, "order_items")).toBe(badgeBefore);
    });

    test(`EX-12.5 Make it unique fixes a one-to-one line's column, and undo brings the issue back (${side})`, async ({
      page,
    }) => {
      await openShopInView(page, side);
      const message = "shipments.order_id is one-to-one but not unique";
      const badgeBefore = await issueBadgeCount(page, "shipments");
      // The line from shipments to orders made one-to-one through its popup.
      const linePress = await exposedLinePoint(page, "shipments.order_id->orders.id");
      await page.mouse.click(linePress.x, linePress.y);
      await relationshipPopup(page).getByRole("radio", { name: "1:1" }).click();
      await expect.poll(() => issueBadgeCount(page, "shipments")).toBe(badgeBefore + 1);
      await page.keyboard.press("Escape");
      await openIssuesPanel(page);

      await applyFix(page, message, "Make it unique");

      await expect(issueAbout(page, message)).toHaveCount(0);
      await expect.poll(() => issueBadgeCount(page, "shipments")).toBe(badgeBefore);

      await undo(page);
      await expect(issueAbout(page, message)).toHaveCount(1);
      await expect.poll(() => issueBadgeCount(page, "shipments")).toBe(badgeBefore + 1);
    });
  });
}
