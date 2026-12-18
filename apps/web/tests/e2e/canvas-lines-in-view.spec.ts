// Lines that cross the view (CV-03.3): a relationship whose line crosses the view stays drawn,
// selected or not, when neither of its tables is in view, at every level of detail. The view
// sits on the middle of a line between two tables 20,000 px apart. The design preview draws every
// line at all times (it culls nothing), so these steps run on the real canvas only.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { generateDiagram, withOptimizedView } from "./canvas-diagrams";
import { withoutFileSystemAccess } from "./diagram-files";

test.use({ viewport: { width: 1280, height: 800 } });

/** The second table, which the generated diagram links to the first. */
const farTableId = "00000000-0000-7000-8001-000000000001";
/** The line from the second table's `parent_id` to the first table's `id`. */
const lineId = "00000000-0000-7000-8005-000000000001";
/** Where the far table stands; the first one is at 0, 0 and 240 wide. */
const farTableX = 20_000;
/** The middle of the line: halfway between the first table's right side and the far table. */
const lineMiddle = { x: (240 + farTableX) / 2, y: 60 };

type DiagramFile = { id: string; text: string };

/** Two linked tables far apart; with `route`, the line is shaped by hand (RL-12). */
function farApartTables(route?: object): DiagramFile {
  const generated = generateDiagram(2, { name: "Far apart" });
  const diagram = JSON.parse(generated.text);
  diagram.layout.tables[farTableId].x = farTableX;
  if (route) {
    diagram.layout.relationships[lineId] = { route };
  }
  return { id: generated.id, text: JSON.stringify(diagram) };
}

/**
 * Opens the diagram with the view saved so `point` sits 450 px from the canvas's left and 300 px
 * from its top at `zoom`, both tables well outside the view and the core's margin around it.
 */
async function openLookingAt(
  page: Page,
  diagram: DiagramFile,
  point: { x: number; y: number },
  zoom: number,
) {
  await page.addInitScript(
    ({ key, savedView }) => localStorage.setItem(key, JSON.stringify(savedView)),
    {
      key: `dbtablesketch.viewport.${diagram.id}`,
      savedView: { x: 450 - point.x * zoom, y: 300 - point.y * zoom, zoom },
    },
  );
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (
    await chooser
  ).setFiles({
    name: "far-apart.dbts.json",
    mimeType: "application/json",
    buffer: Buffer.from(diagram.text),
  });
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${diagram.id}$`));
  await expect(page.getByTestId("status-bar")).toContainText("2 tables");
  await expect(page.getByTestId("drawing-progress")).toHaveCount(0);
  await expect(page.getByTestId("zoom-level")).toContainText(`${Math.round(zoom * 100)}%`);
}

/** Whether the line is in the page (as an edge or a plain line) and its box meets the canvas. */
async function isLineCrossingTheView(page: Page): Promise<boolean> {
  return page.evaluate((relationshipId) => {
    const canvas = document.querySelector("[data-testid=diagram-canvas]")!.getBoundingClientRect();
    const line = document.querySelector(
      `.svelte-flow__edge[data-id="${relationshipId}"], [data-plain-line="${relationshipId}"]`,
    );
    if (!line) {
      return false;
    }
    const box = line.getBoundingClientRect();
    return (
      box.width + box.height > 0 &&
      box.left < canvas.right &&
      box.right > canvas.left &&
      box.top < canvas.bottom &&
      box.bottom > canvas.top
    );
  }, lineId);
}

/** Whether any table's card on the canvas meets the canvas's box. */
async function isAnyTableInView(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const canvas = document.querySelector("[data-testid=diagram-canvas]")!.getBoundingClientRect();
    return [...document.querySelectorAll("[data-table-node]")].some((table) => {
      const box = table.getBoundingClientRect();
      return (
        box.left < canvas.right &&
        box.right > canvas.left &&
        box.top < canvas.bottom &&
        box.bottom > canvas.top
      );
    });
  });
}

/** A point on the line inside the canvas where the line itself is on top, in page pixels. */
async function linePointInView(page: Page): Promise<{ x: number; y: number }> {
  const point = await page
    .locator(`[data-relationship-hit-area="${lineId}"]`)
    .evaluate((element) => {
      const path = element as SVGPathElement;
      const canvas = document
        .querySelector("[data-testid=diagram-canvas]")!
        .getBoundingClientRect();
      const matrix = path.getScreenCTM()!;
      const length = path.getTotalLength();
      for (let step = 0; step <= 400; step++) {
        const onPath = path.getPointAtLength((length * step) / 400);
        const x = onPath.x * matrix.a + onPath.y * matrix.c + matrix.e;
        const y = onPath.x * matrix.b + onPath.y * matrix.d + matrix.f;
        const isInCanvas =
          x > canvas.left + 80 &&
          x < canvas.right - 80 &&
          y > canvas.top + 80 &&
          y < canvas.bottom - 80;
        if (isInCanvas && document.elementFromPoint(x, y) === path) {
          return { x, y };
        }
      }
      return null;
    });
  if (!point) {
    throw new Error("No point of the line is on screen and on top");
  }
  return point;
}

/** Pans the view 400 px to the left with the Pan tool, further along the line. */
async function panAlongTheLine(page: Page) {
  await page.getByRole("button", { name: "Pan", exact: true }).click();
  const canvas = (await page.getByTestId("diagram-canvas").boundingBox())!;
  const start = { x: canvas.x + canvas.width / 2 + 200, y: canvas.y + canvas.height - 150 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x - 400, start.y, { steps: 10 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await page.waitForTimeout(400);
}

const selectedDirection = (page: Page) =>
  page.locator(`[data-relationship-edge="${lineId}"] [data-relationship-direction]`);

test("CV-03.3 a selected line stays drawn zoomed in on its middle, neither table in view, and after panning along it", async ({
  page,
}) => {
  await openLookingAt(page, farApartTables(), lineMiddle, 1);
  await expect.poll(() => isLineCrossingTheView(page)).toBe(true);
  expect(await isAnyTableInView(page)).toBe(false);

  const point = await linePointInView(page);
  await page.mouse.click(point.x, point.y);
  await expect(selectedDirection(page)).toBeAttached();

  await panAlongTheLine(page);
  await expect.poll(() => isLineCrossingTheView(page)).toBe(true);
  await expect(selectedDirection(page)).toBeAttached();
  expect(await isAnyTableInView(page)).toBe(false);
});

// Below 50% Optimized view draws the keys and name-only levels (CV-25.3), so those zooms run
// with it off (every row) and on (the levels).
for (const zoom of [1, 0.35, 0.15]) {
  for (const isOptimizedViewOn of zoom < 0.5 ? [false, true] : [false]) {
    const viewName = isOptimizedViewOn ? " with Optimized view on" : "";
    test(`CV-03.3 a line that is not selected stays drawn at ${Math.round(zoom * 100)}%${viewName} with neither table in view, and after panning along it`, async ({
      page,
    }) => {
      if (isOptimizedViewOn) {
        await withOptimizedView(page);
      }
      await openLookingAt(page, farApartTables(), lineMiddle, zoom);
      await expect.poll(() => isLineCrossingTheView(page)).toBe(true);
      expect(await isAnyTableInView(page)).toBe(false);
      await expect(selectedDirection(page)).toHaveCount(0);

      await panAlongTheLine(page);
      await expect.poll(() => isLineCrossingTheView(page)).toBe(true);
      expect(await isAnyTableInView(page)).toBe(false);
    });
  }
}

test("CV-03.3 a line shaped by hand stays drawn where it runs far from both its tables", async ({
  page,
}) => {
  // From the far table's left side down to y 3,000, across, and up into the first table's right.
  const runY = 3000;
  const diagram = farApartTables({
    from_side: "left",
    to_side: "right",
    vertical_xs: [farTableX - 100, 340],
    horizontal_ys: [runY],
  });
  await openLookingAt(page, diagram, { x: lineMiddle.x, y: runY }, 1);
  await expect.poll(() => isLineCrossingTheView(page)).toBe(true);
  expect(await isAnyTableInView(page)).toBe(false);

  await panAlongTheLine(page);
  await expect.poll(() => isLineCrossingTheView(page)).toBe(true);
});
