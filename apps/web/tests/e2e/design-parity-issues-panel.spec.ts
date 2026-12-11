// The Issues panel's entries match the design preview pixel for pixel on both samples, light and
// dark: the three warnings of EX-12.4 with their one-click fixes (EX-12.5), and the samples'
// other issues. The real core also warns that the online shop's products.category_id is not
// nullable while its line is optional (EX-12.1), which the preview has no rule for, so the
// entries are compared one by one, each one both pages list.
import { expect, test } from "@playwright/test";

import {
  comparisonLevels,
  compareElements,
  expectNoDifferences,
  openBoth,
  paritySamples,
  parityPageOptions,
  themes,
  type SampleId,
} from "./design-parity-pages";
import { openIssuesPanel } from "./issues-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

const issueAbout = (message: string) => `aside[aria-label="Issues"] li:has-text("${message}")`;

/** Every issue both pages list for a sample, as the preview words it. */
const sharedIssueMessages: Record<SampleId, string[]> = {
  "online-shop": [
    "reviews has no primary key",
    "reviews.user_id looks like a foreign key but has no relationship",
    "archived_orders has no primary key",
    "coupons.kind is an enum with no values yet",
    "customer_loyalty_program_memberships.user_id looks like a foreign key but has no relationship",
    "order_items.order_id is a foreign key without an index",
    "order_items.product_id is a foreign key without an index",
    "payments.coupon_id is a foreign key without an index",
  ],
  blog: [
    "legacy_imports has no primary key",
    "site_settings.theme is an enum with no values yet",
    "page_views.post_id looks like a foreign key but has no relationship",
    "post_revisions.post_id is a foreign key without an index",
  ],
};

for (const sample of paritySamples) {
  for (const theme of themes) {
    test(`EX-12.4 and CV-19.4 the ${sample.name} Issues panel entries and their fixes match the design preview in the ${theme} theme`, async ({
      browser,
    }, testInfo) => {
      test.setTimeout(120_000);
      const { preview, real, close } = await openBoth(
        browser,
        sample.id,
        theme,
        comparisonLevels[0]!,
      );
      for (const side of [preview, real]) {
        await openIssuesPanel(side.page);
      }
      const comparisons = [];
      for (const message of sharedIssueMessages[sample.id]) {
        const entry = issueAbout(message);
        for (const side of [preview, real]) {
          await side.page.locator(entry).scrollIntoViewIfNeeded();
          await expect(side.page.locator(entry)).toBeInViewport();
          await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
          await side.page.waitForTimeout(150);
        }
        comparisons.push(await compareElements(testInfo, preview, real, message, entry, entry));
      }
      expectNoDifferences(comparisons);
      await close();
    });
  }
}
