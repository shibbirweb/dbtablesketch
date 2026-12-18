// A colored line matches the design preview pixel for pixel (RL-13.2, CV-19.4): the same line,
// selected and colored teal through its popup's Line color choice on both pages, with the
// expanded popup and then the line with its handles, light and dark.
import { expect, test } from "@playwright/test";

import {
  comparisonLevels,
  compareElements,
  compareRect,
  diagramRectOf,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  pointOnLine,
  screenPoint,
  themes,
  type Comparison,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

const previewPopup = '[role="dialog"][aria-label^="Relationship"]';
const realPopup = '[data-testid="relationship-popup"]';

for (const theme of themes) {
  test(`RL-13.2 and CV-19.4 a colored line, selected, with its expanded popup, matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    // Its two ends are its own: where several lines meet at one column, the lines' anti-aliased
    // edges differ by a few pixels whatever their colors.
    const relationshipId = "payments.coupon_id->coupons.id";
    const point = await pointOnLine(preview, relationshipId, 0.5);
    for (const [side, popup] of [
      [preview, previewPopup],
      [real, realPopup],
    ] as const) {
      const screen = screenPoint(side, point);
      await side.page.mouse.click(screen.x, screen.y);
      await expect(side.page.locator(popup)).toBeVisible();
      const optionsButton = side.page.locator(popup).getByRole("button", { name: "Options" });
      if ((await optionsButton.getAttribute("aria-expanded")) !== "true") {
        await optionsButton.click();
      }
      const lineColorChoice = side.page.locator(popup).locator("[data-line-color-choice]");
      await lineColorChoice.getByTitle("Teal", { exact: true }).click();
      await expect(lineColorChoice.getByRole("radio", { checked: true })).toHaveAccessibleName(
        "Teal",
      );
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(150);
    }
    // Both really draw the line colored and selected.
    await expect(
      preview.page.locator(`g[data-line-color]:has(> [data-relationship-hit="${relationshipId}"])`),
    ).toHaveCount(1);
    await expect(real.page.locator(`[data-relationship-edge="${relationshipId}"]`)).toHaveClass(
      /is-selected/,
    );
    await expect(
      real.page.locator(`[data-relationship-edge="${relationshipId}"][data-line-color]`),
    ).toHaveCount(1);
    const comparisons: Comparison[] = [
      await compareElements(testInfo, preview, real, "expanded popup", previewPopup, realPopup),
    ];
    // The colored line with its handles, the popup moved out of the way on both.
    for (const [side, popup] of [
      [preview, previewPopup],
      [real, realPopup],
    ] as const) {
      await side.page.addStyleTag({ content: `${popup} { visibility: hidden !important; }` });
    }
    const rect = await diagramRectOf(preview, `[data-relationship-hit="${relationshipId}"]`);
    comparisons.push(
      await compareRect(testInfo, preview, real, `colored line ${relationshipId}`, rect, 16),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}
