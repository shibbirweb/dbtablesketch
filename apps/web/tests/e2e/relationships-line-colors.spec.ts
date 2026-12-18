// Line colors (RL-13): the relationship popup's expanded options choose a line's color, as one
// undo step, and a colored line keeps its color when hovered and selected, in both themes. The
// steps are the same on both pages; the design preview comes first (D1 of the plan), the real
// canvas joins the same tests once it draws line colors.
import { expect, test, type Page } from "@playwright/test";

import {
  drawnLine,
  emptyCanvasPoint,
  exposedLinePoint,
  openSample,
  type Side,
} from "./canvas-behavior-pages";
import { openDiagramSettings } from "./diagram-settings-steps";

const lineColorSides: Side[] = ["preview"];

const relationshipId = "orders.user_id->users.id";

/** The drawn path of a line (not its wide hit path). */
const linePath = (page: Page) => drawnLine(page, relationshipId).locator("path.relationship-line");

const lineStroke = (page: Page) => linePath(page).evaluate((path) => getComputedStyle(path).stroke);

const lineStrokeWidth = (page: Page) =>
  linePath(page).evaluate((path) => Number.parseFloat(getComputedStyle(path).strokeWidth));

/** The color a theme token resolves to now, as the browser computes it (`rgb(...)`). */
function tokenColor(page: Page, token: string): Promise<string> {
  return page.evaluate((tokenName) => {
    const probe = document.createElement("span");
    probe.style.color = `var(${tokenName})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, token);
}

const lineColorChoice = (page: Page) => page.locator("[data-line-color-choice]");

/** Selects the line and opens the popup's expanded options (the popup remembers them open). */
async function openLineOptions(page: Page) {
  const point = await exposedLinePoint(page, relationshipId);
  await page.mouse.click(point.x, point.y);
  const optionsButton = page.locator("[aria-controls=relationship-popup-details]");
  await expect(optionsButton).toBeVisible();
  if ((await optionsButton.getAttribute("aria-expanded")) !== "true") {
    await optionsButton.click();
  }
  await expect(lineColorChoice(page)).toBeVisible();
}

/** Closes the popup and clears the selection, so the line rests. */
async function leaveLine(page: Page) {
  await page.keyboard.press("Escape");
  const spot = await emptyCanvasPoint(page);
  await page.mouse.click(spot.x, spot.y);
  await expect(linePath(page)).not.toHaveClass(/relationship-line-selected/);
}

/** File > Diagram settings > Line notation: Labels, applied. */
async function useLabelsNotation(page: Page) {
  const dialog = await openDiagramSettings(page);
  await dialog
    .getByRole("group", { name: "Line notation" })
    .getByRole("radio", { name: /^Labels/ })
    .check();
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(dialog).toBeHidden();
}

/** The More canvas options menu labels every line with its kind (RL-10.3). */
async function labelLinesWithKind(page: Page) {
  await page.getByRole("button", { name: "More canvas options" }).click();
  const item = page.getByRole("menuitemradio", { name: "Kind (1:1, N:1)" });
  await item.click();
  await expect(item).toBeHidden();
}

/** Moves the pointer onto the line from a little above, so the line sees it arrive. */
async function hoverLine(page: Page) {
  const point = await exposedLinePoint(page, relationshipId);
  await page.mouse.move(point.x, point.y - 30);
  await page.mouse.move(point.x, point.y, { steps: 5 });
}

test.describe("relationship line colors", () => {
  for (const side of lineColorSides) {
    test(`RL-13.1 the relationship popup's options choose a line color, as one undo step (${side})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
      await openSample(page, side);
      const mutedStroke = await lineStroke(page);
      await openLineOptions(page);
      const choice = lineColorChoice(page);

      // Default and the 12 table colors, Default checked.
      await expect(choice.getByRole("radio")).toHaveCount(13);
      await expect(choice.getByRole("radio", { checked: true })).toHaveAccessibleName("Default");
      await expect(choice.getByRole("radio").nth(1)).toHaveAccessibleName("Blue");
      await expect(choice.getByRole("radio").nth(12)).toHaveAccessibleName("Slate");

      await choice.getByTitle("Teal", { exact: true }).click();
      const teal = await tokenColor(page, "--table-teal");
      await expect.poll(() => lineStroke(page)).toBe(teal);
      await expect(choice.getByRole("radio", { checked: true })).toHaveAccessibleName("Teal");

      // One undo step puts the muted line back, and redo the color.
      await leaveLine(page);
      await expect.poll(() => lineStroke(page)).toBe(teal);
      await page.keyboard.press("ControlOrMeta+z");
      await expect.poll(() => lineStroke(page)).toBe(mutedStroke);
      await page.keyboard.press("ControlOrMeta+Shift+z");
      await expect.poll(() => lineStroke(page)).toBe(teal);

      // Default clears it.
      await openLineOptions(page);
      await expect(choice.getByRole("radio", { checked: true })).toHaveAccessibleName("Teal");
      await choice.getByTitle("Default", { exact: true }).click();
      await expect(choice.getByRole("radio", { checked: true })).toHaveAccessibleName("Default");
      await leaveLine(page);
      await expect.poll(() => lineStroke(page)).toBe(mutedStroke);
    });

    test(`RL-13.2 a colored line keeps its color when hovered and selected, in both themes (${side})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
      await openSample(page, side);
      const restingWidth = await lineStrokeWidth(page);

      // An uncolored line turns blueprint when selected.
      await openLineOptions(page);
      const blueprint = await tokenColor(page, "--blueprint");
      await expect.poll(() => lineStroke(page)).toBe(blueprint);

      // Colored, it stays in its color while selected, with the wider stroke.
      await lineColorChoice(page).getByTitle("Teal", { exact: true }).click();
      const lightTeal = await tokenColor(page, "--table-teal");
      await expect.poll(() => lineStroke(page)).toBe(lightTeal);
      expect(await lineStrokeWidth(page)).toBeGreaterThan(restingWidth);
      await expect(linePath(page)).toHaveClass(/relationship-line-selected/);

      // Not selected, it rests in its color; hovered, it keeps it and grows wider.
      await leaveLine(page);
      await expect.poll(() => lineStrokeWidth(page)).toBe(restingWidth);
      expect(await lineStroke(page)).toBe(lightTeal);
      await hoverLine(page);
      await expect.poll(() => lineStrokeWidth(page)).toBeGreaterThan(restingWidth);
      expect(await lineStroke(page)).toBe(lightTeal);

      // In the dark theme it takes the dark token's value.
      const spot = await emptyCanvasPoint(page);
      await page.mouse.move(spot.x, spot.y, { steps: 5 });
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      await expect.poll(() => tokenColor(page, "--table-teal")).not.toBe(lightTeal);
      const darkTeal = await tokenColor(page, "--table-teal");
      await expect.poll(() => lineStroke(page)).toBe(darkTeal);

      // Another line, with no color, keeps the muted look.
      const otherLine = drawnLine(page, "user_profiles.user_id->users.id").locator(
        "path.relationship-line",
      );
      expect(await otherLine.evaluate((path) => getComputedStyle(path).stroke)).not.toBe(darkTeal);
    });

    test(`RL-13.2 a colored line's end labels and its line label take its color, in the Labels notation (${side})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
      await openSample(page, side);
      await useLabelsNotation(page);
      await labelLinesWithKind(page);
      const endLabels = drawnLine(page, relationshipId).locator("text[data-relationship-end]");
      const lineLabel = page.locator(`[data-line-label="${relationshipId}"]`);
      const endLabelFills = () =>
        endLabels.evaluateAll((labels) => labels.map((label) => getComputedStyle(label).fill));
      await expect(endLabels).toHaveCount(2);
      await expect(lineLabel).toHaveText("N:1");

      // Uncolored, the end labels are drawn (not left unfilled) in the line's muted color.
      const mutedStroke = await lineStroke(page);
      expect(await endLabelFills()).toEqual([mutedStroke, mutedStroke]);
      expect(
        await endLabels.evaluateAll((labels) =>
          labels.map((label) => getComputedStyle(label).fontSize),
        ),
      ).toEqual(["11px", "11px"]);

      await openLineOptions(page);
      await lineColorChoice(page).getByTitle("Teal", { exact: true }).click();
      await leaveLine(page);
      const teal = await tokenColor(page, "--table-teal");
      await expect.poll(() => lineStroke(page)).toBe(teal);
      expect(await endLabelFills()).toEqual([teal, teal]);
      expect(await lineLabel.evaluate((label) => getComputedStyle(label).color)).toBe(teal);

      // Another line's label stays muted.
      const otherLabel = page.locator('[data-line-label="user_profiles.user_id->users.id"]');
      expect(await otherLabel.evaluate((label) => getComputedStyle(label).color)).not.toBe(teal);
    });
  }
});
