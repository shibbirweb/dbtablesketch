// A selected hand-shaped line matches the design preview pixel for pixel (CV-19.4): the line each
// sample shapes by hand (RL-12), selected, with its 4 corner handles and its segment handles,
// the popup hidden on both, light and dark.
import { expect, test } from "@playwright/test";

import {
  comparisonLevels,
  compareRect,
  diagramRectOf,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  paritySamples,
  pointOnLine,
  screenPoint,
  themes,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

/** The line each sample shapes by hand, with 4 corners, in both fixtures and both previews. */
const handShapedLineOf = {
  "online-shop": "shipments.order_id->orders.id",
  blog: "comments.author_id->users.id",
} as const;

const previewPopup = '[role="dialog"][aria-label^="Relationship"]';
const realPopup = '[data-testid="relationship-popup"]';

for (const sample of paritySamples) {
  for (const theme of themes) {
    test(`CV-19.4 a selected hand-shaped line with its corner and segment handles matches the design preview on the ${sample.name} in the ${theme} theme`, async ({
      browser,
    }, testInfo) => {
      test.setTimeout(120_000);
      const { preview, real, close } = await openBoth(
        browser,
        sample.id,
        theme,
        comparisonLevels[0]!,
      );
      const relationshipId = handShapedLineOf[sample.id];
      const point = await pointOnLine(preview, relationshipId, 0.5);
      for (const [side, popup] of [
        [preview, previewPopup],
        [real, realPopup],
      ] as const) {
        const screen = screenPoint(side, point);
        await side.page.mouse.click(screen.x, screen.y);
        await expect(side.page.locator(popup)).toBeVisible();
        // The popup moved out of the way, so only the line and its handles are compared.
        await side.page.addStyleTag({ content: `${popup} { visibility: hidden !important; }` });
        await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
        await side.page.waitForTimeout(150);
      }
      // Both draw the hand-shaped line's 4 corner handles (RL-12.1).
      for (const side of [preview, real]) {
        await expect(side.page.locator("[data-line-corner]")).toHaveCount(4);
      }
      await expect(real.page.locator(`[data-relationship-edge="${relationshipId}"]`)).toHaveClass(
        /is-selected/,
      );
      const rect = await diagramRectOf(preview, `[data-relationship-hit="${relationshipId}"]`);
      expectNoDifferences([
        await compareRect(
          testInfo,
          preview,
          real,
          `selected hand-shaped line ${relationshipId}`,
          rect,
          16,
        ),
      ]);
      await close();
    });
  }
}
