// Line colors (RL-13): the relationship popup's expanded options choose a line's color, as one
// undo step, and a colored line keeps its color when hovered and selected, in both themes. The
// steps are the same on both pages. The real canvas also saves the color with the diagram and
// draws it on the plain lines layer.
import { expect, test, type Page } from "@playwright/test";

import { tableColorPalette } from "@dbtablesketch/core-protocol";

import { readSavedDocumentText } from "./browser-storage";
import {
  generateDiagram,
  openDiagramFile,
  waitForCanvas,
  withOptimizedView,
} from "./canvas-diagrams";
import {
  drawnLine,
  emptyCanvasPoint,
  exposedLinePoint,
  openSample,
  type Side,
} from "./canvas-behavior-pages";
import { readFixture } from "./design-parity-pages";
import { saveInBrowser } from "./diagram-files";
import {
  labelLines,
  lineColorChoice,
  linePath,
  lineStroke,
  lineStrokeWidth,
  openLineOptions,
  tokenColor,
  useLabelsNotation,
} from "./line-steps";

// As the other two-page behavior tests: the real editor's panels leave the line in view.
test.use({ viewport: { width: 1600, height: 1000 } });

const lineColorSides: Side[] = ["preview", "real"];

const tealHex = tableColorPalette.find((color) => color.name === "teal")!.hex;

const relationshipId = "orders.user_id->users.id";

/** Closes the popup and clears the selection, so the line rests. */
async function leaveLine(page: Page) {
  await page.keyboard.press("Escape");
  const spot = await emptyCanvasPoint(page);
  await page.mouse.click(spot.x, spot.y);
  await expect(linePath(page, relationshipId)).not.toHaveClass(/relationship-line-selected/);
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
      const mutedStroke = await lineStroke(page, relationshipId);
      await openLineOptions(page, relationshipId);
      const choice = lineColorChoice(page);

      // Default and the 12 table colors, Default checked.
      await expect(choice.getByRole("radio")).toHaveCount(13);
      await expect(choice.getByRole("radio", { checked: true })).toHaveAccessibleName("Default");
      await expect(choice.getByRole("radio").nth(1)).toHaveAccessibleName("Blue");
      await expect(choice.getByRole("radio").nth(12)).toHaveAccessibleName("Slate");

      await choice.getByTitle("Teal", { exact: true }).click();
      const teal = await tokenColor(page, "--table-teal");
      await expect.poll(() => lineStroke(page, relationshipId)).toBe(teal);
      await expect(choice.getByRole("radio", { checked: true })).toHaveAccessibleName("Teal");

      // One undo step puts the muted line back, and redo the color.
      await leaveLine(page);
      await expect.poll(() => lineStroke(page, relationshipId)).toBe(teal);
      await page.keyboard.press("ControlOrMeta+z");
      await expect.poll(() => lineStroke(page, relationshipId)).toBe(mutedStroke);
      await page.keyboard.press("ControlOrMeta+Shift+z");
      await expect.poll(() => lineStroke(page, relationshipId)).toBe(teal);

      // Default clears it.
      await openLineOptions(page, relationshipId);
      await expect(choice.getByRole("radio", { checked: true })).toHaveAccessibleName("Teal");
      await choice.getByTitle("Default", { exact: true }).click();
      await expect(choice.getByRole("radio", { checked: true })).toHaveAccessibleName("Default");
      await leaveLine(page);
      await expect.poll(() => lineStroke(page, relationshipId)).toBe(mutedStroke);
    });

    test(`RL-13.2 a colored line keeps its color when hovered and selected, in both themes (${side})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
      await openSample(page, side);
      const restingWidth = await lineStrokeWidth(page, relationshipId);

      // An uncolored line turns blueprint when selected.
      await openLineOptions(page, relationshipId);
      const blueprint = await tokenColor(page, "--blueprint");
      await expect.poll(() => lineStroke(page, relationshipId)).toBe(blueprint);

      // Colored, it stays in its color while selected, with the wider stroke.
      await lineColorChoice(page).getByTitle("Teal", { exact: true }).click();
      const lightTeal = await tokenColor(page, "--table-teal");
      await expect.poll(() => lineStroke(page, relationshipId)).toBe(lightTeal);
      expect(await lineStrokeWidth(page, relationshipId)).toBeGreaterThan(restingWidth);
      await expect(linePath(page, relationshipId)).toHaveClass(/relationship-line-selected/);

      // Not selected, it rests in its color; hovered, it keeps it and grows wider.
      await leaveLine(page);
      await expect.poll(() => lineStrokeWidth(page, relationshipId)).toBe(restingWidth);
      expect(await lineStroke(page, relationshipId)).toBe(lightTeal);
      await hoverLine(page);
      await expect.poll(() => lineStrokeWidth(page, relationshipId)).toBeGreaterThan(restingWidth);
      expect(await lineStroke(page, relationshipId)).toBe(lightTeal);

      // In the dark theme it takes the dark token's value.
      const spot = await emptyCanvasPoint(page);
      await page.mouse.move(spot.x, spot.y, { steps: 5 });
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      await expect.poll(() => tokenColor(page, "--table-teal")).not.toBe(lightTeal);
      const darkTeal = await tokenColor(page, "--table-teal");
      await expect.poll(() => lineStroke(page, relationshipId)).toBe(darkTeal);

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
      await labelLines(page, "Kind (1:1, N:1)");
      const endLabels = drawnLine(page, relationshipId).locator("text[data-relationship-end]");
      const lineLabel = page.locator(`[data-line-label="${relationshipId}"]`);
      const endLabelFills = () =>
        endLabels.evaluateAll((labels) => labels.map((label) => getComputedStyle(label).fill));
      await expect(endLabels).toHaveCount(2);
      await expect(lineLabel).toHaveText("N:1");

      // Uncolored, the end labels are drawn (not left unfilled) in the line's muted color.
      const mutedStroke = await lineStroke(page, relationshipId);
      expect(await endLabelFills()).toEqual([mutedStroke, mutedStroke]);
      expect(
        await endLabels.evaluateAll((labels) =>
          labels.map((label) => getComputedStyle(label).fontSize),
        ),
      ).toEqual(["11px", "11px"]);

      await openLineOptions(page, relationshipId);
      await lineColorChoice(page).getByTitle("Teal", { exact: true }).click();
      await leaveLine(page);
      const teal = await tokenColor(page, "--table-teal");
      await expect.poll(() => lineStroke(page, relationshipId)).toBe(teal);
      expect(await endLabelFills()).toEqual([teal, teal]);
      expect(await lineLabel.evaluate((label) => getComputedStyle(label).color)).toBe(teal);

      // Another line's label stays muted.
      const otherLabel = page.locator('[data-line-label="user_profiles.user_id->users.id"]');
      expect(await otherLabel.evaluate((label) => getComputedStyle(label).color)).not.toBe(teal);
    });
  }
});

test.describe("relationship line colors on the real canvas", () => {
  test("RL-13.1 the line color is saved with the diagram", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await openSample(page, "real");
    await openLineOptions(page, relationshipId);
    await lineColorChoice(page).getByTitle("Teal", { exact: true }).click();
    const teal = await tokenColor(page, "--table-teal");
    await expect.poll(() => lineStroke(page, relationshipId)).toBe(teal);
    await leaveLine(page);
    await saveInBrowser(page);

    // The saved document holds the palette's hex, as tables store theirs.
    const { diagram } = readFixture("online-shop");
    const savedText = await readSavedDocumentText(page, diagram.id);
    const saved = JSON.parse(savedText!) as {
      schema: { relationships: { id: string; color: string | null }[] };
    };
    const savedRelationship = saved.schema.relationships.find(
      (relationship) => relationship.id === relationshipId,
    );
    expect(savedRelationship?.color).toBe(tealHex);

    // Reopened, the line still has its color.
    await page.reload();
    await expect(linePath(page, relationshipId)).toBeVisible();
    await expect.poll(() => lineStroke(page, relationshipId)).toBe(teal);
  });

  test("RL-13.2 a colored line keeps its color in the plain lines layer", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await withOptimizedView(page);
    // 2000 tables, below 25%: the lines are plain lines (PF-01.5). The line from table_0002 to
    // table_0001 is teal, the one from table_0003 a color from elsewhere, the rest have none.
    const generated = generateDiagram(2000);
    const document = JSON.parse(generated.text) as {
      schema: { relationships: { color: string | null }[] };
    };
    document.schema.relationships[0]!.color = tealHex;
    document.schema.relationships[1]!.color = "#ff00aa";
    const relationshipIds = (document.schema.relationships as unknown as { id: string }[]).map(
      (relationship) => relationship.id,
    );
    await page.addInitScript(
      ({ key, savedView }) => localStorage.setItem(key, JSON.stringify(savedView)),
      { key: `dbtablesketch.viewport.${generated.id}`, savedView: { x: 40, y: 80, zoom: 0.2 } },
    );
    await openDiagramFile(page, { id: generated.id, text: JSON.stringify(document) });
    await waitForCanvas(page);
    await expect(page.getByTestId("diagram-canvas")).toHaveAttribute("data-detail", "compact");

    const plainLineStroke = (relationshipIdOfLine: string) =>
      page
        .locator(`[data-testid=plain-lines] path[data-plain-line="${relationshipIdOfLine}"]`)
        .evaluate((path) => getComputedStyle(path).stroke);
    const teal = await tokenColor(page, "--table-teal");
    await expect.poll(() => plainLineStroke(relationshipIds[0]!)).toBe(teal);
    expect(await plainLineStroke(relationshipIds[1]!)).toBe("rgb(255, 0, 170)");
    const uncoloredStroke = await plainLineStroke(relationshipIds[2]!);
    expect(uncoloredStroke).not.toBe(teal);
    expect(uncoloredStroke).not.toBe("rgb(255, 0, 170)");
  });
});
