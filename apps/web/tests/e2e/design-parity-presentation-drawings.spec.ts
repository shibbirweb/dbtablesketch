// Presentation mode against the design preview (CV-19.4), on the online shop (D6), light and
// dark: every table, group, note and line while presenting, and pen, highlighter, arrow, box and
// text drawings in two colors and two sizes. Both pages fit the diagram to the view when
// presenting (CV-20.1), so each side is measured again and the real view is moved onto the
// preview's before anything is compared. The laser is left out: its dot and trail fade on a
// timer, reduced motion or not.
import { expect, test, type Page } from "@playwright/test";

import { card, waitUntilStill } from "./canvas-behavior-pages";
import {
  type CanvasSide,
  comparisonLevels,
  compareEveryObject,
  compareRect,
  type DiagramRect,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  type Point,
  previewTableRect,
  remeasureSide,
  screenPoint,
  themes,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

const sampleId = "online-shop";
const presentationBar = '[role="toolbar"][aria-label="Presentation tools"]';
/** The table the drawings are made over and around. */
const drawnOverTableId = "orders";
/** How far the drawings reach past the table, in diagram units. */
const drawingReach = 48;
/** The trackpad pan of one wheel event, kept small so it is never taken for a mouse wheel notch. */
const largestWheelStep = 40;
/** How close the real diagram's origin must come to the preview's, in screen pixels. */
const originTolerance = 0.005;

const pickInBar = (page: Page, name: string) =>
  page.locator(presentationBar).getByRole("radio", { name, exact: true }).click();
const drawings = (page: Page) => page.locator("[data-presentation-drawings] [data-drawing]");

/** Starts presenting with the Pan tool, and waits until the fit to view has settled. */
async function present(side: CanvasSide) {
  await side.page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(side.page.locator(presentationBar)).toBeVisible();
  await side.page.waitForTimeout(300);
  await waitUntilStill(card(side.page, drawnOverTableId));
  await pickInBar(side.page, "Pan");
}

/**
 * Both sides measured again while presenting, the real view moved onto the preview's: both at
 * 100% (Ctrl/Cmd+0, CV-20.2) when the fits differ in zoom, then the real diagram panned with
 * trackpad wheel deltas (CV-01.3), which move it by fractions of a pixel too, until its origin is
 * where the preview has it, so both rasterize alike.
 */
async function alignWithPreview(
  presentingPreview: CanvasSide,
  presentingReal: CanvasSide,
): Promise<{ preview: CanvasSide; real: CanvasSide }> {
  let preview = await remeasureSide(presentingPreview, sampleId);
  let real = await remeasureSide(presentingReal, sampleId);
  if (Math.abs(preview.zoom - real.zoom) > 0.0005) {
    for (const side of [preview, real]) {
      await side.page.keyboard.press("ControlOrMeta+0");
      await side.page.waitForTimeout(400);
    }
    preview = await remeasureSide(preview, sampleId);
    real = await remeasureSide(real, sampleId);
  }
  expect(real.zoom, "both pages present at the same zoom").toBeCloseTo(preview.zoom, 3);
  await real.page.mouse.move(
    real.canvasBox.x + real.canvasBox.width / 2,
    real.canvasBox.y + real.canvasBox.height / 2,
  );
  for (let attempt = 0; attempt < 3; attempt++) {
    let shiftX = preview.origin.x - real.origin.x;
    let shiftY = preview.origin.y - real.origin.y;
    if (Math.abs(shiftX) < originTolerance && Math.abs(shiftY) < originTolerance) {
      break;
    }
    while (Math.abs(shiftX) >= originTolerance || Math.abs(shiftY) >= originTolerance) {
      const stepX = Math.max(-largestWheelStep, Math.min(largestWheelStep, shiftX));
      const stepY = Math.max(-largestWheelStep, Math.min(largestWheelStep, shiftY));
      // The view moves against the wheel's delta.
      await real.page.mouse.wheel(-stepX, -stepY);
      shiftX -= stepX;
      shiftY -= stepY;
    }
    await real.page.waitForTimeout(300);
    real = await remeasureSide(real, sampleId);
  }
  return { preview, real };
}

/** Moves the pointer off every object and waits until the bar's tooltip has gone. */
async function restPointer(side: CanvasSide) {
  await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
  await side.page.waitForTimeout(500);
}

/** Hides the presentation bar, which CV-20.1 compares on its own. */
async function hideBar(side: CanvasSide) {
  await side.page.addStyleTag({
    content: `${presentationBar} { visibility: hidden !important; }`,
  });
}

/** One frame, so the canvas has taken the last pointer move. */
async function nextFrame(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
}

/** A diagram point on a side's screen, on whole pixels, the same on both aligned sides. */
function wholeScreenPoint(side: CanvasSide, point: Point): Point {
  const onScreen = screenPoint(side, point);
  return { x: Math.round(onScreen.x), y: Math.round(onScreen.y) };
}

type DrawnStroke = {
  toolName: string;
  colorName: string;
  sizeName: string;
  points: Point[];
};

/** Draws a stroke through diagram points with a tool, a color and a size from the bar. */
async function drawStroke(side: CanvasSide, stroke: DrawnStroke) {
  const page = side.page;
  const drawnBefore = await drawings(page).count();
  await pickInBar(page, stroke.toolName);
  await pickInBar(page, stroke.colorName);
  await pickInBar(page, stroke.sizeName);
  const [first, ...rest] = stroke.points.map((point) => wholeScreenPoint(side, point));
  await page.mouse.move(first!.x, first!.y);
  await page.mouse.down();
  for (const point of rest) {
    await page.mouse.move(point.x, point.y);
    await nextFrame(page);
  }
  await page.mouse.up();
  await expect(drawings(page)).toHaveCount(drawnBefore + 1);
}

/** Writes a text at a diagram point with the Text tool, in a color and a text size. */
async function writeText(
  side: CanvasSide,
  point: Point,
  text: string,
  colorName: string,
  sizeName: string,
) {
  const page = side.page;
  const drawnBefore = await drawings(page).count();
  await pickInBar(page, "Text");
  await pickInBar(page, colorName);
  await pickInBar(page, sizeName);
  const onScreen = wholeScreenPoint(side, point);
  await page.mouse.click(onScreen.x, onScreen.y);
  await expect(page.locator("[data-text-draft]")).toBeFocused();
  await page.keyboard.type(text);
  await page.keyboard.press("Enter");
  await expect(drawings(page)).toHaveCount(drawnBefore + 1);
}

/** The table's rectangle grown by the drawings' reach on every side. */
function drawingArea(table: DiagramRect): DiagramRect {
  return {
    x: table.x - drawingReach,
    y: table.y - drawingReach,
    width: table.width + drawingReach * 2,
    height: table.height + drawingReach * 2,
  };
}

/** Pen, highlighter, arrow and box strokes over and around a table, in red and blue, thin and thick. */
function strokesOver(table: DiagramRect): DrawnStroke[] {
  const right = table.x + table.width;
  const bottom = table.y + table.height;
  const middle = table.y + table.height / 2;
  return [
    {
      toolName: "Pen",
      colorName: "Red",
      sizeName: "Thin",
      points: [
        { x: table.x + 20, y: table.y + 12 },
        { x: table.x + 70, y: table.y + 40 },
        { x: table.x + 120, y: table.y + 14 },
        { x: table.x + 170, y: table.y + 44 },
        { x: table.x + 220, y: table.y + 18 },
      ],
    },
    {
      toolName: "Highlighter",
      colorName: "Blue",
      sizeName: "Thick",
      points: [
        { x: table.x + 16, y: middle },
        { x: table.x + table.width / 2, y: middle + 4 },
        { x: right - 16, y: middle + 8 },
      ],
    },
    {
      toolName: "Arrow",
      colorName: "Blue",
      sizeName: "Thin",
      points: [
        { x: right - 30, y: bottom - 20 },
        { x: right, y: bottom + 6 },
        { x: right + 24, y: bottom + 24 },
      ],
    },
    {
      toolName: "Box",
      colorName: "Red",
      sizeName: "Thick",
      points: [
        { x: table.x - 24, y: table.y - 24 },
        { x: table.x + 60, y: table.y + 20 },
        { x: table.x + 120, y: table.y + 60 },
      ],
    },
  ];
}

for (const theme of themes) {
  test(`CV-19.4 every table, group, note and line while presenting matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(180_000);
    const opened = await openBoth(browser, sampleId, theme, comparisonLevels[0]!);
    for (const side of [opened.preview, opened.real]) {
      await present(side);
    }
    const { preview, real } = await alignWithPreview(opened.preview, opened.real);
    for (const side of [preview, real]) {
      await hideBar(side);
      await restPointer(side);
    }
    expectNoDifferences(
      await compareEveryObject(testInfo, preview, real, sampleId, comparisonLevels[0]!),
    );
    await opened.close();
  });

  test(`CV-19.4 presentation mode with pen, highlighter, arrow, box and text drawings matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(180_000);
    const opened = await openBoth(browser, sampleId, theme, comparisonLevels[0]!);
    for (const side of [opened.preview, opened.real]) {
      await present(side);
    }
    const { preview, real } = await alignWithPreview(opened.preview, opened.real);
    const table = await previewTableRect(preview, drawnOverTableId);
    for (const side of [preview, real]) {
      for (const stroke of strokesOver(table)) {
        await drawStroke(side, stroke);
      }
      await writeText(
        side,
        { x: table.x + 20, y: table.y + table.height - 64 },
        "Ship today",
        "Red",
        "Large text",
      );
      await hideBar(side);
      await restPointer(side);
    }
    expectNoDifferences([
      await compareRect(testInfo, preview, real, "drawings", drawingArea(table), 8),
    ]);
    await opened.close();
  });
}
