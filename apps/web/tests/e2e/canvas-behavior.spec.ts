// The real canvas behaves like the design preview (CV-19, owner 2026-12-02: "it should match
// exactly like the preview each and every feature"): every test runs the same steps on the
// preview (`/d/online-shop`) and on the real editor with the same sample (the CV-19.3 fixture,
// with the preview's ids), so a behavior difference fails CI. Both draw the shared canvas
// components (`features/canvas-ui/`), so the same selectors work on both.
import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  clickHeader,
  drawnLine,
  emptyCanvasPoint,
  exposedLinePoint,
  groupHeader,
  groupHeaderPoint,
  groupRegion,
  header,
  lineHitPath,
  linePoint,
  lines,
  note,
  openSample,
  selectedTables,
  sides,
  tableCount,
  tableNames,
  type Side,
  waitUntilStill,
  uncoverLowerRightTables,
} from "./canvas-behavior-pages";
import { chooseMenuItem } from "./canvas-diagrams";
import { closeIssuesPanel, readFixture } from "./design-parity-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

/**
 * How far the view moves in each of the next frames, in screen pixels, read from a table that is
 * not dragged (negative: the content moves left or up, the view scrolls right or down).
 */
async function viewStepsPerFrame(
  page: Page,
  referenceTableId: string,
  axis: "x" | "y" = "x",
  frameCount = 8,
): Promise<number[]> {
  return page.evaluate(
    async ({ tableId, wantedAxis, frames }) => {
      const position = () => {
        const box = document.querySelector(`[data-table-node="${tableId}"]`);
        const rectangle = box?.getBoundingClientRect();
        return rectangle ? (wantedAxis === "x" ? rectangle.left : rectangle.top) : Number.NaN;
      };
      const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      await nextFrame();
      let previous = position();
      const steps: number[] = [];
      for (let frame = 0; frame < frames; frame += 1) {
        await nextFrame();
        const now = position();
        steps.push(Math.round(now - previous));
        previous = now;
      }
      return steps;
    },
    { tableId: referenceTableId, wantedAxis: axis, frames: frameCount },
  );
}

/** The table furthest right on screen but this one: it stays in view longest as the view scrolls right. */
async function rightMostTableId(page: Page, exceptTableId: string): Promise<string> {
  const tableId = await page.evaluate((excluded) => {
    let found: { id: string; right: number } | null = null;
    for (const table of document.querySelectorAll<HTMLElement>("[data-table-node]")) {
      const id = table.dataset.tableNode ?? "";
      const right = table.getBoundingClientRect().right;
      if (id !== excluded && right < window.innerWidth && (!found || right > found.right)) {
        found = { id, right };
      }
    }
    return found?.id ?? null;
  }, exceptTableId);
  if (!tableId) {
    throw new Error("No table on screen");
  }
  return tableId;
}

/**
 * The drags CV-01.4 names besides moving a table: how each one is pressed, and what is dragged
 * (`follower`, resized when its right edge follows the pointer).
 */
const edgeScrollDrags: Array<{
  name: string;
  press: (page: Page) => Promise<void>;
  follower?: (page: Page) => { locator: Locator; isResized: boolean };
  holdsShift?: boolean;
}> = [
  {
    name: "a note",
    press: async (page) => {
      const noteBox = await boxOf(note(page, "note-ungrouped"));
      await page.mouse.move(noteBox.x + noteBox.width / 2, noteBox.y + 10);
      await page.mouse.down();
    },
    follower: (page) => ({ locator: note(page, "note-ungrouped"), isResized: false }),
  },
  {
    name: "a group",
    press: async (page) => {
      const salesHeader = await groupHeaderPoint(page, "sales");
      await page.mouse.move(salesHeader.x, salesHeader.y);
      await page.mouse.down();
    },
    follower: (page) => ({ locator: groupHeader(page, "sales"), isResized: false }),
  },
  {
    name: "a new line from a column dot",
    press: async (page) => {
      // The left dot: the right one is under the Issues panel on the real page.
      const statusRow = card(page, "orders").locator('[data-column-row="orders.status"]');
      await statusRow.hover();
      const handle = await boxOf(
        statusRow.locator(".svelte-flow__handle-left, [data-connection-handle]").first(),
      );
      await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
      await page.mouse.down();
    },
  },
  {
    name: "a line's bend",
    press: async (page) => {
      const linePress = await linePoint(page, "orders.user_id->users.id");
      await page.mouse.move(linePress.x, linePress.y);
      await page.mouse.down();
    },
  },
  {
    name: "a line's corner handle",
    press: async (page) => {
      // A selected line with corners clear of its grip, in view beside the real page's panel.
      await page.keyboard.press("Shift+1");
      await waitUntilStill(card(page, "users"));
      const relationshipId = "order_items.product_id->products.id";
      const linePress = await exposedLinePoint(page, relationshipId);
      await page.mouse.click(linePress.x, linePress.y);
      const corner = await boxOf(page.locator("[data-line-corner]").first());
      await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
      await page.mouse.down();
    },
  },
  {
    name: "a table's width",
    press: async (page) => {
      await clickHeader(page, "users");
      const corner = await boxOf(
        card(page, "users").locator('[data-table-resize-corner="right"]').last(),
      );
      await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
      await page.mouse.down();
    },
    follower: (page) => ({ locator: card(page, "users"), isResized: true }),
  },
  {
    name: "a note's size",
    press: async (page) => {
      await note(page, "note-ungrouped").click();
      const noteHandle = await boxOf(page.locator('[data-note-resize="se"]'));
      await page.mouse.move(
        noteHandle.x + noteHandle.width / 2,
        noteHandle.y + noteHandle.height / 2,
      );
      await page.mouse.down();
    },
    follower: (page) => ({ locator: note(page, "note-ungrouped"), isResized: true }),
  },
  {
    name: "the lasso",
    press: async (page) => {
      const lassoStart = await emptyCanvasPoint(page);
      await page.keyboard.down("Shift");
      await page.mouse.move(lassoStart.x, lassoStart.y);
      await page.mouse.down();
    },
    holdsShift: true,
  },
];

type Point = { x: number; y: number };

/**
 * A line's start, corners and end on screen, read from its drawn path: the corners are the
 * control points of its rounded turns (`Q`), the same on both pages.
 */
async function lineCornersOnScreen(page: Page, relationshipId: string): Promise<Point[]> {
  return lineHitPath(page, relationshipId).evaluate((element) => {
    const path = element as SVGPathElement;
    const commands = [...(path.getAttribute("d") ?? "").matchAll(/([MLQ])([^MLQ]*)/g)];
    const points: Array<{ x: number; y: number }> = [];
    commands.forEach(([, command, values], index) => {
      const numbers = (values ?? "")
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      const isLast = index === commands.length - 1;
      if (command === "M" || (command === "L" && isLast)) {
        points.push({ x: numbers[0]!, y: numbers[1]! });
      } else if (command === "Q") {
        points.push({ x: numbers[0]!, y: numbers[1]! });
      }
    });
    const matrix = path.getScreenCTM()!;
    return points.map((point) => ({
      x: point.x * matrix.a + point.y * matrix.c + matrix.e,
      y: point.x * matrix.b + point.y * matrix.d + matrix.f,
    }));
  });
}

/** The middle of a box on screen. */
function boxCenter(box: { x: number; y: number; width: number; height: number }): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Every run of a line is horizontal or vertical (a right angle at each corner). */
function expectRightAngles(points: Point[]): void {
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1]!;
    const end = points[index]!;
    expect(
      Math.abs(start.x - end.x) < 0.5 || Math.abs(start.y - end.y) < 0.5,
      `the run from ${start.x}, ${start.y} to ${end.x}, ${end.y} is straight`,
    ).toBe(true);
  }
}

/** Presses at a point and drags by a distance on screen, in small steps. */
async function dragBy(page: Page, start: Point, distance: Point): Promise<void> {
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + distance.x, start.y + distance.y, { steps: 8 });
  await page.mouse.up();
}

/** The center of the selected line's handle nearest to a point on screen, within 1.5 px. */
async function handleAt(page: Page, selector: string, point: Point): Promise<Point> {
  const centers = await page
    .locator(selector)
    .evaluateAll((handles) =>
      handles.map((handle) => handle.getBoundingClientRect().toJSON() as DOMRect),
    );
  const center = centers
    .map(boxCenter)
    .find((candidate) => Math.hypot(candidate.x - point.x, candidate.y - point.y) < 1.5);
  expect(center, `a handle at ${point.x}, ${point.y}`).toBeDefined();
  return center!;
}

/**
 * Selects the line from shipments to orders and zooms to it (Shift+2). On both pages its
 * automatic route has three vertical runs, so it has corners away from the table rows.
 */
async function selectSteppedLine(page: Page, side: Side): Promise<{ id: string; zoom: number }> {
  await openSample(page, side);
  const relationshipId = "shipments.order_id->orders.id";
  await page.keyboard.press("Shift+1");
  await waitUntilStill(card(page, "users"));
  const linePress = await exposedLinePoint(page, relationshipId);
  await page.mouse.click(linePress.x, linePress.y);
  await expect(page.locator("[data-line-corner]").first()).toBeVisible();
  await page.keyboard.press("Shift+2");
  await waitUntilStill(card(page, "shipments"));
  const zoom = (await boxOf(card(page, "shipments"))).width / 240;
  expect(await lineCornersOnScreen(page, relationshipId)).toHaveLength(6);
  return { id: relationshipId, zoom };
}

/** Waits this many animation frames on the page. */
async function waitFrames(page: Page, frameCount: number): Promise<void> {
  await page.evaluate(async (frames) => {
    for (let frame = 0; frame < frames; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  }, frameCount);
}

/** The view scrolls the preview's fixed step every frame (one frame may fall between steps). */
function expectEdgeScrollSteps(steps: number[], step: number): void {
  expect(steps.filter((frameStep) => frameStep === step).length, `steps ${steps}`).toBeGreaterThan(
    steps.length - 2,
  );
  expect(
    steps.every((frameStep) => frameStep === step || frameStep === 0),
    `steps ${steps}`,
  ).toBe(true);
}

for (const side of sides) {
  test.describe(`canvas behavior on the ${side} canvas`, () => {
    test(`SE-01.1 Shift-click adds a table to the selection and takes it out (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await clickHeader(page, "orders", ["Shift"]);
      await expect(selectedTables(page).getByRole("heading")).toHaveText("2 tables selected");
      await expect(card(page, "users")).toHaveClass(/ring-2/);
      await expect(card(page, "orders")).toHaveClass(/ring-2/);
      await clickHeader(page, "orders", ["Shift"]);
      await expect(selectedTables(page)).toHaveCount(0);
      await expect(card(page, "orders")).not.toHaveClass(/ring-2/);
      await expect(card(page, "users")).toHaveClass(/ring-2/);
    });

    test(`SE-01.2 Shift-drag on empty canvas draws a lasso, highlighting the tables it touches (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const users = await boxOf(card(page, "users"));
      const orders = await boxOf(card(page, "orders"));
      await page.keyboard.down("Shift");
      await page.mouse.move(users.x + 40, users.y - 70);
      await page.mouse.down();
      await page.mouse.move(orders.x + 20, orders.y + 20, { steps: 8 });
      await expect(page.locator("[data-lasso]")).toBeVisible();
      // The tables it will select are drawn selected while it is drawn.
      await expect(card(page, "users")).toHaveClass(/ring-2/);
      await expect(card(page, "orders")).toHaveClass(/ring-2/);
      await page.mouse.up();
      await page.keyboard.up("Shift");
      await expect(page.locator("[data-lasso]")).toHaveCount(0);
      await expect(selectedTables(page).getByRole("heading")).toHaveText("2 tables selected");
      await expect(selectedTables(page).getByRole("button", { name: /^Locate / })).toHaveText([
        "users",
        "orders",
      ]);
    });

    test(`SE-01.2 a press on empty canvas, a lasso or a pan, takes the focus off a clicked table, so no focus ring shows (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const focusIsInTable = () =>
        page.evaluate(
          () => document.activeElement?.closest("[data-table-node], .svelte-flow__node") !== null,
        );
      for (const withShift of [true, false]) {
        await clickHeader(page, "orders");
        expect(await focusIsInTable()).toBe(true);
        const users = await boxOf(card(page, "users"));
        if (withShift) {
          await page.keyboard.down("Shift");
        }
        await page.mouse.move(users.x + 40, users.y - 70);
        await page.mouse.down();
        await page.mouse.move(users.x + 60, users.y - 40, { steps: 4 });
        await page.mouse.up();
        if (withShift) {
          await page.keyboard.up("Shift");
        }
        await page.keyboard.press("Escape");
        expect(await focusIsInTable()).toBe(false);
      }
    });

    test(`SE-01.3 a plain drag on empty canvas pans, and a right-click starts no lasso (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const users = await boxOf(card(page, "users"));
      await page.mouse.move(users.x + 40, users.y - 70);
      await page.mouse.down();
      await page.mouse.move(users.x + 140, users.y - 10, { steps: 6 });
      await expect(page.locator("[data-lasso]")).toHaveCount(0);
      await page.mouse.up();
      const moved = await boxOf(card(page, "users"));
      expect(Math.abs(moved.x - users.x - 100)).toBeLessThanOrEqual(2);
      await page.keyboard.down("Shift");
      await page.mouse.move(moved.x + 40, moved.y - 70);
      await page.mouse.down({ button: "right" });
      await page.mouse.move(moved.x + 140, moved.y - 10, { steps: 4 });
      await expect(page.locator("[data-lasso]")).toHaveCount(0);
      await page.mouse.up({ button: "right" });
      await page.keyboard.up("Shift");
      await page.keyboard.press("Escape");
    });

    test(`SE-01.4 dragging one of several selected tables moves them all as one undo step; a click selects only it (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await page.keyboard.press("ControlOrMeta+a");
      await expect(selectedTables(page).getByRole("heading")).toHaveText("17 tables selected");
      const users = await boxOf(card(page, "users"));
      const reviewsBefore = await boxOf(card(page, "reviews"));
      await page.mouse.move(users.x + 40, users.y + 12);
      await page.mouse.down();
      await page.mouse.move(users.x + 40, users.y + 92, { steps: 8 });
      await page.mouse.up();
      await expect
        .poll(async () => Math.abs((await boxOf(card(page, "reviews"))).y - reviewsBefore.y - 80))
        .toBeLessThan(12);
      await expect(selectedTables(page).getByRole("heading")).toHaveText("17 tables selected");
      await page.keyboard.press("ControlOrMeta+z");
      await expect
        .poll(async () => Math.abs((await boxOf(card(page, "reviews"))).y - reviewsBefore.y))
        .toBeLessThan(2);
      // A click without moving selects only that table.
      await clickHeader(page, "users");
      await expect(selectedTables(page)).toHaveCount(0);
      await expect(card(page, "reviews")).not.toHaveClass(/ring-2/);
    });

    test(`SE-02.1 Ctrl/Cmd+A selects every table, and Delete removes them as one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await page.keyboard.press("ControlOrMeta+a");
      await expect(selectedTables(page).getByRole("heading")).toHaveText("17 tables selected");
      await page.keyboard.press("Delete");
      await expect(tableCount(page)).toContainText(/(^|\D)0 tables/);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);
    });

    test(`SE-03.1 copy and paste give the copies new names, 24 units further each time, selected (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await clickHeader(page, "orders", ["Shift"]);
      const linesBefore = await lines(page).count();
      await page.keyboard.press("ControlOrMeta+c");
      await page.keyboard.press("ControlOrMeta+v");
      await expect(tableCount(page)).toContainText(/(^|\D)19 tables/);
      await expect(tableNames(page).getByText("users_copy", { exact: true })).toBeVisible();
      await expect(tableNames(page).getByText("orders_copy", { exact: true })).toBeVisible();
      // SE-03.2: the line between the copied tables came along, no other.
      await expect(lines(page)).toHaveCount(linesBefore + 1);
      await expect(selectedTables(page).getByRole("heading")).toHaveText("2 tables selected");
      await page.keyboard.press("ControlOrMeta+v");
      await expect(tableNames(page).getByText("users_copy_2", { exact: true })).toBeVisible();
      await page.keyboard.press("ControlOrMeta+z");
      await expect(tableCount(page)).toContainText(/(^|\D)19 tables/);
    });

    test(`SE-03.4 Ctrl/Cmd+D duplicates the selection beside it (${side})`, async ({ page }) => {
      await openSample(page, side);
      await clickHeader(page, "orders");
      await page.keyboard.press("ControlOrMeta+d");
      await expect(tableNames(page).getByText("orders_copy", { exact: true })).toBeVisible();
      await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
    });

    test(`SE-09.1 Escape clears the selection and Delete removes the selected table (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      await clickHeader(page, "reviews");
      await expect(card(page, "reviews")).toHaveClass(/ring-2/);
      await page.keyboard.press("Escape");
      await expect(card(page, "reviews")).not.toHaveClass(/ring-2/);
      await clickHeader(page, "reviews");
      await page.keyboard.press("Delete");
      await expect(card(page, "reviews")).toHaveCount(0);
    });

    test(`SE-10.1 Arrange aligns and spreads the selected tables, one undo step each (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      await clickHeader(page, "users");
      await clickHeader(page, "products", ["Shift"]);
      await clickHeader(page, "reviews", ["Shift"]);
      const arrange = page.getByRole("group", { name: "Arrange" });
      const tops = async () =>
        Promise.all(
          ["users", "products", "reviews"].map(async (tableId) =>
            Math.round((await boxOf(card(page, tableId))).y),
          ),
        );
      await arrange.getByRole("button", { name: "Align tops" }).click();
      await expect.poll(async () => new Set(await tops()).size).toBe(1);
      await arrange.getByRole("button", { name: "Equal gaps across" }).click();
      await page.keyboard.press("Escape");
      await page.keyboard.press("ControlOrMeta+z");
      await page.keyboard.press("ControlOrMeta+z");
      await expect.poll(async () => new Set(await tops()).size).toBe(2);
    });

    test(`CV-14.3 dragging a table near another's edge shows a dashed guide and lines it up (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const users = await boxOf(card(page, "users"));
      const orders = await boxOf(card(page, "orders"));
      await page.mouse.move(orders.x + 40, orders.y + 12);
      await page.mouse.down();
      await page.mouse.move(orders.x + 40, orders.y + 16, { steps: 4 });
      await expect(page.locator('[data-alignment-guide="horizontal"]')).toBeVisible();
      await page.mouse.up();
      await expect(page.locator("[data-alignment-guide]")).toHaveCount(0);
      // Within 6 px of the users table's top edge, so it is lined up with it.
      await expect
        .poll(async () => Math.round((await boxOf(card(page, "orders"))).y))
        .toBe(Math.round(users.y));
    });

    test(`CV-01.4 a table dragged to the view's edge scrolls it 14 px a frame anywhere within 40 px of the edge, and stays under the pointer (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
      const canvasRight = canvasBox.x + canvasBox.width;
      const middleY = canvasBox.y + canvasBox.height / 2;
      const users = await boxOf(header(page, "users"));
      const referenceTableId = await rightMostTableId(page, "users");
      await page.mouse.move(users.x + 40, users.y + 12);
      await page.mouse.down();
      await page.mouse.move(canvasRight - 120, middleY, { steps: 10 });
      // Away from the edge the view stays where it is.
      expect(await viewStepsPerFrame(page, referenceTableId)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
      // The same step just inside the band and right at the edge.
      await page.mouse.move(canvasRight - 38, middleY);
      expectEdgeScrollSteps(await viewStepsPerFrame(page, referenceTableId), -14);
      await page.mouse.move(canvasRight - 2, middleY);
      expectEdgeScrollSteps(await viewStepsPerFrame(page, referenceTableId), -14);
      // Held there for two seconds the view goes far past where the table was saved.
      await waitFrames(page, 120);
      // Out of the band it stops, with the table still under the pointer.
      const heldX = canvasRight - 60;
      await page.mouse.move(heldX, middleY);
      expect(await viewStepsPerFrame(page, "users")).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
      const held = await boxOf(header(page, "users"));
      expect(held.x).toBeLessThan(heldX);
      expect(held.x + held.width).toBeGreaterThan(heldX);
      expect(Math.abs(held.y + 12 - middleY)).toBeLessThan(13);
      await page.mouse.up();
      await expect
        .poll(async () => {
          const dropped = await boxOf(header(page, "users"));
          return dropped.x < heldX && dropped.x + dropped.width > heldX;
        })
        .toBe(true);
    });

    for (const drag of edgeScrollDrags) {
      test(`CV-01.4 dragging ${drag.name} to the view's edge scrolls it 14 px a frame (${side})`, async ({
        page,
      }) => {
        await openSample(page, side);
        const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
        const heldX = canvasBox.x + canvasBox.width - 20;
        const middleY = canvasBox.y + canvasBox.height / 2;
        await drag.press(page);
        // The view scrolls the preview's step every frame at the right edge, then at the bottom,
        // read from the products table (not dragged, at the bottom right, so it stays in view).
        await page.mouse.move(heldX, middleY, { steps: 10 });
        expectEdgeScrollSteps(await viewStepsPerFrame(page, "products"), -14);
        await page.mouse.move(
          canvasBox.x + canvasBox.width / 2,
          canvasBox.y + canvasBox.height - 20,
          {
            steps: 4,
          },
        );
        expectEdgeScrollSteps(await viewStepsPerFrame(page, "products", "y"), -14);
        // Back at the right edge for a second, so the view goes past where it was saved; what is
        // dragged keeps up with the pointer.
        await page.mouse.move(heldX, middleY, { steps: 4 });
        await waitFrames(page, 60);
        if (drag.follower) {
          const { locator, isResized } = drag.follower(page);
          const box = await boxOf(locator);
          if (isResized) {
            // The resized right edge is at the pointer, give or take a grid step.
            expect(Math.abs(box.x + box.width - heldX)).toBeLessThanOrEqual(24);
          } else {
            expect(box.x).toBeLessThan(heldX);
            expect(box.x + box.width).toBeGreaterThan(heldX);
          }
        }
        await page.mouse.up();
        if (drag.holdsShift) {
          await page.keyboard.up("Shift");
        }
      });
    }

    test(`SE-11.1 arrow keys nudge the selection; a quick run is one undo step whose message offers Redo (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      const before = await boxOf(card(page, "users"));
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Shift+ArrowDown");
      await expect
        .poll(async () => (await boxOf(card(page, "users"))).x - before.x)
        .toBeGreaterThan(5);
      const after = await boxOf(card(page, "users"));
      expect(after.y - before.y).toBeGreaterThan(10);
      await page.keyboard.press("ControlOrMeta+z");
      await expect
        .poll(async () => JSON.stringify(await boxOf(card(page, "users"))))
        .toBe(JSON.stringify(before));
      const notifications = page.getByRole("region", { name: /^Notifications/ });
      await expect(notifications.getByText("Undone: Table users moved")).toBeVisible();
      await notifications.getByRole("button", { name: "Redo" }).click();
      await expect
        .poll(async () => JSON.stringify(await boxOf(card(page, "users"))))
        .toBe(JSON.stringify(after));
    });

    test(`SE-08.2 Shift+2 zooms to the selected table (${side})`, async ({ page }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await page.keyboard.press("Shift+Digit2");
      await expect(card(page, "users")).toBeInViewport();
      await expect(page.getByText("100%").first()).toBeVisible();
    });

    test(`NV-11.1 Help > Keyboard shortcuts and Ctrl/Cmd+/ open the shortcuts sheet (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.keyboard.press("ControlOrMeta+/");
      const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
      await expect(sheet).toBeVisible();
      await expect(sheet.getByRole("region", { name: "Selection" })).toContainText(
        "Select every table",
      );
      for (const action of ["Focus on the selection", "Fullscreen"]) {
        await expect(sheet.getByRole("region", { name: "Canvas" })).toContainText(action);
      }
      await expect(sheet.getByRole("region", { name: "File and help" })).toContainText(
        /Command palette.*New diagram.*Open a file.*Import.*Export.*Save.*Save as.*Diagram settings/,
      );
      await page.keyboard.press("Escape");
      await expect(sheet).toHaveCount(0);
      await page.getByRole("button", { name: "Help", exact: true }).click();
      await page.getByRole("menuitem", { name: /^Keyboard shortcuts/ }).click();
      await expect(sheet).toBeVisible();
    });

    test(`CV-11.1 the toolbar's Table and Note add in the middle of the view, and Group groups the selected tables (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const toolbar = page.getByRole("toolbar", { name: "Canvas tools" });
      const notesBefore = await page.locator("[data-note-node]").count();
      await toolbar.getByRole("button", { name: "Note" }).click();
      await expect(page.locator("[data-note-node]")).toHaveCount(notesBefore + 1);
      // The preview opens a new note for writing; Escape leaves the text field first.
      await page.keyboard.press("Escape");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(page.locator("[data-note-node]")).toHaveCount(notesBefore);

      await clickHeader(page, "users");
      await clickHeader(page, "orders", ["Shift"]);
      await toolbar.getByRole("button", { name: "Group" }).click();
      await expect(page.locator("[data-group-region]").filter({ hasText: "Group 7" })).toHaveCount(
        1,
      );

      await page.keyboard.press("Escape");
      await toolbar.getByRole("button", { name: "Table", exact: true }).click();
      await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
    });

    test(`TB-01.3 double-clicking empty canvas adds a table there, ready to name; a group header does not (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const spot = await emptyCanvasPoint(page);
      // A table that stays put, to follow the view if opening the Tables list moves it.
      const usersBefore = await boxOf(card(page, "users"));
      const canvasCards = page
        .getByRole("region", { name: "Diagram canvas" })
        .locator("[data-table-node]");
      const cardIds = () =>
        canvasCards.evaluateAll((cards) =>
          cards.map((card) => card.getAttribute("data-table-node")),
        );
      const idsBefore = await cardIds();
      await page.mouse.dblclick(spot.x, spot.y);
      await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
      // Selected, with its name ready to type in the Tables list.
      const addedId = (await cardIds()).find((tableId) => !idsBefore.includes(tableId))!;
      const added = canvasCards.and(page.locator(`[data-table-node="${addedId}"]`));
      await expect(added).toHaveClass(/ring-2/);
      await expect(page.getByRole("tab", { name: "Tables" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(page.locator("input:focus")).toHaveCount(1);
      // Its top left corner 120 left of and 20 above the pointer in diagram units, snapped to
      // the grid (24): the preview opens fitted to the view, the real canvas at 100% (users is
      // 240 wide).
      const zoom = usersBefore.width / 240;
      const box = await boxOf(added);
      const usersAfter = await boxOf(card(page, "users"));
      const viewShift = { x: usersAfter.x - usersBefore.x, y: usersAfter.y - usersBefore.y };
      expect(Math.abs(box.x - viewShift.x - (spot.x - 120 * zoom))).toBeLessThanOrEqual(
        12 * zoom + 1,
      );
      expect(Math.abs(box.y - viewShift.y - (spot.y - 20 * zoom))).toBeLessThanOrEqual(
        12 * zoom + 1,
      );
      // A group's header keeps its own double-click (renaming, with the groups slice).
      await page.keyboard.press("Escape");
      const groupHeader = await boxOf(page.locator('[data-group-header="accounts"]'));
      await page.mouse.dblclick(groupHeader.x + groupHeader.width - 20, groupHeader.y + 10);
      await page.keyboard.press("Escape");
      await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
    });

    test(`NV-02.4 double-clicking a column opens it in the Tables list with its name ready to edit (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await card(page, "users").locator('[data-column-row="users.email"]').dblclick();
      await expect(page.getByRole("tab", { name: "Tables" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      const nameField = page.locator('[data-column-name="users.email"]');
      await expect(nameField).toBeFocused();
      await expect(nameField).toHaveValue("email");
      expect(
        await nameField.evaluate((field) => {
          const input = field as HTMLInputElement;
          return [input.selectionStart, input.selectionEnd];
        }),
      ).toEqual([0, "email".length]);
      // Double-clicking a table elsewhere opens the table only (NV-02.3).
      await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);
    });

    test(`CO-04.2 on PostgreSQL the attributes toggle opens the row with the default and Identity, lit with a tooltip while the column has any, one undo step each (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await card(page, "orders").locator('[data-column-row="orders.total_cents"]').dblclick();
      const toggle = page.locator('[data-column-attributes-toggle="orders.total_cents"]');
      await expect(toggle).toHaveAttribute("title", "Attributes");
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      const attributesRow = page.getByRole("group", { name: "Attributes of total_cents" });
      await expect(attributesRow).toBeVisible();
      const identity = attributesRow.getByRole("checkbox", { name: "Identity (auto increment)" });
      await expect(identity).not.toBeChecked();
      await expect(attributesRow.getByRole("checkbox", { name: "Unsigned" })).toHaveCount(0);

      const defaultField = attributesRow.getByRole("textbox", { name: "Default" });
      await expect(defaultField).toHaveValue("");
      await defaultField.fill("0");
      await defaultField.press("Enter");
      await expect(toggle).toHaveAttribute("title", "Attributes: default 0");
      await expect(toggle).toHaveClass(/text-blueprint!/);
      await identity.check();
      await expect(toggle).toHaveAttribute("title", "Attributes: default 0, auto increment");

      // Each change is one undo step.
      await page.locator("body").press("ControlOrMeta+z");
      await expect(toggle).toHaveAttribute("title", "Attributes: default 0");
      await expect(identity).not.toBeChecked();
      await page.locator("body").press("ControlOrMeta+z");
      await expect(toggle).toHaveAttribute("title", "Attributes");
      await expect(defaultField).toHaveValue("");
      await expect(toggle).not.toHaveClass(/text-blueprint!/);

      // The toggle and the row's close button close it.
      await toggle.click();
      await expect(attributesRow).toBeHidden();
      await toggle.click();
      await attributesRow.getByRole("button", { name: "Close the attributes" }).click();
      await expect(attributesRow).toBeHidden();
    });

    test(`CO-04.2 on MySQL the attributes row offers auto increment and unsigned for a number type, and the tooltip lists them (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      await card(page, "users").locator('[data-column-row="users.id"]').dblclick();
      const toggle = page.locator('[data-column-attributes-toggle="users.id"]');
      await expect(toggle).toHaveAttribute("title", "Attributes: auto increment, unsigned");
      await expect(toggle).toHaveClass(/text-blueprint!/);
      await toggle.click();
      const attributesRow = page.getByRole("group", { name: "Attributes of id" });
      const autoIncrement = attributesRow.getByRole("checkbox", { name: "Auto increment" });
      const unsigned = attributesRow.getByRole("checkbox", { name: "Unsigned" });
      await expect(autoIncrement).toBeChecked();
      await expect(unsigned).toBeChecked();
      await unsigned.uncheck();
      await expect(toggle).toHaveAttribute("title", "Attributes: auto increment");
      await page.locator("body").press("ControlOrMeta+z");
      await expect(unsigned).toBeChecked();
      await expect(toggle).toHaveAttribute("title", "Attributes: auto increment, unsigned");

      // A default shows in its field and the tooltip; a text type is never unsigned.
      const createdAtToggle = page.locator('[data-column-attributes-toggle="users.created_at"]');
      await expect(createdAtToggle).toHaveAttribute(
        "title",
        "Attributes: default CURRENT_TIMESTAMP",
      );
      const emailToggle = page.locator('[data-column-attributes-toggle="users.email"]');
      await expect(emailToggle).toHaveAttribute("title", "Attributes");
      await emailToggle.click();
      const emailRow = page.getByRole("group", { name: "Attributes of email" });
      await expect(emailRow.getByRole("textbox", { name: "Default" })).toHaveValue("");
      await expect(emailRow.getByRole("checkbox", { name: "Unsigned" })).toHaveCount(0);
    });

    test(`RL-12.1 a selected line shows a handle on each segment and corner, the same size on screen at every zoom, none on segments shorter than 36 px (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      // A line with a long vertical run, its end runs 30 long, between payments and orders.
      const relationshipId = "payments.order_id->orders.id";
      // The whole diagram in view, so the line is clear of the real page's Issues panel.
      await page.keyboard.press("Shift+1");
      await waitUntilStill(card(page, "users"));
      // Bent down along its vertical run, so the grip leaves that run's middle and its pill
      // shows; the drag selects the line.
      const bendStart = await linePoint(page, relationshipId);
      await page.mouse.move(bendStart.x, bendStart.y);
      await page.mouse.down();
      await page.mouse.move(bendStart.x, bendStart.y + 40, { steps: 8 });
      await page.mouse.up();
      const segmentHandles = page.locator("[data-line-segment]");
      const cornerHandles = page.locator("[data-line-corner]");
      await expect(cornerHandles.first()).toBeVisible();
      const grip = page.getByTitle("Drag to bend the line any way, double-click to reset it");
      const centerOf = (box: { x: number; y: number; width: number; height: number }) => ({
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
      });
      const distance = (first: Point, second: Point) =>
        Math.hypot(first.x - second.x, first.y - second.y);
      let shortSegmentCount = 0;
      let checkedPillCount = 0;
      const zooms: number[] = [];
      // Fitted, then two steps further out.
      for (const presses of [0, 2]) {
        for (let press = 0; press < presses; press += 1) {
          await page.keyboard.press("-");
        }
        await waitUntilStill(card(page, "users"));
        zooms.push((await boxOf(card(page, "users"))).width / 240);
        await expect(cornerHandles.first()).toBeVisible();
        const corners = await lineCornersOnScreen(page, relationshipId);
        const gripCenter = centerOf(await boxOf(grip));
        const isUnderGrip = (point: Point) => distance(point, gripCenter) < 16;
        const segmentBoxes = await segmentHandles.evaluateAll((handles) =>
          handles.map((handle) => ({
            orientation: handle.getAttribute("data-line-segment"),
            box: handle.getBoundingClientRect().toJSON() as {
              x: number;
              y: number;
              width: number;
              height: number;
            },
          })),
        );
        const cornerBoxes = await cornerHandles.evaluateAll((handles) =>
          handles.map(
            (handle) =>
              handle.getBoundingClientRect().toJSON() as {
                x: number;
                y: number;
                width: number;
                height: number;
              },
          ),
        );
        // A dot on every corner (but the one under an automatic line's grip), 8 px on screen.
        const handledCorners = corners.slice(1, -1).filter((corner) => !isUnderGrip(corner));
        expect(cornerBoxes).toHaveLength(handledCorners.length);
        for (const corner of handledCorners) {
          const dot = cornerBoxes.find((box) => distance(centerOf(box), corner) < 1.5);
          expect(dot, `a dot on the corner at ${corner.x}, ${corner.y}`).toBeDefined();
          expect(dot!.width).toBeCloseTo(8, 0);
          expect(dot!.height).toBeCloseTo(8, 0);
        }
        // A pill on every segment 36 px or longer on screen, 16 by 6 px across it; none on a
        // shorter one.
        let handledSegmentCount = 0;
        for (let index = 1; index < corners.length; index += 1) {
          const start = corners[index - 1]!;
          const end = corners[index]!;
          const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
          const isHorizontal = Math.abs(start.y - end.y) < 0.5;
          const pill = segmentBoxes.find(({ box }) => distance(centerOf(box), middle) < 1.5);
          if (distance(start, end) < 36) {
            shortSegmentCount += 1;
            expect(
              pill,
              `no pill on the short segment by ${middle.x}, ${middle.y}`,
            ).toBeUndefined();
          } else if (!isUnderGrip(middle)) {
            handledSegmentCount += 1;
            checkedPillCount += 1;
            expect(pill, `a pill on the segment by ${middle.x}, ${middle.y}`).toBeDefined();
            expect(pill!.orientation).toBe(isHorizontal ? "horizontal" : "vertical");
            expect(pill!.box.width).toBeCloseTo(isHorizontal ? 16 : 6, 0);
            expect(pill!.box.height).toBeCloseTo(isHorizontal ? 6 : 16, 0);
          }
        }
        expect(segmentBoxes).toHaveLength(handledSegmentCount);
      }
      expect(zooms[1]!).toBeLessThan(zooms[0]! * 0.9);
      expect(shortSegmentCount, "a segment short on screen").toBeGreaterThan(0);
      expect(checkedPillCount, "a segment long enough for a pill").toBeGreaterThan(0);
    });

    test(`RL-12.2 dragging a corner handle moves both of its segments, keeping right angles, as one undo step (${side})`, async ({
      page,
    }) => {
      const { id: relationshipId, zoom } = await selectSteppedLine(page, side);
      const originalPath = await lineHitPath(page, relationshipId).getAttribute("d");
      const before = await lineCornersOnScreen(page, relationshipId);
      // The corner where the run between the vertical runs turns up to orders.
      const corner = await handleAt(page, "[data-line-corner]", before[3]!);
      const distance = { x: -40, y: 40 };
      await dragBy(page, corner, distance);
      const grid = 12 * zoom;
      await expect
        .poll(async () => (await lineCornersOnScreen(page, relationshipId))[3]!.y - before[3]!.y)
        .toBeGreaterThan(distance.y - grid);
      const after = await lineCornersOnScreen(page, relationshipId);
      expect(after).toHaveLength(6);
      expectRightAngles(after);
      // The corner went to the pointer, give or take a grid step, and took its horizontal run
      // (the corner before it) and its vertical run (the corner after it) along.
      expect(Math.abs(after[3]!.x - (before[3]!.x + distance.x))).toBeLessThanOrEqual(grid);
      expect(Math.abs(after[3]!.y - (before[3]!.y + distance.y))).toBeLessThanOrEqual(grid);
      expect(after[2]!.y).toBeCloseTo(after[3]!.y, 1);
      expect(after[4]!.x).toBeCloseTo(after[3]!.x, 1);
      // The rest of the line stays where it was.
      for (const index of [0, 1, 5]) {
        expect(after[index]!.x).toBeCloseTo(before[index]!.x, 1);
        expect(after[index]!.y).toBeCloseTo(before[index]!.y, 1);
      }
      // The line is shaped by hand now: no grip, a dot on every corner.
      await expect(page.locator("[data-line-corner]")).toHaveCount(4);
      await expect(
        page.getByTitle("Drag to bend the line any way, double-click to reset it"),
      ).toHaveCount(0);
      // Dragging the line itself leaves a hand-shaped line as it is (and adds no undo step).
      const shapedPath = await lineHitPath(page, relationshipId).getAttribute("d");
      await dragBy(page, await exposedLinePoint(page, relationshipId), { x: 0, y: 30 });
      await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", shapedPath!);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", originalPath!);
    });

    test(`RL-12.2 dragging a segment handle slides it sideways, runs that line up merge when the drag ends, one undo step per drag (${side})`, async ({
      page,
    }) => {
      const { id: relationshipId, zoom } = await selectSteppedLine(page, side);
      const grid = 12 * zoom;
      const originalPath = await lineHitPath(page, relationshipId).getAttribute("d");
      const original = await lineCornersOnScreen(page, relationshipId);
      // The run between the two vertical runs slides up; across it, the pointer is ignored.
      const middleRun = await handleAt(page, '[data-line-segment="horizontal"]', {
        x: (original[2]!.x + original[3]!.x) / 2,
        y: original[2]!.y,
      });
      await dragBy(page, middleRun, { x: 30, y: -50 });
      await expect
        .poll(async () => original[2]!.y - (await lineCornersOnScreen(page, relationshipId))[2]!.y)
        .toBeGreaterThan(50 - grid);
      const slid = await lineCornersOnScreen(page, relationshipId);
      expect(slid).toHaveLength(6);
      expectRightAngles(slid);
      expect(Math.abs(slid[2]!.y - (original[2]!.y - 50))).toBeLessThanOrEqual(grid);
      expect(slid[3]!.y).toBeCloseTo(slid[2]!.y, 1);
      for (const [index, point] of slid.entries()) {
        expect(point.x, `corner ${index} keeps its x`).toBeCloseTo(original[index]!.x, 1);
      }
      const slidPath = await lineHitPath(page, relationshipId).getAttribute("d");
      // The vertical run into orders slides left onto the grid.
      const innerRun = await handleAt(page, '[data-line-segment="vertical"]', {
        x: slid[3]!.x,
        y: (slid[3]!.y + slid[4]!.y) / 2,
      });
      await dragBy(page, innerRun, { x: -20, y: 10 });
      await expect
        .poll(async () => slid[3]!.x - (await lineCornersOnScreen(page, relationshipId))[3]!.x)
        .toBeGreaterThan(20 - grid);
      const moved = await lineCornersOnScreen(page, relationshipId);
      expect(moved).toHaveLength(6);
      expectRightAngles(moved);
      const movedPath = await lineHitPath(page, relationshipId).getAttribute("d");
      // The first vertical run dragged onto it: the two line up and the run between them goes.
      const firstRun = await handleAt(page, '[data-line-segment="vertical"]', {
        x: moved[1]!.x,
        y: (moved[1]!.y + moved[2]!.y) / 2,
      });
      await dragBy(page, firstRun, { x: moved[3]!.x - firstRun.x, y: 0 });
      await expect
        .poll(async () => (await lineCornersOnScreen(page, relationshipId)).length)
        .toBe(4);
      const merged = await lineCornersOnScreen(page, relationshipId);
      expectRightAngles(merged);
      expect(merged[1]!.x).toBeCloseTo(moved[3]!.x, 0);
      expect(merged[1]!.y).toBeCloseTo(moved[0]!.y, 1);
      await expect(page.locator("[data-line-corner]")).toHaveCount(2);
      // Each drag was one undo step.
      await page.keyboard.press("ControlOrMeta+z");
      await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", movedPath!);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", slidPath!);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", originalPath!);
    });

    test(`RL-12.3 dragging the run on a column row, or its corner, adds a step just past the table (${side})`, async ({
      page,
    }) => {
      const { id: relationshipId, zoom } = await selectSteppedLine(page, side);
      const grid = 12 * zoom;
      const stub = 20 * zoom;
      const originalPath = await lineHitPath(page, relationshipId).getAttribute("d");
      const original = await lineCornersOnScreen(page, relationshipId);
      const start = original[0]!;
      // The line leaves shipments' left side.
      expect(original[1]!.x).toBeLessThan(start.x);
      /** The line still leaves the row sideways, then steps just past the table. */
      const expectStepPastTable = (points: Point[]) => {
        expectRightAngles(points);
        expect(points[0]!.x).toBeCloseTo(start.x, 1);
        expect(points[0]!.y).toBeCloseTo(start.y, 1);
        expect(points[1]!.y).toBeCloseTo(start.y, 1);
        // 20 canvas units out, give or take the zoom read from a table's width.
        expect(Math.abs(points[1]!.x - (start.x - stub))).toBeLessThan(2);
        expect(points[2]!.x).toBeCloseTo(points[1]!.x, 1);
      };

      // The corner on the row: its vertical run goes to the pointer and a step is added.
      const rowCorner = await handleAt(page, "[data-line-corner]", original[1]!);
      await dragBy(page, rowCorner, { x: -20, y: -40 });
      await expect
        .poll(async () => (await lineCornersOnScreen(page, relationshipId)).length)
        .toBe(8);
      const fromCorner = await lineCornersOnScreen(page, relationshipId);
      expectStepPastTable(fromCorner);
      expect(Math.abs(fromCorner[2]!.y - (start.y - 40))).toBeLessThanOrEqual(grid);
      expect(Math.abs(fromCorner[3]!.x - (original[1]!.x - 20))).toBeLessThanOrEqual(grid);
      expect(fromCorner[3]!.y).toBeCloseTo(fromCorner[2]!.y, 1);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", originalPath!);

      // The first vertical run slides left, so the run on the row is long enough for a handle.
      const firstRun = await handleAt(page, '[data-line-segment="vertical"]', {
        x: original[1]!.x,
        y: (original[1]!.y + original[2]!.y) / 2,
      });
      await dragBy(page, firstRun, { x: -60, y: 0 });
      await expect
        .poll(async () => original[1]!.x - (await lineCornersOnScreen(page, relationshipId))[1]!.x)
        .toBeGreaterThan(60 - grid);
      const longer = await lineCornersOnScreen(page, relationshipId);
      // The run on the row moves down: it stays on the row and a step is added past the table.
      const rowRun = await handleAt(page, '[data-line-segment="horizontal"]', {
        x: (longer[0]!.x + longer[1]!.x) / 2,
        y: start.y,
      });
      await dragBy(page, rowRun, { x: 10, y: 40 });
      await expect
        .poll(async () => (await lineCornersOnScreen(page, relationshipId)).length)
        .toBe(8);
      const fromRun = await lineCornersOnScreen(page, relationshipId);
      expectStepPastTable(fromRun);
      expect(Math.abs(fromRun[2]!.y - (start.y + 40))).toBeLessThanOrEqual(grid);
      expect(fromRun[3]!.y).toBeCloseTo(fromRun[2]!.y, 1);
      expect(fromRun[3]!.x).toBeCloseTo(longer[1]!.x, 1);
    });

    test(`RL-12.4 a hand-shaped line follows its tables: the runs on the column rows move with the rows, the others stay (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      // Shaped by hand in the sample: it leaves shipments' left side, runs at x 300 and 640.
      const relationshipId = "shipments.order_id->orders.id";
      await page.keyboard.press("Shift+1");
      await waitUntilStill(card(page, "users"));
      const originalPath = await lineHitPath(page, relationshipId).getAttribute("d");
      const before = await lineCornersOnScreen(page, relationshipId);
      expect(before).toHaveLength(6);
      /** Drags a table by its header and returns how far it moved on screen. */
      const moveTable = async (tableId: string, distance: Point): Promise<Point> => {
        const start = await boxOf(card(page, tableId));
        const headerBox = await boxOf(header(page, tableId));
        await dragBy(page, { x: headerBox.x + 40, y: headerBox.y + 12 }, distance);
        await expect.poll(async () => (await boxOf(card(page, tableId))).y).not.toBe(start.y);
        await waitUntilStill(card(page, tableId));
        const end = await boxOf(card(page, tableId));
        return { x: end.x - start.x, y: end.y - start.y };
      };
      const expectAt = (point: Point, expected: Point, name: string) => {
        expect(Math.abs(point.x - expected.x), `${name} x`).toBeLessThan(1);
        expect(Math.abs(point.y - expected.y), `${name} y`).toBeLessThan(1);
      };

      // shipments moves right and down: the run on its row goes with the row, from its new left
      // side to the first vertical run, which stays; the rest of the line stays.
      const shipmentsMove = await moveTable("shipments", { x: 30, y: 30 });
      expect(shipmentsMove.x).toBeGreaterThan(0);
      expect(shipmentsMove.y).toBeGreaterThan(0);
      const afterShipments = await lineCornersOnScreen(page, relationshipId);
      expect(afterShipments).toHaveLength(6);
      expectRightAngles(afterShipments);
      expectAt(
        afterShipments[0]!,
        { x: before[0]!.x + shipmentsMove.x, y: before[0]!.y + shipmentsMove.y },
        "the start",
      );
      expectAt(
        afterShipments[1]!,
        { x: before[1]!.x, y: before[1]!.y + shipmentsMove.y },
        "the corner on shipments' row",
      );
      for (const index of [2, 3, 4, 5]) {
        expectAt(afterShipments[index]!, before[index]!, `point ${index}`);
      }

      // orders moves down: the run on its row goes with it, the second vertical run stays.
      const ordersMove = await moveTable("orders", { x: 0, y: 30 });
      expect(ordersMove.y).toBeGreaterThan(0);
      const afterOrders = await lineCornersOnScreen(page, relationshipId);
      expect(afterOrders).toHaveLength(6);
      expectRightAngles(afterOrders);
      for (const index of [0, 1, 2, 3]) {
        expectAt(afterOrders[index]!, afterShipments[index]!, `point ${index}`);
      }
      expectAt(
        afterOrders[4]!,
        { x: before[4]!.x, y: before[4]!.y + ordersMove.y },
        "the corner on orders' row",
      );
      expectAt(
        afterOrders[5]!,
        { x: before[5]!.x + ordersMove.x, y: before[5]!.y + ordersMove.y },
        "the end",
      );

      // The line is still shaped by hand, and undoing both moves draws it as it was.
      await page.keyboard.press("ControlOrMeta+z");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", originalPath!);
    });

    test(`RL-12.6 Reset line in the popup, the line's context menu or a double-click puts a hand-shaped line back on its automatic route (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const relationshipId = "shipments.order_id->orders.id";
      await page.keyboard.press("Shift+1");
      await waitUntilStill(card(page, "users"));
      const shapedPath = (await lineHitPath(page, relationshipId).getAttribute("d"))!;
      const grip = page.getByTitle("Drag to bend the line any way, double-click to reset it");
      const menu = page.locator("[data-canvas-context-menu]");
      /** One undo puts the hand-shaped line back. */
      const undoReset = async () => {
        await page.keyboard.press("Escape");
        await page.keyboard.press("ControlOrMeta+z");
        await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", shapedPath);
      };

      // The popup: a hand-shaped line offers Reset line, which leaves an automatic line with
      // its grip and no Reset line.
      const selectSpot = await exposedLinePoint(page, relationshipId);
      await page.mouse.click(selectSpot.x, selectSpot.y);
      await expect(grip).toHaveCount(0);
      await page.getByRole("button", { name: "Options", exact: true }).click();
      await page.getByRole("button", { name: "Reset line" }).click();
      await expect(lineHitPath(page, relationshipId)).not.toHaveAttribute("d", shapedPath);
      const automaticPath = (await lineHitPath(page, relationshipId).getAttribute("d"))!;
      await expect(grip).toBeVisible();
      await expect(page.getByRole("button", { name: "Reset line" })).toHaveCount(0);
      await undoReset();

      // The line's context menu; an automatic line's menu has no Reset line.
      const menuSpot = await exposedLinePoint(page, relationshipId);
      await page.mouse.click(menuSpot.x, menuSpot.y, { button: "right" });
      await menu.getByRole("menuitem", { name: /^Reset line/ }).click();
      await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", automaticPath);
      const automaticSpot = await exposedLinePoint(page, relationshipId);
      await page.mouse.click(automaticSpot.x, automaticSpot.y, { button: "right" });
      await expect(menu.getByRole("menuitem", { name: /^Reverse/ })).toBeVisible();
      await expect(menu.getByRole("menuitem", { name: /^Reset line/ })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await undoReset();

      // A double-click on the line: a point its handles do not cover once the first click
      // selects it.
      await page.mouse.click(selectSpot.x, selectSpot.y);
      await expect(page.locator("[data-line-corner]").first()).toBeVisible();
      const onLine = await exposedLinePoint(page, relationshipId);
      await page.keyboard.press("Escape");
      await page.mouse.dblclick(onLine.x, onLine.y);
      await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", automaticPath);
      await undoReset();
    });

    test(`RL-12.5 Tidy line in the popup or the line's context menu redraws a hand-shaped line with more than 2 corners with the fewest corners that cross no table, as one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      // Shaped by hand in the sample with 4 corners.
      const relationshipId = "shipments.order_id->orders.id";
      await page.keyboard.press("Shift+1");
      await waitUntilStill(card(page, "users"));
      const shapedPath = (await lineHitPath(page, relationshipId).getAttribute("d"))!;
      const shapedCorners = await lineCornersOnScreen(page, relationshipId);
      expect(shapedCorners).toHaveLength(6);
      const grip = page.getByTitle("Drag to bend the line any way, double-click to reset it");
      const tidyButton = page.getByRole("button", { name: "Tidy line" });
      const menu = page.locator("[data-canvas-context-menu]");
      /** The tidied line: fewer corners, right angles, across no table, still shaped by hand. */
      const expectTidied = async (): Promise<string> => {
        await expect(lineHitPath(page, relationshipId)).not.toHaveAttribute("d", shapedPath);
        const corners = await lineCornersOnScreen(page, relationshipId);
        expect(corners.length - 2).toBeLessThanOrEqual(2);
        expectRightAngles(corners);
        const tableBoxes = await page
          .locator("[data-table-node]")
          .evaluateAll((tables) =>
            tables.map((table) => table.getBoundingClientRect().toJSON() as DOMRect),
          );
        for (let index = 1; index < corners.length; index += 1) {
          const start = corners[index - 1]!;
          const end = corners[index]!;
          for (const box of tableBoxes) {
            // A run crosses a table when it passes through its inside (touching an edge is fine).
            const crosses =
              Math.max(start.x, end.x) > box.x + 1 &&
              Math.min(start.x, end.x) < box.x + box.width - 1 &&
              Math.max(start.y, end.y) > box.y + 1 &&
              Math.min(start.y, end.y) < box.y + box.height - 1;
            expect(crosses, `the run from ${start.x}, ${start.y} to ${end.x}, ${end.y}`).toBe(
              false,
            );
          }
        }
        await expect(grip).toHaveCount(0);
        return (await lineHitPath(page, relationshipId).getAttribute("d"))!;
      };
      /** One undo puts the hand-shaped line back. */
      const undoTidy = async () => {
        await page.keyboard.press("Escape");
        await page.keyboard.press("ControlOrMeta+z");
        await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", shapedPath);
      };

      // The popup offers Tidy line on the line with 4 corners; the tidied line has 2 or fewer,
      // so it offers it no more.
      const selectSpot = await exposedLinePoint(page, relationshipId);
      await page.mouse.click(selectSpot.x, selectSpot.y);
      await page.getByRole("button", { name: "Options", exact: true }).click();
      await tidyButton.click();
      const tidiedPath = await expectTidied();
      await expect(page.getByRole("button", { name: "Reset line" })).toBeVisible();
      await expect(tidyButton).toHaveCount(0);
      await undoTidy();

      // The line's context menu does the same.
      const menuSpot = await exposedLinePoint(page, relationshipId);
      await page.mouse.click(menuSpot.x, menuSpot.y, { button: "right" });
      await menu.getByRole("menuitem", { name: /^Tidy line/ }).click();
      await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", tidiedPath);
      await expectTidied();
      await undoTidy();

      // An automatic line offers no Tidy line in either place.
      await page.mouse.click(selectSpot.x, selectSpot.y);
      await page.getByRole("button", { name: "Reset line" }).click();
      await expect(grip).toBeVisible();
      await expect(tidyButton).toHaveCount(0);
      const automaticSpot = await exposedLinePoint(page, relationshipId);
      await page.mouse.click(automaticSpot.x, automaticSpot.y, { button: "right" });
      await expect(menu.getByRole("menuitem", { name: /^Reverse/ })).toBeVisible();
      await expect(menu.getByRole("menuitem", { name: /^Tidy line/ })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
    });

    test(`SE-05.4 a line's menu offers Tidy line, Reset line, Reverse the flow, Zoom to it and Delete with their shortcuts, and works by keyboard (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.keyboard.press("Shift+1");
      await waitUntilStill(card(page, "users"));
      const menu = page.locator("[data-canvas-context-menu]");
      const itemsOf = async (relationshipId: string) => {
        const spot = await exposedLinePoint(page, relationshipId);
        await page.mouse.click(spot.x, spot.y, { button: "right" });
        await expect(menu).toBeVisible();
        return menu.getByRole("menuitem").allInnerTexts();
      };
      const closeMenu = async () => {
        await page.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);
        await page.keyboard.press("Escape");
      };
      const label = (text: string) => text.split("\n")[0]!.trim();

      // An automatic line: no Tidy line or Reset line.
      const automaticItems = await itemsOf("payments.order_id->orders.id");
      expect(automaticItems.map(label)).toEqual(["Reverse the flow", "Zoom to it", "Delete"]);
      await closeMenu();

      // A hand-shaped line: every item, Zoom to it and Delete with their shortcuts.
      const relationshipId = "shipments.order_id->orders.id";
      const shapedPath = (await lineHitPath(page, relationshipId).getAttribute("d"))!;
      const shapedItems = await itemsOf(relationshipId);
      expect(shapedItems.map(label)).toEqual([
        "Tidy line",
        "Reset line",
        "Reverse the flow",
        "Zoom to it",
        "Delete",
      ]);
      await expect(menu.getByRole("menuitem", { name: /^Zoom to it/ })).toContainText(/Shift\+2$/);
      await expect(menu.getByRole("menuitem", { name: /^Delete/ })).toContainText(/Delete$/);
      // By keyboard: the arrow key reaches Tidy line first, Enter runs it.
      await page.keyboard.press("ArrowDown");
      await expect(menu.getByRole("menuitem", { name: /^Tidy line/ })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(menu).toHaveCount(0);
      await expect(lineHitPath(page, relationshipId)).not.toHaveAttribute("d", shapedPath);
      await page.keyboard.press("Escape");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(lineHitPath(page, relationshipId)).toHaveAttribute("d", shapedPath);
    });

    test(`RL-09.2 double-clicking a bent line, or its grip, puts it back on its automatic route (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const relationshipId = "orders.user_id->users.id";
      const route = async () =>
        ((await lineHitPath(page, relationshipId).getAttribute("d")) ?? "")
          .match(/-?\d+(\.\d+)?/g)
          ?.map(Number) ?? [];
      const automatic = await route();
      const isAutomatic = async () => {
        const now = await route();
        return (
          now.length === automatic.length &&
          now.every((value, position) => Math.abs(value - automatic[position]!) <= 2)
        );
      };
      const bend = async () => {
        const start = await linePoint(page, relationshipId);
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await page.mouse.move(start.x, start.y + 96, { steps: 8 });
        await page.mouse.up();
        await expect.poll(isAutomatic).toBe(false);
      };
      // The line: a point its handles do not cover once the double-click's first click selects
      // it (a selected line's segment handles come with hand-shaped lines, RL-12).
      await bend();
      const selectSpot = await exposedLinePoint(page, relationshipId);
      await page.mouse.click(selectSpot.x, selectSpot.y);
      const onLine = await exposedLinePoint(page, relationshipId);
      await page.keyboard.press("Escape");
      await page.mouse.dblclick(onLine.x, onLine.y);
      await expect.poll(isAutomatic).toBe(true);
      // Its grip, shown while the line is selected.
      await bend();
      const gripSpot = await exposedLinePoint(page, relationshipId);
      await page.mouse.click(gripSpot.x, gripSpot.y);
      const grip = page.getByTitle("Drag to bend the line any way, double-click to reset it");
      await expect(grip).toBeVisible();
      const gripBox = await boxOf(grip);
      await page.mouse.dblclick(gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2);
      await expect.poll(isAutomatic).toBe(true);
      await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);
    });

    test(`TB-13.1 the header's chevron, the right-click menu and the Inspector collapse a table to its header, one undo step each (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const users = card(page, "users");
      await users.hover();
      await users.locator("[data-collapse-toggle]").click();
      await expect(users.locator("[data-collapsed-count]")).toHaveText("5 cols");
      await expect(users.locator("[data-column-row]")).toHaveCount(0);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(users.locator("[data-collapsed-count]")).toHaveCount(0);

      await users.locator("[data-column-row]").first().click({ button: "right" });
      await page
        .locator("[data-canvas-context-menu]")
        .getByRole("menuitem", { name: "Collapse" })
        .click();
      await expect(users.locator("[data-collapsed-count]")).toHaveText("5 cols");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(users.locator("[data-column-row]")).toHaveCount(5);

      await clickHeader(page, "users");
      await page.getByRole("tab", { name: "Inspector" }).click();
      const collapsedOnCanvas = page.getByRole("checkbox", { name: "Collapsed on the canvas" });
      await collapsedOnCanvas.check();
      await expect(users.locator("[data-collapsed-count]")).toHaveText("5 cols");
      await collapsedOnCanvas.uncheck();
      await expect(users.locator("[data-column-row]")).toHaveCount(5);
      // Each change is its own undo step.
      await page.keyboard.press("ControlOrMeta+z");
      await expect(users.locator("[data-collapsed-count]")).toHaveText("5 cols");
      await expect(collapsedOnCanvas).toBeChecked();
      await page.keyboard.press("ControlOrMeta+z");
      await expect(users.locator("[data-column-row]")).toHaveCount(5);
      await expect(collapsedOnCanvas).not.toBeChecked();
    });

    test(`TB-13.1 the header's chevron shows on hover and when selected, and always on a collapsed table (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const chevron = card(page, "users").locator("[data-collapse-toggle]");
      const away = await emptyCanvasPoint(page);
      await page.mouse.move(away.x, away.y);
      await expect(chevron).toHaveCSS("opacity", "0");
      await card(page, "users").hover();
      await expect(chevron).toHaveCSS("opacity", "1");
      await page.mouse.move(away.x, away.y);
      await expect(chevron).toHaveCSS("opacity", "0");
      await clickHeader(page, "users");
      await page.mouse.move(away.x, away.y);
      await expect(chevron).toHaveCSS("opacity", "1");
      await chevron.click();
      await page.mouse.click(away.x, away.y);
      await expect(card(page, "users")).not.toHaveClass(/ring-2/);
      await expect(chevron).toHaveCSS("opacity", "1");
      await expect(chevron).toHaveAttribute("title", "Expand the table");
    });

    test(`TB-13.1 lines to a collapsed table meet its header (${side})`, async ({ page }) => {
      await openSample(page, side);
      const relationshipId = "orders.user_id->users.id";
      // The line's end at users: the one nearer the users table.
      const endAtUsers = async () => {
        const usersBox = await boxOf(card(page, "users"));
        const ends = [
          await linePoint(page, relationshipId, 0),
          await linePoint(page, relationshipId, 1),
        ];
        const distance = (point: { x: number; y: number }) =>
          Math.hypot(
            Math.max(usersBox.x - point.x, 0, point.x - usersBox.x - usersBox.width),
            Math.max(usersBox.y - point.y, 0, point.y - usersBox.y - usersBox.height),
          );
        return ends.reduce((nearest, end) => (distance(end) < distance(nearest) ? end : nearest));
      };
      const headerBox = await boxOf(header(page, "users"));
      // Expanded: the line meets users at its id row, below the header.
      expect((await endAtUsers()).y).toBeGreaterThan(headerBox.y + headerBox.height);
      await card(page, "users").hover();
      await card(page, "users").locator("[data-collapse-toggle]").click();
      await expect(card(page, "users").locator("[data-collapsed-count]")).toHaveText("5 cols");
      await expect
        .poll(async () => {
          const end = await endAtUsers();
          return end.y >= headerBox.y && end.y <= headerBox.y + headerBox.height;
        })
        .toBe(true);
    });

    /** Locks a table from its right-click menu (TB-14.1). */
    async function lockFromMenu(page: Page, tableId: string) {
      await card(page, tableId).locator("[data-column-row]").first().click({ button: "right" });
      await page
        .locator("[data-canvas-context-menu]")
        .getByRole("menuitem", { name: "Lock in place" })
        .click();
      await expect(card(page, tableId)).toHaveAttribute("data-locked", "");
    }

    test(`TB-14.1 the right-click menu and the Inspector lock a table, one undo step each, and its lock icon unlocks it (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const users = card(page, "users");
      const lockIcon = users.locator("[data-lock-badge]");
      await expect(lockIcon).toHaveCount(0);
      await lockFromMenu(page, "users");
      await expect(lockIcon).toBeVisible();
      await expect(lockIcon).toHaveAttribute("title", "Locked: it stays in place. Click to unlock");
      // Selected, a locked table has no corner marks or resize handles.
      await clickHeader(page, "users");
      await expect(users).toHaveClass(/ring-2/);
      await expect(users.locator("[data-table-corner-mark]")).toHaveCount(0);
      await expect(users.locator("[data-table-resize-edge]")).toHaveCount(0);
      // The menu now offers Unlock.
      await users.locator("[data-column-row]").first().click({ button: "right" });
      const menu = page.locator("[data-canvas-context-menu]");
      await expect(menu.getByRole("menuitem", { name: "Unlock" })).toBeVisible();
      await page.keyboard.press("Escape");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(users).not.toHaveAttribute("data-locked");

      await clickHeader(page, "users");
      await page.getByRole("tab", { name: "Inspector" }).click();
      const lockedInPlace = page.getByRole("checkbox", { name: "Locked in place" });
      await expect(lockedInPlace).not.toBeChecked();
      await lockedInPlace.check();
      await expect(users).toHaveAttribute("data-locked", "");
      await expect(users.locator("[data-table-corner-mark]")).toHaveCount(0);
      // A click on the lock icon unlocks it, as its own undo step.
      await lockIcon.click();
      await expect(users).not.toHaveAttribute("data-locked");
      await expect(lockedInPlace).not.toBeChecked();
      await expect(users.locator("[data-table-corner-mark]")).toHaveCount(4);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(users).toHaveAttribute("data-locked", "");
      await expect(lockedInPlace).toBeChecked();
      await page.keyboard.press("ControlOrMeta+z");
      await expect(users).not.toHaveAttribute("data-locked");
    });

    test(`TB-14.1 drags, arrow keys, a group's drag and Arrange leave a locked table where it is (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      await lockFromMenu(page, "users");
      const usersBefore = await boxOf(card(page, "users"));
      const ordersBefore = await boxOf(card(page, "orders"));
      // A drag on it moves nothing, not even the view.
      const usersHeader = await boxOf(header(page, "users"));
      await page.mouse.move(usersHeader.x + 40, usersHeader.y + 12);
      await page.mouse.down();
      await page.mouse.move(usersHeader.x + 120, usersHeader.y + 72, { steps: 6 });
      await page.mouse.up();
      expect(await boxOf(card(page, "users"))).toEqual(usersBefore);
      expect(await boxOf(card(page, "orders"))).toEqual(ordersBefore);
      await expect(card(page, "users")).toHaveClass(/ring-2/);

      // Arrow keys: with products selected too, products moves and users stays.
      const productsBefore = await boxOf(card(page, "products"));
      await page.keyboard.press("ArrowRight");
      await clickHeader(page, "products", ["Shift"]);
      await page.keyboard.press("Shift+ArrowDown");
      await expect
        .poll(async () => (await boxOf(card(page, "products"))).y - productsBefore.y)
        .toBeGreaterThan(10);
      expect(await boxOf(card(page, "users"))).toEqual(usersBefore);

      // Dragging another selected table moves it alone.
      const productsNow = await boxOf(card(page, "products"));
      const productsHeader = await boxOf(header(page, "products"));
      await page.mouse.move(productsHeader.x + 40, productsHeader.y + 12);
      await page.mouse.down();
      await page.mouse.move(productsHeader.x + 100, productsHeader.y + 12, { steps: 6 });
      await page.mouse.up();
      await expect
        .poll(async () => (await boxOf(card(page, "products"))).x - productsNow.x)
        .toBeGreaterThan(30);
      expect(await boxOf(card(page, "users"))).toEqual(usersBefore);

      // Arrange: Align left edges moves products to users' left edge and leaves users.
      await clickHeader(page, "users", ["Shift"]);
      await clickHeader(page, "users", ["Shift"]);
      await expect(selectedTables(page).getByRole("heading")).toHaveText("2 tables selected");
      await page
        .getByRole("group", { name: "Arrange" })
        .getByRole("button", { name: "Align left edges" })
        .click();
      await expect
        .poll(async () => Math.round((await boxOf(card(page, "products"))).x))
        .toBe(Math.round(usersBefore.x));
      expect(await boxOf(card(page, "users"))).toEqual(usersBefore);
      await page.keyboard.press("Escape");

      // A group's drag moves its other tables and leaves a locked one.
      await lockFromMenu(page, "orders");
      const ordersLocked = await boxOf(card(page, "orders"));
      const orderItemsBefore = await boxOf(card(page, "order_items"));
      const point = await groupHeaderPoint(page, "sales");
      await page.mouse.move(point.x, point.y);
      await page.mouse.down();
      await page.mouse.move(point.x + 60, point.y + 50, { steps: 6 });
      await page.mouse.up();
      await expect
        .poll(async () => (await boxOf(card(page, "order_items"))).x - orderItemsBefore.x)
        .toBeGreaterThan(30);
      expect(await boxOf(card(page, "orders"))).toEqual(ordersLocked);
    });

    test(`TB-14.1 a group's menu locks and unlocks its tables, and a copy of a locked table is not locked (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const menu = page.locator("[data-canvas-context-menu]");
      const salesHeader = await groupHeaderPoint(page, "sales");
      await page.mouse.click(salesHeader.x, salesHeader.y, { button: "right" });
      await menu.getByRole("menuitem", { name: "Lock its tables" }).click();
      await expect(card(page, "orders")).toHaveAttribute("data-locked", "");
      await expect(card(page, "order_items")).toHaveAttribute("data-locked", "");
      await page.mouse.click(salesHeader.x, salesHeader.y, { button: "right" });
      await menu.getByRole("menuitem", { name: "Unlock its tables" }).click();
      await expect(card(page, "orders")).not.toHaveAttribute("data-locked");
      await expect(card(page, "order_items")).not.toHaveAttribute("data-locked");

      await lockFromMenu(page, "users");
      await card(page, "users").locator("[data-column-row]").first().click({ button: "right" });
      await menu.getByRole("menuitem", { name: "Duplicate" }).click();
      await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
      // The copy is selected; only users is locked.
      const copy = page.locator("[data-table-node].ring-2");
      await expect(copy).toHaveCount(1);
      await expect(copy).not.toHaveAttribute("data-table-node", "users");
      await expect(copy).not.toHaveAttribute("data-locked");
      await expect(page.locator("[data-table-node][data-locked]")).toHaveCount(1);
    });

    test(`SE-05.4 the several-tables menu collapses and locks every selected table, one undo step each, keeping them selected (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const menu = page.locator("[data-canvas-context-menu]");
      const openMenu = async () => {
        await card(page, "order_items").locator(".table-header").click({ button: "right" });
        await expect(menu).toBeVisible();
      };
      // order_items is under the open Issues panel at 100%.
      await closeIssuesPanel(page);
      await clickHeader(page, "orders");
      await clickHeader(page, "order_items", ["Shift"]);
      await openMenu();
      await menu.getByRole("menuitem", { name: "Collapse" }).click();
      await expect(card(page, "orders").locator("[data-collapsed-count]")).toBeVisible();
      await expect(card(page, "order_items").locator("[data-collapsed-count]")).toBeVisible();
      await expect(selectedTables(page).getByRole("heading")).toHaveText("2 tables selected");
      // Both collapsed: the menu offers Expand.
      await openMenu();
      await expect(menu.getByRole("menuitem", { name: "Expand" })).toBeVisible();
      await menu.getByRole("menuitem", { name: "Lock in place" }).click();
      await expect(card(page, "orders")).toHaveAttribute("data-locked", "");
      await expect(card(page, "order_items")).toHaveAttribute("data-locked", "");
      await expect(page.locator("[data-table-node][data-locked]")).toHaveCount(2);
      await openMenu();
      await expect(menu.getByRole("menuitem", { name: "Unlock" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      // One undo step each: the lock first, then the collapse, for both tables at once.
      await page.keyboard.press("ControlOrMeta+z");
      await expect(page.locator("[data-table-node][data-locked]")).toHaveCount(0);
      await expect(card(page, "orders").locator("[data-collapsed-count]")).toBeVisible();
      await expect(card(page, "order_items").locator("[data-collapsed-count]")).toBeVisible();
      await page.keyboard.press("ControlOrMeta+z");
      await expect(card(page, "orders").locator("[data-collapsed-count]")).toHaveCount(0);
      await expect(card(page, "order_items").locator("[data-collapsed-count]")).toHaveCount(0);
    });

    test(`SE-10.1 Arrange leaves locked tables where they are, as one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      await lockFromMenu(page, "products");
      const productsBefore = await boxOf(card(page, "products"));
      await clickHeader(page, "users");
      await clickHeader(page, "products", ["Shift"]);
      await clickHeader(page, "reviews", ["Shift"]);
      // The several-tables menu locks and unlocks them all.
      await card(page, "reviews").locator("[data-column-row]").first().click({ button: "right" });
      const menu = page.locator("[data-canvas-context-menu]");
      await expect(menu.getByRole("menuitem", { name: "Lock in place" })).toBeVisible();
      // The menu takes focus a frame after it opens; an Escape before that reaches the canvas,
      // which clears the selection (and with it the Arrange buttons) as well as closing the menu.
      await expect
        .poll(() => menu.evaluate((element) => element.contains(document.activeElement)))
        .toBe(true);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(selectedTables(page).getByRole("heading")).toHaveText("3 tables selected");
      const arrange = page.getByRole("group", { name: "Arrange" });
      const usersBefore = await boxOf(card(page, "users"));
      await arrange.getByRole("button", { name: "Align bottoms" }).click();
      const bottomOf = async (tableId: string) => {
        const box = await boxOf(card(page, tableId));
        return Math.round(box.y + box.height);
      };
      await expect
        .poll(() => bottomOf("users"))
        .not.toBe(Math.round(usersBefore.y + usersBefore.height));
      expect(await bottomOf("users")).toBe(await bottomOf("reviews"));
      expect(await boxOf(card(page, "products"))).toEqual(productsBefore);
      await arrange.getByRole("button", { name: "Equal gaps across" }).click();
      await page.waitForTimeout(300);
      expect(await boxOf(card(page, "products"))).toEqual(productsBefore);
      await page.keyboard.press("Escape");
      await page.keyboard.press("ControlOrMeta+z");
      await page.keyboard.press("ControlOrMeta+z");
      await expect
        .poll(async () => JSON.stringify(await boxOf(card(page, "users"))))
        .toBe(JSON.stringify(usersBefore));
      expect(await boxOf(card(page, "products"))).toEqual(productsBefore);
    });

    test(`CV-05.1 Reset all positions in the canvas menu asks first, and Cancel or Escape changes nothing (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const tablePlaces = () =>
        page.locator("[data-table-node]").evaluateAll((tables) =>
          tables.map((table) => {
            const rectangle = table.getBoundingClientRect();
            return `${(table as HTMLElement).dataset.tableNode} ${Math.round(rectangle.x)} ${Math.round(rectangle.y)}`;
          }),
        );
      const placesBefore = await tablePlaces();
      const dialog = page.getByRole("dialog", {
        name: "Are you sure you want to reset all positions?",
      });
      const openDialog = async () => {
        await page.getByRole("button", { name: "More canvas options" }).click();
        await page.getByRole("menuitem", { name: "Reset all positions…" }).click();
        await expect(dialog).toBeVisible();
      };

      await openDialog();
      await expect(dialog.getByRole("button", { name: "Cancel" })).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Reset all positions" })).toBeVisible();
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toHaveCount(0);
      expect(await tablePlaces()).toEqual(placesBefore);

      await openDialog();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      expect(await tablePlaces()).toEqual(placesBefore);
      await expect(
        page
          .getByRole("toolbar", { name: "Canvas controls" })
          .getByRole("button", { name: "Undo" }),
      ).toBeDisabled();
    });

    const canvasControls = (page: Page) => page.getByRole("toolbar", { name: "Canvas controls" });
    const zoomLevel = (page: Page) => page.locator("[data-zoom-level]");
    /** A table's width in the sample (Reset all positions moves tables, never resizes them). */
    const sampleWidth = (tableId: string) =>
      readFixture("online-shop").diagram.layout.tables[tableId]!.width;

    /**
     * Fit to view from the canvas controls. (In the design preview, Shift+1 does nothing while
     * the focus is still on the `...` menu's button, as it is after the reset dialog closes.)
     */
    async function fitToView(page: Page) {
      await canvasControls(page).getByRole("button", { name: "Fit to view" }).click();
      await waitUntilStill(page.locator("[data-table-node]").first());
    }

    /**
     * Zooms out with the canvas controls to 25%, where the real canvas draws every table of the
     * laid-out sample (it draws only the tables near the view), and waits for all 17.
     */
    async function showEveryTable(page: Page) {
      // The real canvas's readout follows the view while it glides, so each step waits for the
      // view to stop before reading it.
      const firstTable = page.locator("[data-table-node]").first();
      for (let press = 0; press < 8; press++) {
        await waitUntilStill(firstTable);
        const percent = Number.parseInt((await zoomLevel(page).textContent()) ?? "", 10);
        if (percent <= 25) {
          break;
        }
        await canvasControls(page).getByRole("button", { name: "Zoom out" }).click();
      }
      await waitUntilStill(firstTable);
      await expect(zoomLevel(page)).toHaveText(/^25%/);
      await expect(page.locator("[data-table-node]")).toHaveCount(17);
    }

    /**
     * The fitted view is centred across on the laid-out diagram (tables, notes and group areas,
     * what fit to view takes in), within 40 pixels. The diagram's sides are measured after
     * zooming out (`showEveryTable`), from the table drawn nearest the canvas's middle at both
     * zooms. Only across: a table's drawn height changes with the level of detail, while the fit
     * uses its full height (the unit test checks both directions). Ends zoomed out at 25%.
     */
    async function expectCentredAcross(page: Page) {
      const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
      const middleX = canvasBox.x + canvasBox.width / 2;
      const fitted = await tableBoxes(page);
      const [referenceId, reference] = Object.entries(fitted).toSorted(
        ([, first], [, second]) =>
          Math.abs(first.x + first.width / 2 - middleX) -
          Math.abs(second.x + second.width / 2 - middleX),
      )[0]!;
      const fittedZoom = reference.width / sampleWidth(referenceId);
      const middleFromReference = (middleX - reference.x) / fittedZoom;

      await showEveryTable(page);
      const everyTable = await tableBoxes(page);
      const sideBoxes = [
        ...Object.values(everyTable),
        ...(await page
          .locator("[data-note-node], [data-group-region]")
          .evaluateAll((elements) =>
            elements.map((element) => element.getBoundingClientRect().toJSON() as ScreenBox),
          )),
      ];
      const left = Math.min(...sideBoxes.map((box) => box.x));
      const right = Math.max(...sideBoxes.map((box) => box.x + box.width));
      const zoom = everyTable[referenceId]!.width / sampleWidth(referenceId);
      const diagramMiddleFromReference = ((left + right) / 2 - everyTable[referenceId]!.x) / zoom;
      expect(Math.abs(diagramMiddleFromReference - middleFromReference) * fittedZoom).toBeLessThan(
        40,
      );
    }

    /** Whether a line offers Reset line in its menu, after fitting the view to find it. */
    async function lineOffersReset(page: Page, relationshipId: string) {
      const menu = page.locator("[data-canvas-context-menu]");
      await fitToView(page);
      const spot = await exposedLinePoint(page, relationshipId);
      await page.mouse.click(spot.x, spot.y, { button: "right" });
      await expect(menu.getByRole("menuitem", { name: /^Reverse/ })).toBeVisible();
      const isOffered = (await menu.getByRole("menuitem", { name: /^Reset line/ }).count()) > 0;
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      return isOffered;
    }

    /** Opens Reset all positions from the canvas `...` menu and confirms it (CV-05.2). */
    async function resetAllPositions(page: Page) {
      await page.getByRole("button", { name: "More canvas options" }).click();
      await page.getByRole("menuitem", { name: "Reset all positions…" }).click();
      const dialog = page.getByRole("dialog", {
        name: "Are you sure you want to reset all positions?",
      });
      await dialog.getByRole("button", { name: "Reset all positions" }).click();
      await expect(dialog).toHaveCount(0);
    }

    /** Every drawn table's box on screen, by id, once the view has stopped moving. */
    async function tableBoxes(page: Page) {
      await waitUntilStill(page.locator("[data-table-node]").first());
      return page.locator("[data-table-node]").evaluateAll((tables) =>
        Object.fromEntries(
          tables.map((table) => {
            const rectangle = table.getBoundingClientRect();
            return [
              (table as HTMLElement).dataset.tableNode ?? "",
              {
                x: rectangle.x,
                y: rectangle.y,
                width: rectangle.width,
                height: rectangle.height,
              },
            ];
          }),
        ),
      );
    }

    type ScreenBox = { x: number; y: number; width: number; height: number };
    const overlaps = (first: ScreenBox, second: ScreenBox) =>
      first.x < second.x + second.width - 1 &&
      first.x + first.width > second.x + 1 &&
      first.y < second.y + second.height - 1 &&
      first.y + first.height > second.y + 1;
    const contains = (outer: ScreenBox, inner: ScreenBox) =>
      inner.x >= outer.x - 1 &&
      inner.y >= outer.y - 1 &&
      inner.x + inner.width <= outer.x + outer.width + 1 &&
      inner.y + inner.height <= outer.y + outer.height + 1;

    test(`CV-05.2 confirming lays the diagram out by relationships on the grid, groups together, notes under their tables, lines on their automatic routes and the view fitted (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const { diagram } = readFixture("online-shop");
      const menu = page.locator("[data-canvas-context-menu]");
      // A hand-shaped line of the sample offers Reset line before.
      const shapedLineId = "shipments.order_id->orders.id";
      await page.keyboard.press("Shift+1");
      const shapedSpot = await exposedLinePoint(page, shapedLineId);
      await page.mouse.click(shapedSpot.x, shapedSpot.y, { button: "right" });
      await expect(menu.getByRole("menuitem", { name: /^Reset line/ })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      const boxesBefore = await tableBoxes(page);

      await resetAllPositions(page);
      await expect
        .poll(async () => {
          const boxes = await tableBoxes(page);
          return Math.round(boxes.users!.x - boxes.orders!.x);
        })
        .not.toBe(Math.round(boxesBefore.users!.x - boxesBefore.orders!.x));

      // The view fits the diagram: the laid-out sample is too wide for the canvas, so fit to
      // view stops at 45% (CV-17.1) with the diagram in the middle of the canvas. Then the
      // checks below run zoomed out to 25%, with every table drawn.
      await expect(zoomLevel(page)).toHaveText(/^45%/);
      await expectCentredAcross(page);
      const boxes = await tableBoxes(page);
      expect(Object.keys(boxes)).toHaveLength(17);

      // Every position on the 12-unit grid: the distances between tables are whole steps.
      const fixtureTables = diagram.layout.tables;
      const zoom = boxes.users!.width / fixtureTables.users!.width;
      for (const [tableId, box] of Object.entries(boxes)) {
        for (const distance of [(box.x - boxes.users!.x) / zoom, (box.y - boxes.users!.y) / zoom]) {
          expect(
            Math.abs(distance - Math.round(distance / 12) * 12),
            `${tableId} on the grid`,
          ).toBeLessThan(0.5);
        }
      }

      // No two tables overlap, and a referenced table is left of the tables that point at it.
      const tableIds = Object.keys(boxes);
      for (const [index, tableId] of tableIds.entries()) {
        for (const otherId of tableIds.slice(index + 1)) {
          expect(overlaps(boxes[tableId]!, boxes[otherId]!), `${tableId} and ${otherId}`).toBe(
            false,
          );
        }
      }
      for (const relationship of diagram.schema.relationships) {
        const referencing = boxes[relationship.from.table_id]!;
        const referenced = boxes[relationship.to.table_id]!;
        if (relationship.from.table_id !== relationship.to.table_id) {
          expect(referenced.x, `${relationship.id}`).toBeLessThan(referencing.x);
        }
      }

      // Each group's tables are together in its region, with no other table inside it.
      for (const group of diagram.schema.groups) {
        const region = await boxOf(groupRegion(page, group.id));
        for (const table of diagram.schema.tables) {
          const box = boxes[table.id]!;
          if (table.group_id === group.id) {
            expect(contains(region, box), `${table.id} in ${group.id}`).toBe(true);
          } else {
            expect(overlaps(region, box), `${table.id} outside ${group.id}`).toBe(false);
          }
        }
      }

      // Each note sits under a table, at its left edge, overlapping none.
      for (const { id: noteId } of diagram.schema.notes) {
        const noteBox = await boxOf(note(page, noteId));
        for (const [tableId, box] of Object.entries(boxes)) {
          expect(overlaps(noteBox, box), `${noteId} over ${tableId}`).toBe(false);
        }
        expect(
          Object.values(boxes).some(
            (box) => Math.abs(box.x - noteBox.x) < 1 && box.y + box.height <= noteBox.y,
          ),
          `${noteId} under a table`,
        ).toBe(true);
      }

      // Every line is back on its automatic route: the hand-shaped one offers no Reset line.
      expect(await lineOffersReset(page, shapedLineId)).toBe(false);
    });

    test(`TB-14.1 Reset all positions leaves a locked table where it is (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await lockFromMenu(page, "users");
      await lockFromMenu(page, "orders");
      await page.keyboard.press("Escape");
      const { diagram } = readFixture("online-shop");
      const usersWidth = diagram.layout.tables.users!.width;
      /** A table's place in diagram units, measured from users, at the current zoom. */
      const placeFromUsers = (
        boxes: Record<string, ScreenBox>,
        tableId: string,
      ): { x: number; y: number } => {
        const zoom = boxes.users!.width / usersWidth;
        return {
          x: Math.round((boxes[tableId]!.x - boxes.users!.x) / zoom),
          y: Math.round((boxes[tableId]!.y - boxes.users!.y) / zoom),
        };
      };
      const before = await tableBoxes(page);
      const productsBefore = placeFromUsers(before, "products");

      await resetAllPositions(page);
      await expect
        .poll(async () => JSON.stringify(placeFromUsers(await tableBoxes(page), "products")))
        .not.toBe(JSON.stringify(productsBefore));
      // Both locked tables stayed where they were, so they are still as far apart as before,
      // while the others were laid out around them.
      const after = await tableBoxes(page);
      expect(placeFromUsers(after, "orders")).toEqual(placeFromUsers(before, "orders"));
      await expect(card(page, "users")).toHaveAttribute("data-locked", "");
      await expect(card(page, "orders")).toHaveAttribute("data-locked", "");
    });

    test(`CV-05.3 the whole reset is one undo step, and redo lays the diagram out again (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const shapedLineId = "shipments.order_id->orders.id";
      const controls = page.getByRole("toolbar", { name: "Canvas controls" });
      /** Every table's place from users, in diagram units, with every table drawn. */
      const placesFromUsers = async () => {
        await fitToView(page);
        await showEveryTable(page);
        const boxes = await tableBoxes(page);
        const zoom = boxes.users!.width / sampleWidth("users");
        return Object.fromEntries(
          Object.entries(boxes).map(([tableId, box]) => [
            tableId,
            `${Math.round((box.x - boxes.users!.x) / zoom)} ${Math.round((box.y - boxes.users!.y) / zoom)}`,
          ]),
        );
      };
      const offersResetLine = () => lineOffersReset(page, shapedLineId);
      await expect(controls.getByRole("button", { name: "Undo" })).toBeDisabled();
      expect(await offersResetLine()).toBe(true);
      const placesBefore = await placesFromUsers();
      expect(Object.keys(placesBefore)).toHaveLength(17);

      await resetAllPositions(page);
      await expect.poll(placesFromUsers).not.toEqual(placesBefore);
      const placesLaidOut = await placesFromUsers();
      expect(await offersResetLine()).toBe(false);

      // One undo puts every table and the hand-shaped line back, and there is nothing left to
      // undo: the reset was one step.
      await controls.getByRole("button", { name: "Undo" }).click();
      await expect.poll(placesFromUsers).toEqual(placesBefore);
      expect(await offersResetLine()).toBe(true);
      await expect(controls.getByRole("button", { name: "Undo" })).toBeDisabled();

      // Redo lays it out again, the same way, in one step.
      await controls.getByRole("button", { name: "Redo" }).click();
      await expect.poll(placesFromUsers).toEqual(placesLaidOut);
      expect(await offersResetLine()).toBe(false);
      await expect(controls.getByRole("button", { name: "Redo" })).toBeDisabled();
    });

    test(`CV-17.1 Fit to view shows the whole diagram with a margin, and stops at 45% for a larger one, centred (${side})`, async ({
      page,
    }) => {
      // In a large window the sample fits above 45%: every table is in the canvas, with a margin.
      await page.setViewportSize({ width: 2400, height: 1400 });
      await openSample(page, side);
      const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
      await page.keyboard.press("Shift+1");
      const fitted = await tableBoxes(page);
      expect(Object.keys(fitted)).toHaveLength(17);
      expect(
        fitted.users!.width / readFixture("online-shop").diagram.layout.tables.users!.width,
      ).toBeGreaterThan(0.45);
      for (const [tableId, box] of Object.entries(fitted)) {
        expect(box.x, `${tableId} left`).toBeGreaterThanOrEqual(canvasBox.x + 20);
        expect(box.x + box.width, `${tableId} right`).toBeLessThanOrEqual(
          canvasBox.x + canvasBox.width - 20,
        );
        expect(box.y, `${tableId} top`).toBeGreaterThanOrEqual(canvasBox.y + 20);
        expect(box.y + box.height, `${tableId} bottom`).toBeLessThanOrEqual(
          canvasBox.y + canvasBox.height - 20,
        );
      }

      // Laid out by Reset all positions, in the usual window, the sample is too wide: from 100%,
      // fit to view zooms out to 45% and no further, with the diagram in the middle of the canvas.
      await page.setViewportSize({ width: 1600, height: 1000 });
      await resetAllPositions(page);
      await page.keyboard.press("ControlOrMeta+0");
      await expect(zoomLevel(page)).toHaveText(/^100%/);
      await fitToView(page);
      await expect(zoomLevel(page)).toHaveText(/^45%/);
      const laidOut = await tableBoxes(page);
      const [tableId, box] = Object.entries(laidOut)[0]!;
      expect(box.width / sampleWidth(tableId)).toBeCloseTo(0.45, 2);
      await expectCentredAcross(page);
    });

    /** The blueprint lines (the canvas's background) and the dot grid (CV-02.3). */
    const lineGrid = (page: Page) => page.locator(".blueprint-grid");
    const dotGrid = (page: Page) => page.locator("[data-dot-grid]");
    const dotPattern = (page: Page) => dotGrid(page).locator("pattern");
    async function chooseGrid(page: Page, name: "Lines" | "Dots") {
      await page.getByRole("button", { name: "More canvas options" }).click();
      const item = page.getByRole("menuitemradio", { name });
      await item.click();
      await expect(item).toBeHidden();
    }

    test(`CV-02.3 the grid switches between blueprint lines and dots from View and the canvas menu, remembered in this browser (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await expect(lineGrid(page)).toHaveCount(1);
      await expect(dotGrid(page)).toHaveCount(0);

      await chooseMenuItem(page, "View", "Use a dot grid");
      await expect(dotGrid(page)).toHaveCount(1);
      await expect(lineGrid(page)).toHaveCount(0);

      // Remembered in this browser: the same sample opened again shows dots, checked in the menu.
      const again = await page.context().newPage();
      await openSample(again, side);
      await expect(dotGrid(again)).toHaveCount(1);
      await expect(lineGrid(again)).toHaveCount(0);
      await again.getByRole("button", { name: "More canvas options" }).click();
      await expect(again.getByRole("menuitemradio", { name: "Dots" })).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await again.keyboard.press("Escape");

      await chooseGrid(again, "Lines");
      await expect(dotGrid(again)).toHaveCount(0);
      await expect(lineGrid(again)).toHaveCount(1);
      await again
        .getByRole("navigation", { name: "Menu" })
        .getByRole("button", { name: "View" })
        .click();
      await expect(again.getByRole("menuitem", { name: "Use a dot grid" })).toBeVisible();
      await again.keyboard.press("Escape");
      await again.close();
    });

    test(`CV-02.3 dots scale with zoom and lines keep their size on screen, both in the theme's colors (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const lineStyle = () =>
        lineGrid(page).evaluate((element) => {
          const style = getComputedStyle(element);
          return { image: style.backgroundImage, size: style.backgroundSize };
        });
      const linesAtFull = await lineStyle();
      expect(linesAtFull.size).toContain("24px 24px");
      expect(linesAtFull.size).toContain("120px 120px");

      await chooseGrid(page, "Dots");
      const dotGap = async () => Number(await dotPattern(page).getAttribute("width"));
      const dotRadius = async () =>
        Number(await dotPattern(page).locator("circle").getAttribute("r"));
      const dotColor = () =>
        dotPattern(page)
          .locator("circle")
          .evaluate((circle) => getComputedStyle(circle).fill);
      // At 100%: a dot 1.5 px wide every 24 px.
      await page.locator("body").click({ position: { x: 1, y: 1 } });
      await page.keyboard.press("ControlOrMeta+0");
      // The zoom animation may end a rounding error away from 1 (0.7500000000000002).
      await expect.poll(dotGap).toBeCloseTo(24, 6);
      expect(await dotRadius()).toBeCloseTo(0.75, 6);
      await page.waitForTimeout(400);
      const usersWidthAtFull = (await boxOf(card(page, "users"))).width;
      const lightDots = await dotColor();

      await page.keyboard.press("-");
      await page.keyboard.press("-");
      await expect.poll(dotGap).toBeLessThan(24);
      await page.waitForTimeout(400);
      const zoom = (await boxOf(card(page, "users"))).width / usersWidthAtFull;
      expect(zoom).toBeLessThan(1);
      // The dots' gap and size follow the tables' zoom.
      expect(await dotGap()).toBeCloseTo(24 * zoom, 1);
      expect(await dotRadius()).toBeCloseTo(0.75 * zoom, 2);

      await page.evaluate(() => document.documentElement.classList.add("dark"));
      expect(await dotColor()).not.toBe(lightDots);

      // Lines at this zoom: the same size on screen as at 100%, in the dark theme's colors.
      await chooseGrid(page, "Lines");
      const linesZoomedOut = await lineStyle();
      expect(linesZoomedOut.size).toBe(linesAtFull.size);
      expect(linesZoomedOut.image).not.toBe(linesAtFull.image);
    });

    /** The minimap (CV-04) and its shapes. */
    const minimap = (page: Page) => page.getByRole("img", { name: "Minimap" });
    const minimapView = (page: Page) => page.locator("[data-minimap-view]");
    async function rectangleOf(locator: Locator) {
      const attributes = await locator.evaluate((element) =>
        ["x", "y", "width", "height"].map((name) => Number(element.getAttribute(name))),
      );
      const [x, y, width, height] = attributes as [number, number, number, number];
      return { x, y, width, height };
    }
    async function openCanvasMenu(page: Page) {
      await page.getByRole("button", { name: "More canvas options" }).click();
      return page.getByRole("menuitemcheckbox", { name: "Minimap" });
    }

    test(`CV-04.1 the minimap above the controls shows every table, group and note in its color and the view as a frame (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await expect(minimap(page)).toBeVisible();
      // Docked above the bottom-right controls, with the same right edge.
      const minimapBox = await boxOf(minimap(page));
      const controlsBox = await boxOf(page.getByRole("toolbar", { name: "Canvas controls" }));
      expect(minimapBox.y + minimapBox.height).toBeLessThanOrEqual(controlsBox.y);
      expect(Math.abs(minimapBox.x + minimapBox.width - (controlsBox.x + controlsBox.width))).toBe(
        0,
      );

      // Every object of the sample: 17 tables, 6 groups, 3 notes.
      await expect(page.locator("[data-minimap-table]")).toHaveCount(17);
      await expect(page.locator("[data-minimap-group]")).toHaveCount(6);
      await expect(page.locator("[data-minimap-note]")).toHaveCount(3);
      // At their places, in their colors.
      const users = page.locator('[data-minimap-table="users"]');
      expect(await rectangleOf(users)).toMatchObject({ x: 40, y: 70, width: 240 });
      await expect(users).toHaveAttribute("style", /var\(--table-blue\)/);
      await expect(page.locator('[data-minimap-table="orders"]')).toHaveAttribute(
        "style",
        /var\(--table-teal\)/,
      );
      await expect(page.locator('[data-minimap-note="note-two-lines"]')).toHaveAttribute(
        "style",
        /var\(--note-blue\)/,
      );

      // The view's frame follows the view: it shrinks when the view zooms in.
      await page.locator("body").click({ position: { x: 1, y: 1 } });
      await page.keyboard.press("ControlOrMeta+0");
      await page.waitForTimeout(400);
      const frameAtFull = await rectangleOf(minimapView(page));
      expect(frameAtFull.width).toBeGreaterThan(0);
      await page.keyboard.press("=");
      await page.keyboard.press("=");
      await expect
        .poll(async () => (await rectangleOf(minimapView(page))).width)
        .toBeLessThan(frameAtFull.width * 0.9);
      expect((await rectangleOf(minimapView(page))).width).toBeGreaterThan(0);
    });

    test(`CV-04.1 Alt+M, View and the canvas menu show and hide the minimap, remembered in this browser (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await expect(minimap(page)).toBeVisible();
      await page.locator("body").click({ position: { x: 1, y: 1 } });
      await page.keyboard.press("Alt+m");
      await expect(minimap(page)).toHaveCount(0);
      await page.keyboard.press("Alt+m");
      await expect(minimap(page)).toBeVisible();

      await chooseMenuItem(page, "View", "Hide the minimap");
      await expect(minimap(page)).toHaveCount(0);
      // The menu's item stays open after a click, as the design preview's does.
      const item = await openCanvasMenu(page);
      await expect(item).toHaveAttribute("aria-checked", "false");
      await item.click();
      await expect(minimap(page)).toBeVisible();
      await expect(item).toHaveAttribute("aria-checked", "true");
      await item.click();
      await expect(minimap(page)).toHaveCount(0);
      await page.keyboard.press("Escape");

      // Remembered in this browser: the same sample opened again has no minimap.
      const again = await page.context().newPage();
      await openSample(again, side);
      await expect(minimap(again)).toHaveCount(0);
      await again.locator("body").click({ position: { x: 1, y: 1 } });
      await again.keyboard.press("Alt+m");
      await expect(minimap(again)).toBeVisible();
      await again.close();
    });

    /** The middle of a minimap shape on screen, and in diagram units. */
    async function minimapMiddleOf(locator: Locator) {
      const box = await boxOf(locator);
      const rectangle = await rectangleOf(locator);
      return {
        screen: { x: box.x + box.width / 2, y: box.y + box.height / 2 },
        diagram: {
          x: rectangle.x + rectangle.width / 2,
          y: rectangle.y + rectangle.height / 2,
        },
      };
    }
    /** The middle of the view's frame, in diagram units. */
    async function viewMiddle(page: Page) {
      const frame = await rectangleOf(minimapView(page));
      return { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
    }
    /** Whether the view's middle is a diagram point, give or take a few units. */
    async function isViewCenteredOn(page: Page, point: { x: number; y: number }) {
      const middle = await viewMiddle(page);
      return Math.abs(middle.x - point.x) <= 4 && Math.abs(middle.y - point.y) <= 4;
    }
    async function atFullSize(page: Page) {
      await page.locator("body").click({ position: { x: 1, y: 1 } });
      await page.keyboard.press("ControlOrMeta+0");
      await page.waitForTimeout(400);
    }

    test(`CV-04.2 a click in the minimap moves the view there at once (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await atFullSize(page);
      const products = await minimapMiddleOf(page.locator('[data-minimap-table="products"]'));
      expect(await isViewCenteredOn(page, products.diagram)).toBe(false);

      await page.mouse.click(products.screen.x, products.screen.y);
      // At once, not gliding: the frame is there on the next frame.
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
      expect(await isViewCenteredOn(page, products.diagram)).toBe(true);
      // The table is in the middle of the canvas, at the same zoom.
      await expect(card(page, "products")).toBeInViewport();
      const frame = await rectangleOf(minimapView(page));
      const tableBox = await boxOf(card(page, "products"));
      expect(Math.abs(tableBox.width - 250)).toBeLessThanOrEqual(1);
      expect(frame.width).toBeGreaterThan(250);

      // A second click moves it again.
      const reviews = await minimapMiddleOf(page.locator('[data-minimap-table="reviews"]'));
      await page.mouse.click(reviews.screen.x, reviews.screen.y);
      await expect.poll(() => isViewCenteredOn(page, reviews.diagram)).toBe(true);
      await expect(card(page, "reviews")).toBeInViewport();
    });

    test(`CV-04.2 dragging in the minimap moves the view with the pointer and stops on release (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await atFullSize(page);
      const orders = await minimapMiddleOf(page.locator('[data-minimap-table="orders"]'));
      const reviews = await minimapMiddleOf(page.locator('[data-minimap-table="reviews"]'));

      await page.mouse.move(orders.screen.x, orders.screen.y);
      await page.mouse.down();
      await expect.poll(() => isViewCenteredOn(page, orders.diagram)).toBe(true);
      // Half way, the view is half way.
      const halfWay = {
        x: (orders.screen.x + reviews.screen.x) / 2,
        y: (orders.screen.y + reviews.screen.y) / 2,
      };
      await page.mouse.move(halfWay.x, halfWay.y, { steps: 4 });
      await expect
        .poll(() =>
          isViewCenteredOn(page, {
            x: (orders.diagram.x + reviews.diagram.x) / 2,
            y: (orders.diagram.y + reviews.diagram.y) / 2,
          }),
        )
        .toBe(true);
      await page.mouse.move(reviews.screen.x, reviews.screen.y, { steps: 4 });
      await page.mouse.up();
      await expect.poll(() => isViewCenteredOn(page, reviews.diagram)).toBe(true);
      await expect(card(page, "reviews")).toBeInViewport();

      // After the release, moving over the minimap leaves the view where it is.
      await page.mouse.move(orders.screen.x, orders.screen.y, { steps: 4 });
      await page.waitForTimeout(200);
      expect(await isViewCenteredOn(page, reviews.diagram)).toBe(true);
    });

    test(`CV-04.3 the minimap has an accessible name and follows the app's theme (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await expect(minimap(page)).toHaveAccessibleName("Minimap");
      const colors = () =>
        page.evaluate(() => {
          const shown = document.querySelector("[data-minimap]")!;
          const users = document.querySelector('[data-minimap-table="users"]')!;
          return {
            background: getComputedStyle(shown).backgroundColor,
            table: getComputedStyle(users).fill,
          };
        });
      const light = await colors();
      await page.evaluate(() => document.documentElement.classList.add("dark"));
      const dark = await colors();
      expect(dark.background).not.toBe(light.background);
      expect(dark.table).not.toBe(light.table);
    });

    /** The first-run tips (CV-24) on an empty canvas. */
    const canvasTips = (page: Page) => page.getByRole("region", { name: "Start your diagram" });
    async function deleteEveryTable(page: Page) {
      await clickHeader(page, "users");
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.press("Delete");
      await expect(tableCount(page)).toContainText(/(^|\D)0 tables/);
    }

    test(`CV-24.1 an empty diagram shows the Start your diagram card, whose Table button adds a table (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await expect(canvasTips(page)).toHaveCount(0);
      await deleteEveryTable(page);
      const tips = canvasTips(page);
      await expect(tips).toBeVisible();
      await expect(tips.getByRole("heading", { name: "Start your diagram" })).toBeVisible();
      await expect(tips.getByRole("listitem")).toHaveText([
        "•Press T, or right-click the canvas, to add a table.",
        "•Drag from a column's dot to another column to link them.",
        "•Shift-click or Shift-drag to select several tables.",
        "•Press Ctrl/Cmd+K to find any table, column or action.",
      ]);
      // The card sits in the middle of the canvas region.
      const region = await boxOf(tips.locator("xpath=.."));
      const tipsBox = await boxOf(tips);
      expect(
        Math.abs(tipsBox.x + tipsBox.width / 2 - (region.x + region.width / 2)),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(tipsBox.y + tipsBox.height / 2 - (region.y + region.height / 2)),
      ).toBeLessThanOrEqual(1);

      await tips.getByRole("button", { name: "Table", exact: true }).click();
      await expect(tableCount(page)).toContainText(/(^|\D)1 tables? /);
      await expect(page.locator("[data-table-node]")).toHaveCount(1);
      await expect(canvasTips(page)).toHaveCount(0);
    });

    test(`CV-24.1 on an emptied diagram the card's Table button, T and the toolbar's Table add the table in the middle of the view (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const zoomButton = page.getByRole("button", { name: /^\d+%/ });
      const zoom = Number.parseInt(await zoomButton.innerText(), 10) / 100;
      const ways: [string, () => Promise<void>][] = [
        [
          "the card's Table button",
          () => canvasTips(page).getByRole("button", { name: "Table", exact: true }).click(),
        ],
        ["T", () => page.keyboard.press("t")],
        [
          "the toolbar's Table",
          () =>
            page
              .getByRole("toolbar", { name: "Canvas tools" })
              .getByRole("button", { name: "Table", exact: true })
              .click(),
        ],
      ];
      await deleteEveryTable(page);
      for (const [way, addTable] of ways) {
        await expect(canvasTips(page)).toBeVisible();
        await addTable();
        const table = page.locator("[data-table-node]");
        await expect(table).toHaveCount(1);
        // Both canvases put the new table's top left 120 by 60 diagram units up and left of the
        // view's middle, within a snap step (12 units).
        const region = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
        const tableBox = await boxOf(table);
        const tolerance = 12 * zoom + 2;
        expect(
          Math.abs(tableBox.x - (region.x + region.width / 2 - 120 * zoom)),
          way,
        ).toBeLessThanOrEqual(tolerance);
        expect(
          Math.abs(tableBox.y - (region.y + region.height / 2 - 60 * zoom)),
          way,
        ).toBeLessThanOrEqual(tolerance);
        await table.locator(".table-header").click();
        await page.keyboard.press("Delete");
        await expect(table).toHaveCount(0);
      }
    });

    test(`CV-24.1 the card opens the keyboard shortcuts, and hiding it is remembered in this browser (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await deleteEveryTable(page);
      const tips = canvasTips(page);
      await tips.getByRole("button", { name: "Keyboard shortcuts" }).click();
      const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
      await expect(sheet).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(sheet).toHaveCount(0);
      await expect(tips).toBeVisible();

      await tips.getByRole("button", { name: "Hide these tips" }).click();
      await expect(canvasTips(page)).toHaveCount(0);

      // Remembered in this browser: the diagram opened again and emptied shows no card (the
      // first page is closed, so the real editor's second tab is not read-only).
      const browserContext = page.context();
      await page.close();
      const again = await browserContext.newPage();
      await openSample(again, side);
      await deleteEveryTable(again);
      await again.waitForTimeout(300);
      await expect(canvasTips(again)).toHaveCount(0);
      await again.close();
    });

    /** Whether a table is dimmed (CV-21.1). */
    const isDimmed = (page: Page, tableId: string) =>
      card(page, tableId).evaluate((element) => element.hasAttribute("data-dimmed"));
    const dimmedTables = (page: Page) => page.locator("[data-table-node][data-dimmed]");

    test(`CV-21.1 F dims every table not linked to the selected ones and the lines to them, and F again restores them (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      // With nothing selected, focus mode dims nothing.
      const canvasPoint = await emptyCanvasPoint(page);
      await page.mouse.click(canvasPoint.x, canvasPoint.y);
      await page.keyboard.press("f");
      await page.waitForTimeout(150);
      await expect(dimmedTables(page)).toHaveCount(0);
      await page.keyboard.press("f");

      await clickHeader(page, "users");
      await page.keyboard.press("f");
      await expect(card(page, "products")).toHaveAttribute("data-dimmed", "");
      for (const tableId of ["users", "orders", "user_profiles"]) {
        expect(await isDimmed(page, tableId), tableId).toBe(false);
      }
      for (const tableId of ["order_items", "categories", "audit_events"]) {
        expect(await isDimmed(page, tableId), tableId).toBe(true);
      }
      // A line is dimmed when a table at either end is.
      await expect(drawnLine(page, "orders.user_id->users.id")).not.toHaveAttribute("data-dimmed");
      await expect(drawnLine(page, "order_items.order_id->orders.id")).toHaveAttribute(
        "data-dimmed",
        "",
      );
      await expect(drawnLine(page, "products.category_id->categories.id")).toHaveAttribute(
        "data-dimmed",
        "",
      );

      // A second selected table keeps its own linked tables too.
      await clickHeader(page, "products", ["Shift"]);
      await expect(card(page, "products")).not.toHaveAttribute("data-dimmed");
      for (const tableId of ["order_items", "categories", "reviews", "users", "orders"]) {
        expect(await isDimmed(page, tableId), tableId).toBe(false);
      }
      expect(await isDimmed(page, "audit_events")).toBe(true);
      await expect(drawnLine(page, "order_items.order_id->orders.id")).not.toHaveAttribute(
        "data-dimmed",
      );

      // F again turns focus mode off and restores every table and line.
      await page.keyboard.press("f");
      await expect(dimmedTables(page)).toHaveCount(0);
      await expect(page.locator("g[data-dimmed]")).toHaveCount(0);
    });

    test(`CV-21.1 the canvas menu and a table's menu turn focus mode on and off (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "orders");
      const moreOptions = page.getByRole("button", { name: "More canvas options" });
      const focusItem = page.getByRole("menuitemcheckbox", { name: "Focus on the selection" });
      await moreOptions.click();
      await expect(focusItem).toHaveAttribute("aria-checked", "false");
      await focusItem.click();
      await expect(card(page, "audit_events")).toHaveAttribute("data-dimmed", "");
      expect(await isDimmed(page, "orders")).toBe(false);
      expect(await isDimmed(page, "users")).toBe(false);
      if (await focusItem.isVisible()) {
        await page.keyboard.press("Escape");
      }
      await moreOptions.click();
      await expect(focusItem).toHaveAttribute("aria-checked", "true");
      await focusItem.click();
      await expect(dimmedTables(page)).toHaveCount(0);
      if (await focusItem.isVisible()) {
        await page.keyboard.press("Escape");
      }

      const menu = page.locator("[data-canvas-context-menu]");
      await card(page, "users").locator("[data-column-row]").first().click({ button: "right" });
      await menu.getByRole("menuitem", { name: "Focus on it" }).click();
      await expect(card(page, "products")).toHaveAttribute("data-dimmed", "");
      expect(await isDimmed(page, "users")).toBe(false);
      expect(await isDimmed(page, "user_profiles")).toBe(false);
      await card(page, "users").locator("[data-column-row]").first().click({ button: "right" });
      await menu.getByRole("menuitem", { name: "Stop focusing" }).click();
      await expect(dimmedTables(page)).toHaveCount(0);
    });

    /** Picks a column display in the canvas `...` menu (CV-22.1). */
    async function showColumns(
      page: Page,
      name: "Every column" | "Keys only" | "Table names only",
    ) {
      await page.getByRole("button", { name: "More canvas options" }).click();
      const item = page.getByRole("menuitemradio", { name });
      await item.click();
      await expect(item).toBeHidden();
    }
    const rowsOf = (page: Page, tableId: string) =>
      card(page, tableId).locator("[data-column-row]");
    const rowColumnIds = (page: Page, tableId: string) =>
      rowsOf(page, tableId).evaluateAll((rows) =>
        rows.map((row) => row.getAttribute("data-column-row")),
      );
    /** The ids of the lines drawn on either page. */
    const lineIds = (page: Page) =>
      lines(page).evaluateAll((paths) =>
        paths.map(
          (path) =>
            path.getAttribute("data-relationship-hit") ??
            path.getAttribute("data-relationship-hit-area"),
        ),
      );
    /** Where a line ends at a table: the end nearer it, in page pixels. */
    async function lineEndAt(page: Page, relationshipId: string, tableId: string) {
      const tableBox = await boxOf(card(page, tableId));
      const ends = [
        await linePoint(page, relationshipId, 0),
        await linePoint(page, relationshipId, 1),
      ];
      const distance = (point: { x: number; y: number }) =>
        Math.hypot(
          Math.max(tableBox.x - point.x, 0, point.x - tableBox.x - tableBox.width),
          Math.max(tableBox.y - point.y, 0, point.y - tableBox.y - tableBox.height),
        );
      return ends.reduce((nearest, end) => (distance(end) < distance(nearest) ? end : nearest));
    }
    async function isOnHeader(page: Page, tableId: string, point: { x: number; y: number }) {
      const headerBox = await boxOf(header(page, tableId));
      return point.y >= headerBox.y && point.y <= headerBox.y + headerBox.height;
    }

    test(`CV-22.1 the canvas menu shows every column, key columns only or table names only, changing only the drawing (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const usersBox = await boxOf(card(page, "users"));
      await expect(rowsOf(page, "orders")).toHaveCount(6);
      await page.getByRole("button", { name: "More canvas options" }).click();
      await expect(page.getByRole("menuitemradio", { name: "Every column" })).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await page.keyboard.press("Escape");

      // Keys only: the primary and foreign key columns, the tables where they were.
      await showColumns(page, "Keys only");
      await expect(rowsOf(page, "orders")).toHaveCount(2);
      expect(await rowColumnIds(page, "orders")).toEqual(["orders.id", "orders.user_id"]);
      expect(await rowColumnIds(page, "order_items")).toEqual([
        "order_items.id",
        "order_items.order_id",
        "order_items.product_id",
      ]);
      expect(await rowColumnIds(page, "users")).toEqual(["users.id"]);
      const keysBox = await boxOf(card(page, "users"));
      expect({ x: keysBox.x, y: keysBox.y }).toEqual({ x: usersBox.x, y: usersBox.y });
      expect(keysBox.height).toBeLessThan(usersBox.height);

      // Table names only: every table is its header, with its column count.
      await showColumns(page, "Table names only");
      await expect(page.locator("[data-table-node] [data-column-row]")).toHaveCount(0);
      await expect(card(page, "users").locator("[data-collapsed-count]")).toHaveText("5 cols");
      await expect(card(page, "orders").locator("[data-collapsed-count]")).toHaveText("6 cols");
      await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);

      // Every column again; nothing was changed in the diagram, so there is nothing to undo.
      await showColumns(page, "Every column");
      await expect(rowsOf(page, "orders")).toHaveCount(6);
      await expect(rowsOf(page, "users")).toHaveCount(5);
      expect(await boxOf(card(page, "users"))).toEqual(usersBox);
      await expect(
        page
          .getByRole("toolbar", { name: "Canvas controls" })
          .getByRole("button", { name: "Undo" }),
      ).toBeDisabled();
    });

    test(`CV-22.1 a line to a column not drawn meets its table's first row, or its header under Table names only (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      // A line between two columns that are not keys: orders.status to users.email.
      const linesBefore = await lineIds(page);
      const statusRow = card(page, "orders").locator('[data-column-row="orders.status"]');
      await statusRow.hover();
      const handle = await boxOf(
        statusRow.locator(".svelte-flow__handle-left, [data-connection-handle]").first(),
      );
      const emailRow = await boxOf(card(page, "users").locator('[data-column-row="users.email"]'));
      await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
      await page.mouse.down();
      await page.mouse.move(emailRow.x + emailRow.width / 2, emailRow.y + emailRow.height / 2, {
        steps: 10,
      });
      await page.mouse.up();
      await expect.poll(async () => (await lineIds(page)).length).toBe(linesBefore.length + 1);
      const newLineId = (await lineIds(page)).find((lineId) => !linesBefore.includes(lineId))!;
      expect(await isOnHeader(page, "users", await lineEndAt(page, newLineId, "users"))).toBe(
        false,
      );

      // Keys only hides users.email: the line meets users at its first row, the id row, as the
      // design preview draws it; a line to a key column still meets its own row.
      await showColumns(page, "Keys only");
      await expect(rowsOf(page, "users")).toHaveCount(1);
      const idRow = await boxOf(card(page, "users").locator('[data-column-row="users.id"]'));
      await expect
        .poll(async () => {
          const end = await lineEndAt(page, newLineId, "users");
          return Math.abs(end.y - (idRow.y + idRow.height / 2));
        })
        .toBeLessThan(1.5);
      const keyLineId = "orders.user_id->users.id";
      expect(await isOnHeader(page, "users", await lineEndAt(page, keyLineId, "users"))).toBe(
        false,
      );

      // Table names only: every line meets the headers.
      await showColumns(page, "Table names only");
      await expect
        .poll(async () => isOnHeader(page, "users", await lineEndAt(page, keyLineId, "users")))
        .toBe(true);
      expect(await isOnHeader(page, "users", await lineEndAt(page, newLineId, "users"))).toBe(true);
      expect(await isOnHeader(page, "orders", await lineEndAt(page, keyLineId, "orders"))).toBe(
        true,
      );
    });

    /** Picks a line label choice in the canvas `...` menu (RL-10.3). */
    async function labelLines(
      page: Page,
      name: "No labels" | "Kind (1:1, N:1)" | "Constraint name",
    ) {
      await page.getByRole("button", { name: "More canvas options" }).click();
      const item = page.getByRole("menuitemradio", { name });
      await item.click();
      await expect(item).toBeHidden();
    }
    const lineLabel = (page: Page, relationshipId: string) =>
      page.locator(`[data-line-label="${relationshipId}"]`);
    /** How far a label's centre is from its line, in page pixels. */
    async function labelDistanceFromLine(page: Page, relationshipId: string) {
      const labelBox = await boxOf(lineLabel(page, relationshipId));
      const centre = { x: labelBox.x + labelBox.width / 2, y: labelBox.y + labelBox.height / 2 };
      return lineHitPath(page, relationshipId).evaluate((element, point) => {
        const path = element as SVGPathElement;
        const matrix = path.getScreenCTM()!;
        const length = path.getTotalLength();
        let nearest = Number.POSITIVE_INFINITY;
        for (let along = 0; along <= length; along += 0.5) {
          const onPath = path.getPointAtLength(along);
          const x = onPath.x * matrix.a + onPath.y * matrix.c + matrix.e;
          const y = onPath.x * matrix.b + onPath.y * matrix.d + matrix.f;
          nearest = Math.min(nearest, Math.hypot(x - point.x, y - point.y));
        }
        return nearest;
      }, centre);
    }
    const undoButton = (page: Page) =>
      page.getByRole("toolbar", { name: "Canvas controls" }).getByRole("button", { name: "Undo" });

    test(`RL-10.3 lines have no labels until the canvas menu picks them, and No labels takes them away (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.getByRole("button", { name: "More canvas options" }).click();
      await expect(page.getByRole("menuitemradio", { name: "No labels" })).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await page.keyboard.press("Escape");
      await expect(page.locator("[data-line-label]")).toHaveCount(0);

      await labelLines(page, "Kind (1:1, N:1)");
      await expect(page.locator("[data-line-label]")).toHaveCount(await lines(page).count());
      await labelLines(page, "No labels");
      await expect(page.locator("[data-line-label]")).toHaveCount(0);
      await expect(undoButton(page)).toBeDisabled();
    });

    test(`RL-10.3 the canvas menu labels every line with its kind, 1:1 or N:1, by its middle (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await labelLines(page, "Kind (1:1, N:1)");
      await expect(page.locator("[data-line-label]")).toHaveCount(await lines(page).count());
      await expect(lineLabel(page, "orders.user_id->users.id")).toHaveText("N:1");
      await expect(lineLabel(page, "user_profiles.user_id->users.id")).toHaveText("1:1");
      for (const relationshipId of [
        "orders.user_id->users.id",
        "user_profiles.user_id->users.id",
      ]) {
        expect(await labelDistanceFromLine(page, relationshipId)).toBeLessThan(1.5);
      }
      // Only the drawing changes: nothing was changed in the diagram, so nothing to undo.
      await expect(undoButton(page)).toBeDisabled();
    });

    test(`RL-10.3 the canvas menu labels every line with its constraint name, the dialect's default naming (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await labelLines(page, "Constraint name");
      await expect(page.locator("[data-line-label]")).toHaveCount(await lines(page).count());
      // The sample is PostgreSQL and its foreign keys have no names: `<table>_<column>_fkey`.
      await expect(lineLabel(page, "orders.user_id->users.id")).toHaveText("orders_user_id_fkey");
      await expect(lineLabel(page, "user_profiles.user_id->users.id")).toHaveText(
        "user_profiles_user_id_fkey",
      );
      expect(await labelDistanceFromLine(page, "orders.user_id->users.id")).toBeLessThan(1.5);
      await expect(undoButton(page)).toBeDisabled();
    });

    test(`RL-10.3 a selected table covers a line label it overlaps, an unselected one does not, as in the design preview (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await labelLines(page, "Kind (1:1, N:1)");
      const relationshipId = "orders.user_id->users.id";
      const labelCentre = async () => {
        const box = await boxOf(lineLabel(page, relationshipId));
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      // audit_events has no lines, so moving it over the label leaves every line where it is.
      const start = await labelCentre();
      const auditHeader = await boxOf(header(page, "audit_events"));
      const grab = { x: auditHeader.x + 40, y: auditHeader.y + 12 };
      await page.mouse.move(grab.x, grab.y);
      await page.mouse.down();
      await page.mouse.move(start.x, start.y - 24, { steps: 12 });
      await page.mouse.up();
      const centre = await labelCentre();
      const auditBox = await boxOf(card(page, "audit_events"));
      expect(centre.x).toBeGreaterThan(auditBox.x + 8);
      expect(centre.x).toBeLessThan(auditBox.x + auditBox.width - 8);
      expect(centre.y).toBeGreaterThan(auditBox.y + 8);
      expect(centre.y).toBeLessThan(auditBox.y + auditBox.height - 8);
      // What is drawn on top at the label's centre (the label takes no pointer, so it is let
      // take one here to be found).
      await page.addStyleTag({ content: "[data-line-label] { pointer-events: auto !important; }" });
      const topmostAtLabel = () =>
        page.evaluate(({ x, y }) => {
          const element = document.elementFromPoint(x, y);
          if (element?.closest("[data-line-label]")) {
            return "label";
          }
          return element?.closest("[data-table-node]")?.getAttribute("data-table-node") ?? null;
        }, centre);
      const spot = await emptyCanvasPoint(page);
      await page.mouse.click(spot.x, spot.y);
      await expect(card(page, "audit_events")).not.toHaveClass(/ring-2/);
      await expect.poll(topmostAtLabel).toBe("label");
      await clickHeader(page, "audit_events");
      await expect(card(page, "audit_events")).toHaveClass(/ring-2/);
      await expect.poll(topmostAtLabel).toBe("audit_events");
    });

    const lineTooltip = (page: Page) => page.locator("[data-line-hover-label]");
    const isLineHighlighted = (page: Page, relationshipId: string) =>
      drawnLine(page, relationshipId).evaluate((line) => line.classList.contains("text-blueprint"));
    const isRowHighlighted = (page: Page, tableId: string, columnId: string) =>
      card(page, tableId)
        .locator(`[data-column-row="${columnId}"]`)
        .evaluate((row) => row.classList.contains("is-relationship-end"));
    /** Moves the pointer onto a line from a little above, so the line sees it arrive. */
    async function hoverLine(page: Page, point: { x: number; y: number }) {
      await page.mouse.move(point.x, point.y - 30);
      await page.mouse.move(point.x, point.y, { steps: 5 });
    }

    test(`RL-04.3 hovering a line highlights it and its two columns and shows a tooltip by the pointer naming both ends and the kind (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const relationshipId = "orders.user_id->users.id";
      await expect(lineTooltip(page)).toHaveCount(0);
      expect(await isLineHighlighted(page, relationshipId)).toBe(false);
      expect(await isRowHighlighted(page, "orders", "orders.user_id")).toBe(false);

      const point = await exposedLinePoint(page, relationshipId);
      await hoverLine(page, point);
      await expect(lineTooltip(page)).toHaveText("orders.user_id → users.id (N:1)");
      await expect(lineTooltip(page)).toHaveAttribute("role", "tooltip");
      // Just right of and below the pointer.
      const tooltipBox = await boxOf(lineTooltip(page));
      expect(Math.abs(tooltipBox.x - (point.x + 14))).toBeLessThanOrEqual(1);
      expect(Math.abs(tooltipBox.y - (point.y + 14))).toBeLessThanOrEqual(1);
      expect(await isLineHighlighted(page, relationshipId)).toBe(true);
      expect(await isRowHighlighted(page, "orders", "orders.user_id")).toBe(true);
      expect(await isRowHighlighted(page, "users", "users.id")).toBe(true);
      // Another line's columns are not.
      expect(await isRowHighlighted(page, "user_profiles", "user_profiles.user_id")).toBe(false);

      // It follows the pointer along the line.
      const along = await linePoint(page, relationshipId, 0.4);
      await page.mouse.move(along.x, along.y, { steps: 3 });
      if (
        await lineHitPath(page, relationshipId).evaluate(
          (element, { x, y }) => document.elementFromPoint(x, y) === element,
          along,
        )
      ) {
        await expect
          .poll(async () => Math.round((await boxOf(lineTooltip(page))).x - along.x))
          .toBe(14);
      }

      // Leaving the line takes it all away.
      const spot = await emptyCanvasPoint(page);
      await page.mouse.move(spot.x, spot.y, { steps: 5 });
      await expect(lineTooltip(page)).toHaveCount(0);
      expect(await isLineHighlighted(page, relationshipId)).toBe(false);
      expect(await isRowHighlighted(page, "orders", "orders.user_id")).toBe(false);
      expect(await isRowHighlighted(page, "users", "users.id")).toBe(false);

      // A one to one line names its kind 1:1.
      await hoverLine(page, await exposedLinePoint(page, "user_profiles.user_id->users.id"));
      await expect(lineTooltip(page)).toHaveText("user_profiles.user_id → users.id (1:1)");
      expect(await isRowHighlighted(page, "user_profiles", "user_profiles.user_id")).toBe(true);
      // Hovering changes nothing in the diagram.
      await expect(undoButton(page)).toBeDisabled();
    });

    test(`RL-04.3 no line tooltip shows while a line is dragged or a lasso is drawn across lines (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const relationshipId = "orders.user_id->users.id";
      const point = await exposedLinePoint(page, relationshipId);
      await hoverLine(page, point);
      await expect(lineTooltip(page)).toBeVisible();
      // Dragging the line: no tooltip while it moves, the bend undone after.
      await page.mouse.down();
      await page.mouse.move(point.x, point.y + 60, { steps: 8 });
      await expect(lineTooltip(page)).toHaveCount(0);
      await page.mouse.move(point.x + 10, point.y + 72, { steps: 3 });
      await expect(lineTooltip(page)).toHaveCount(0);
      await page.mouse.up();
      await page.keyboard.press("Escape");
      await page.keyboard.press("ControlOrMeta+z");

      // A lasso from empty canvas ending on a line.
      const spot = await emptyCanvasPoint(page);
      await page.mouse.move(spot.x, spot.y, { steps: 3 });
      await expect(lineTooltip(page)).toHaveCount(0);
      const target = await exposedLinePoint(page, "user_profiles.user_id->users.id");
      await page.keyboard.down("Shift");
      await page.mouse.down();
      await page.mouse.move(target.x, target.y, { steps: 12 });
      await page.mouse.move(target.x + 2, target.y, { steps: 2 });
      await expect(lineTooltip(page)).toHaveCount(0);
      await page.mouse.up();
      await page.keyboard.up("Shift");
    });

    test(`CV-23.1 a table the Issues panel lists shows a warning badge with its count, and the badge opens the Issues panel (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const issuesToggle = page.getByRole("button", { name: "Toggle the right panel" });
      if ((await issuesToggle.getAttribute("aria-pressed")) === "true") {
        await issuesToggle.click();
      }
      const issuesPanel = page.getByRole("tabpanel", { name: "Issues" });
      await expect(issuesPanel).toHaveCount(0);
      const badge = card(page, "users").locator('[data-issue-badge="users"]');
      await expect(badge).toHaveCount(0);

      // A type neither page knows is an issue on both: one for users.email, then one for
      // users.phone, each typed in the Tables list the double-click opens (NV-02.4).
      for (const [columnId, expectedCount] of [
        ["users.email", "1"],
        ["users.phone", "2"],
      ] as const) {
        await card(page, "users").locator(`[data-column-row="${columnId}"]`).dblclick();
        const typeField = page.locator(`[data-column-type="${columnId}"]`);
        await typeField.fill("geopoint");
        await typeField.press("Enter");
        await expect(badge).toHaveText(expectedCount);
      }
      await expect(badge).toHaveAttribute("title", "2 issues: click to open the Issues panel");
      await expect(issuesPanel).toHaveCount(0);

      await badge.click();
      await expect(issuesPanel).toBeVisible();
      await expect(issuesPanel.locator("li", { hasText: "users.email" })).toContainText("geopoint");
      await expect(issuesPanel.locator("li", { hasText: "users.phone" })).toContainText("geopoint");
      await expect(
        issuesPanel.getByRole("button", { name: "Show on canvas: users" }).first(),
      ).toBeVisible();
    });

    test(`TB-11.3 a selected table resizes from its corner, not from a row's edge (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      const before = await boxOf(card(page, "users"));
      const lastRow = await boxOf(card(page, "users").locator("[data-column-row]").last());
      await page.mouse.move(before.x + before.width, lastRow.y + lastRow.height / 2);
      await page.mouse.down();
      await page.mouse.move(before.x + before.width + 60, lastRow.y + lastRow.height / 2, {
        steps: 4,
      });
      await page.mouse.up();
      expect(Math.round((await boxOf(card(page, "users"))).width)).toBe(Math.round(before.width));
      const corner = await boxOf(
        card(page, "users").locator('[data-table-resize-corner="right"]').last(),
      );
      await page.mouse.move(corner.x + 4, corner.y + 4);
      await page.mouse.down();
      await page.mouse.move(corner.x + 64, corner.y + 4, { steps: 4 });
      await page.mouse.up();
      await expect
        .poll(async () => (await boxOf(card(page, "users"))).width)
        .toBeGreaterThan(before.width + 20);
    });
  });
}

test("SE-05.1 the right-click menus of a table, several tables, a group, a note and the canvas offer the design preview's items", async ({
  browser,
}) => {
  const menuItems: Record<Side, Record<string, string[]>> = { preview: {}, real: {} };
  for (const side of sides) {
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    const page = await context.newPage();
    await openSample(page, side);
    const menu = page.locator("[data-canvas-context-menu]");
    const readItems = async (name: string) => {
      await expect(menu).toBeVisible();
      menuItems[side][name] = (await menu.getByRole("menuitem").allInnerTexts()).map((text) =>
        text.split("\n")[0]!.trim(),
      );
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
    };
    await card(page, "users").locator("[data-column-row]").first().click({ button: "right" });
    await readItems("table");
    // order_items is under the open Issues panel at 100%.
    await closeIssuesPanel(page);
    await clickHeader(page, "orders");
    await clickHeader(page, "order_items", ["Shift"]);
    await card(page, "order_items").locator("[data-column-row]").first().click({ button: "right" });
    await readItems("tables");
    // The several tables stay selected (SE-05.4).
    await expect(selectedTables(page).getByRole("heading")).toHaveText("2 tables selected");
    // The fit-to-view margin keeps the canvas's top-left corner empty.
    const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
    await page.mouse.click(canvasBox.x + 12, canvasBox.y + 60, { button: "right" });
    await readItems("canvas");
    const salesHeader = await groupHeaderPoint(page, "sales");
    await page.mouse.click(salesHeader.x, salesHeader.y, { button: "right" });
    await readItems("group");
    await page.locator('[data-note-node="note-ungrouped"]').click({ button: "right" });
    await readItems("note");
    await context.close();
  }
  for (const [name, items] of Object.entries(menuItems.preview)) {
    expect(menuItems.real[name], `the ${name} menu`).toEqual(items);
  }
  // Collapse, Lock and Focus (TB-13, TB-14, CV-21), where the preview offers them.
  for (const side of sides) {
    expect(menuItems[side].table, `${side} table menu`).toEqual(
      expect.arrayContaining(["Collapse", "Lock in place", "Focus on it"]),
    );
    expect(menuItems[side].tables, `${side} several-tables menu`).toEqual(
      expect.arrayContaining(["Collapse", "Lock in place"]),
    );
    expect(menuItems[side].group, `${side} group menu`).toEqual(
      expect.arrayContaining(["Lock its tables"]),
    );
  }
});

test("CV-17.1 Fit to view and zoom to selection leave the design preview's margins and put the diagram in the same place at the same zoom", async ({
  browser,
}) => {
  type FittedView = { zoomText: string; tables: Record<string, ScreenPlace> };
  type ScreenPlace = { x: number; y: number; width: number };
  // A large window (the sample fits above 45%), a small one (fit stops at 45%) and zoom to
  // selection of one table, read on each page relative to the canvas's top left.
  const windows = [
    { width: 2400, height: 1400 },
    { width: 1100, height: 700 },
  ];
  const views: Record<Side, FittedView[]> = { preview: [], real: [] };
  for (const side of sides) {
    for (const window of windows) {
      // Opened in the usual window, where the real canvas draws the whole sample (it draws only
      // the tables near the view), then resized for the fit.
      const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
      const page = await context.newPage();
      await openSample(page, side);
      await page.setViewportSize(window);
      const controls = page.getByRole("toolbar", { name: "Canvas controls" });
      const readView = async (): Promise<FittedView> => {
        const firstTable = page.locator("[data-table-node]").first();
        await waitUntilStill(firstTable);
        const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
        const tables = await page.locator("[data-table-node]").evaluateAll(
          (elements, origin) =>
            Object.fromEntries(
              elements.map((element) => {
                const rectangle = element.getBoundingClientRect();
                return [
                  (element as HTMLElement).dataset.tableNode ?? "",
                  {
                    x: rectangle.x - origin.x,
                    y: rectangle.y - origin.y,
                    width: rectangle.width,
                  },
                ];
              }),
            ),
          { x: canvasBox.x, y: canvasBox.y },
        );
        return {
          zoomText: ((await page.locator("[data-zoom-level]").textContent()) ?? "").trim(),
          tables,
        };
      };
      await controls.getByRole("button", { name: "Fit to view" }).click();
      views[side].push(await readView());
      if (window === windows[0]) {
        await clickHeader(page, "orders");
        await page.keyboard.press("Shift+2");
        views[side].push(await readView());
      }
      await context.close();
    }
  }
  const names = ["fit in a large window", "zoom to orders", "fit in a small window"];
  expect(views.real).toHaveLength(names.length);
  views.preview.forEach((previewView, index) => {
    const realView = views.real[index]!;
    expect(realView.zoomText, `${names[index]}: zoom`).toBe(previewView.zoomText);
    // The real canvas draws only the tables near the view; each one it draws is where the
    // preview draws it.
    const drawnTableIds = Object.keys(realView.tables).filter((id) => previewView.tables[id]);
    expect(drawnTableIds.length, `${names[index]}: tables on both`).toBeGreaterThan(0);
    for (const tableId of drawnTableIds) {
      const previewPlace = previewView.tables[tableId]!;
      const realPlace = realView.tables[tableId]!;
      const label = `${names[index]}: ${tableId}`;
      expect(Math.abs(realPlace.x - previewPlace.x), `${label} left`).toBeLessThanOrEqual(1.5);
      expect(Math.abs(realPlace.y - previewPlace.y), `${label} top`).toBeLessThanOrEqual(1.5);
      expect(Math.abs(realPlace.width - previewPlace.width), `${label} width`).toBeLessThanOrEqual(
        1,
      );
    }
  });
});

// On a phone (touch, small screen) the same gestures work on both canvases: a tap selects a
// table and shows its corner marks, a tap on empty canvas clears it, and the right-click menu
// opens from a long press's context menu event.
for (const side of sides) {
  test.describe(`on a phone, the ${side} canvas`, () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test(`SE-09.1 a tap selects a table with its corner marks, and a tap on empty canvas clears it (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await card(page, "audit_events")
        .locator(".table-header")
        .tap({ position: { x: 30, y: 12 } });
      await expect(card(page, "audit_events")).toHaveClass(/ring-2/);
      await expect(card(page, "audit_events").locator("[data-table-resize-corner]")).toHaveCount(4);
      const empty = await emptyCanvasPoint(page);
      await page.touchscreen.tap(empty.x, empty.y);
      await expect(card(page, "audit_events")).not.toHaveClass(/ring-2/);
    });

    test(`SE-05.1 a long press's context menu opens the table's menu (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await card(page, "audit_events")
        .locator("[data-column-row]")
        .first()
        .dispatchEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 });
      await expect(
        page.locator("[data-canvas-context-menu]").getByRole("menuitem", { name: /^Copy/ }),
      ).toBeVisible();
    });
  });
}

// Groups and notes behave on the real canvas as in the design preview (GR, SN, CV-13; owner,
// 2026-12-02): the same presses, drags, keys and toolbars on both pages.
for (const side of sides) {
  test.describe(`groups and notes on the ${side} canvas`, () => {
    const notifications = (page: Page) => page.getByRole("region", { name: /^Notifications/ });

    async function selectGroup(page: Page, groupId: string) {
      const point = await groupHeaderPoint(page, groupId);
      await page.mouse.click(point.x, point.y);
      await expect(groupHeader(page, groupId)).toHaveAttribute("aria-pressed", "true");
    }

    test(`GR-09.1 selecting a group shows its palette toggle, which opens and closes its toolbar with the 12 colors, Rename and Delete (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const toggle = page.locator('button[data-group-controls="sales"]');
      await expect(toggle).toHaveCount(0);
      await selectGroup(page, "sales");
      await expect(toggle).toBeVisible();
      await toggle.click();
      const toolbar = page.locator('[role="toolbar"][data-group-controls="sales"]');
      await expect(toolbar.getByRole("radio")).toHaveCount(12);
      await expect(toolbar.getByRole("radio", { checked: true })).toHaveAccessibleName("Teal");
      await expect(toolbar.getByRole("button", { name: "Rename group" })).toBeVisible();
      await expect(toolbar.getByRole("button", { name: "Delete group" })).toBeVisible();
      await toggle.click();
      await expect(toolbar).toHaveCount(0);
    });

    test(`GR-09.2 a toolbar color recolors the group as one undo step, and its name field opens from a double-click, Rename and F2 (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await selectGroup(page, "sales");
      await page.locator('button[data-group-controls="sales"]').click();
      await page
        .locator('[role="toolbar"][data-group-controls="sales"]')
        .getByRole("radio", { name: "Rose" })
        .click();
      await expect(groupRegion(page, "sales")).toHaveAttribute("style", /--table-rose/);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(groupRegion(page, "sales")).toHaveAttribute("style", /--table-teal/);
      await expect(
        notifications(page).getByText("Undone: Group Sales color changed to rose"),
      ).toBeVisible();

      // Double-click: the name selected; Enter saves.
      const point = await groupHeaderPoint(page, "sales");
      await page.mouse.dblclick(point.x, point.y);
      const nameField = groupRegion(page, "sales").getByRole("textbox", { name: "Group name" });
      await expect(nameField).toBeFocused();
      expect(
        await nameField.evaluate(
          (input: HTMLInputElement) => input.selectionEnd! - input.selectionStart!,
        ),
      ).toBe("Sales".length);
      await page.keyboard.type("Orders");
      await page.keyboard.press("Enter");
      await expect(groupHeader(page, "sales")).toContainText("Orders");
      // Escape cancels; an empty name keeps the old one.
      await groupHeader(page, "sales").focus();
      await page.keyboard.press("F2");
      await expect(nameField).toBeFocused();
      await page.keyboard.type("Nothing");
      await page.keyboard.press("Escape");
      await expect(groupHeader(page, "sales")).toContainText("Orders");
      await selectGroup(page, "sales");
      // The toolbar stays open from before, as in the preview.
      await expect(page.locator('button[data-group-controls="sales"]')).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await page
        .locator('[role="toolbar"][data-group-controls="sales"]')
        .getByRole("button", { name: "Rename group" })
        .click();
      await expect(nameField).toBeFocused();
      await page.keyboard.press("Delete");
      await page.keyboard.press("Enter");
      await expect(groupHeader(page, "sales")).toContainText("Orders");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(groupHeader(page, "sales")).toContainText("Sales");
    });

    test(`GR-03.1 dragging a group's header moves all its tables as one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const ordersBefore = await boxOf(card(page, "orders"));
      const orderItemsBefore = await boxOf(card(page, "order_items"));
      const point = await groupHeaderPoint(page, "sales");
      await page.mouse.move(point.x, point.y);
      await page.mouse.down();
      await page.mouse.move(point.x + 60, point.y + 50, { steps: 6 });
      await page.mouse.up();
      const ordersAfter = await boxOf(card(page, "orders"));
      const orderItemsAfter = await boxOf(card(page, "order_items"));
      expect(ordersAfter.x - ordersBefore.x).toBeGreaterThan(30);
      // Each table lands on the grid, so the two moves match to within a pixel or two.
      expect(
        Math.abs(orderItemsAfter.x - orderItemsBefore.x - (ordersAfter.x - ordersBefore.x)),
      ).toBeLessThanOrEqual(3);
      expect(
        Math.abs(orderItemsAfter.y - orderItemsBefore.y - (ordersAfter.y - ordersBefore.y)),
      ).toBeLessThanOrEqual(3);
      await expect(groupHeader(page, "sales")).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(notifications(page).getByText("Undone: Group moved")).toBeVisible();
      await expect
        .poll(async () => JSON.stringify(await boxOf(card(page, "order_items"))))
        .toBe(JSON.stringify(orderItemsBefore));
    });

    test(`GR-01.1 dragging a table out of its group's area keeps it in the group, and the area follows it (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const regionBefore = await boxOf(groupRegion(page, "sales"));
      const header = await boxOf(card(page, "orders").locator(".table-header"));
      await page.mouse.move(header.x + 40, header.y + 12);
      await page.mouse.down();
      await page.mouse.move(header.x + 40, header.y + 212, { steps: 8 });
      // The area grows with the table while it is dragged.
      await expect
        .poll(async () => (await boxOf(groupRegion(page, "sales"))).height)
        .toBeGreaterThan(regionBefore.height + 50);
      await page.mouse.up();
      await expect(groupHeader(page, "sales")).toContainText("2");
      // Still drawn around it after the drop.
      expect((await boxOf(groupRegion(page, "sales"))).height).toBeGreaterThan(
        regionBefore.height + 50,
      );
    });

    test(`GR-05.1 Delete in the group toolbar removes the group and keeps its tables; the Delete key on its focused header does nothing, as in the preview (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await selectGroup(page, "sales");
      await expect(groupHeader(page, "sales")).toBeFocused();
      await page.keyboard.press("Delete");
      await page.keyboard.press("Backspace");
      await expect(groupRegion(page, "sales")).toBeVisible();
      await page.locator('button[data-group-controls="sales"]').click();
      await page
        .locator('[role="toolbar"][data-group-controls="sales"]')
        .getByRole("button", { name: "Delete group" })
        .click();
      await expect(groupRegion(page, "sales")).toHaveCount(0);
      await expect(card(page, "orders")).toBeVisible();
      await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(groupRegion(page, "sales")).toBeVisible();
      await expect(
        notifications(page).getByText("Undone: Group Sales removed, its tables kept"),
      ).toBeVisible();
    });

    test(`GR-01.2 Group in the toolbar wraps the selected tables in a new group, selected, in the next free color (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await page.getByRole("button", { name: "Group", exact: true }).click();
      const added = page.locator("[data-group-header][aria-pressed=true]");
      await expect(added).toContainText("Group 7");
      // The sample's last group is cyan; the next free palette color is teal's neighbour green.
      const addedId = await added.getAttribute("data-group-header");
      await expect(groupRegion(page, addedId!)).toHaveAttribute("style", /--table-green/);
      // Accounts lost its only table, so it is no longer drawn.
      await expect(groupRegion(page, "accounts")).toHaveCount(0);
    });

    test(`GR-07.1 Ctrl/Cmd+G groups the selected tables (${side})`, async ({ page }) => {
      await openSample(page, side);
      await clickHeader(page, "orders");
      await clickHeader(page, "users", ["Shift"]);
      await page.keyboard.press("ControlOrMeta+g");
      const added = page.locator("[data-group-header][aria-pressed=true]");
      await expect(added).toContainText("Group 7");
      await expect(added).toContainText("2");
    });

    test(`GR-02.1 Move to group in a table's menu moves it into another group, and out of any, one undo step each (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const menu = page.locator("[data-canvas-context-menu]");
      await card(page, "users").locator("[data-column-row]").first().click({ button: "right" });
      await menu.getByRole("menuitem", { name: "Move to group" }).click();
      await page.getByRole("menuitem", { name: "Sales" }).click();
      await expect(groupHeader(page, "sales")).toContainText("3");
      await expect(groupRegion(page, "accounts")).toHaveCount(0);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(groupHeader(page, "sales")).toContainText("2");
      await expect(groupRegion(page, "accounts")).toBeVisible();
    });

    test(`GR-09.3 selecting a group shows its settings in the Inspector: name, 12 colors, its tables and Delete group, which keeps them (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await selectGroup(page, "sales");
      await expect(page.getByRole("tab", { name: "Inspector" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      const settings = page.getByRole("region", { name: "Group settings" });
      await expect(settings.getByRole("textbox", { name: "Group name" })).toHaveValue("Sales");
      await expect(settings.getByRole("radio")).toHaveCount(12);
      await expect(settings.getByRole("radio", { checked: true })).toHaveAccessibleName("Teal");
      await settings.getByRole("textbox", { name: "Group name" }).fill("Orders");
      await settings.getByRole("textbox", { name: "Group name" }).press("Tab");
      await expect(groupHeader(page, "sales")).toContainText("Orders");
      await settings.getByRole("radio", { name: "Violet" }).check({ force: true });
      await expect(groupRegion(page, "sales")).toHaveAttribute("style", /--table-violet/);
      await expect(
        settings.getByRole("button", { name: /^Locate / }).allInnerTexts(),
      ).resolves.toEqual(["orders", "order_items"]);
      await settings.getByRole("button", { name: "Locate orders" }).click();
      await expect(card(page, "orders")).toHaveClass(/ring-2/);
      await waitUntilStill(groupHeader(page, "sales"));
      await selectGroup(page, "sales");
      await page
        .getByRole("region", { name: "Group settings" })
        .getByRole("button", { name: "Delete group" })
        .click();
      await expect(groupRegion(page, "sales")).toHaveCount(0);
      await expect(card(page, "orders")).toBeVisible();
    });

    test(`SE-06.2 the several-tables Group field moves them all into a group, or out of any, as one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      await clickHeader(page, "users");
      await clickHeader(page, "orders", ["Shift"]);
      const groupField = selectedTables(page).getByRole("combobox", { name: "Group" });
      await groupField.selectOption({ label: "Catalog" });
      await expect(groupHeader(page, "catalog")).toContainText("5");
      await expect(groupRegion(page, "accounts")).toHaveCount(0);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(groupHeader(page, "catalog")).toContainText("3");
      await expect(groupRegion(page, "accounts")).toBeVisible();
      await clickHeader(page, "users");
      await clickHeader(page, "products", ["Shift"]);
      await selectedTables(page)
        .getByRole("combobox", { name: "Group" })
        .selectOption({ label: "No group" });
      await expect(groupRegion(page, "accounts")).toHaveCount(0);
      await expect(groupHeader(page, "catalog")).toContainText("2");
    });

    test(`GR-02.1 a table's Group field in the Inspector moves it into another group (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await page.getByRole("tab", { name: "Inspector" }).click();
      const settings = page.getByRole("region", { name: "Table settings" });
      await expect(settings.getByRole("combobox", { name: "Group" })).toHaveValue("accounts");
      await settings.getByRole("combobox", { name: "Group" }).selectOption({ label: "Sales" });
      await expect(groupHeader(page, "sales")).toContainText("3");
      await expect(groupRegion(page, "accounts")).toHaveCount(0);
      // No group in the field takes it out of any group.
      await settings.getByRole("combobox", { name: "Group" }).selectOption({ label: "No group" });
      await expect(groupHeader(page, "sales")).toContainText("2");
      await expect(groupRegion(page, "accounts")).toHaveCount(0);
    });

    /** Opens a table's right-click menu from one of its rows and picks Move to group's item. */
    async function moveWithTableMenu(page: Page, tableId: string, itemName: string) {
      await card(page, tableId).locator("[data-column-row]").first().click({ button: "right" });
      await page
        .locator("[data-canvas-context-menu]")
        .getByRole("menuitem", { name: "Move to group" })
        .click();
      await page.getByRole("menuitem", { name: itemName }).click();
    }

    /**
     * A group's folder in the Tables list, named with its table count: the count of a group that
     * may lie outside the real canvas's view, which draws only what is in view.
     */
    const groupFolder = (page: Page, groupName: string, tableCount: number) =>
      page.getByRole("region", {
        name: `Group ${groupName}, ${tableCount} ${tableCount === 1 ? "table" : "tables"}`,
        exact: true,
      });
    const groupFolders = (page: Page) => page.locator("[data-group-folder]");
    /** Shows the Tables list (selecting a group shows the Inspector) and finds a group's folder. */
    async function expectFolder(page: Page, groupName: string, tableCount: number) {
      await page.getByRole("tab", { name: "Tables" }).click();
      await expect(groupFolder(page, groupName, tableCount)).toBeVisible();
    }
    async function expectFolderCount(page: Page, folderCount: number) {
      await page.getByRole("tab", { name: "Tables" }).click();
      await expect(groupFolders(page)).toHaveCount(folderCount);
    }

    test(`GR-02.1 a table's menu takes it out of any group (No group) or into a new group (New group), one undo step each (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await moveWithTableMenu(page, "orders", "No group");
      await expectFolder(page, "Sales", 1);
      await page.keyboard.press("ControlOrMeta+z");
      await expectFolder(page, "Sales", 2);

      await moveWithTableMenu(page, "orders", "New group");
      const added = page.locator("[data-group-header][aria-pressed=true]");
      await expect(added).toContainText("Group 7");
      await expect(added).toContainText("1");
      await expectFolder(page, "Group 7", 1);
      await expectFolder(page, "Sales", 1);
      await page.keyboard.press("ControlOrMeta+z");
      await expectFolderCount(page, 6);
      await expectFolder(page, "Sales", 2);
    });

    test(`GR-02.1 dragging a table into another group's area never changes its group (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const target = await boxOf(groupRegion(page, "sales"));
      const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
      const usersHeader = await boxOf(header(page, "users"));
      // The middle of the part of Sales's area on screen: at 100% the real canvas shows only its
      // left part beside the Issues panel, and a drop past the canvas's edge pans the view while
      // the pointer is held there, taking Users and Accounts out of sight.
      const visibleRight = Math.min(target.x + target.width, canvasBox.x + canvasBox.width);
      const visibleBottom = Math.min(target.y + target.height, canvasBox.y + canvasBox.height);
      await page.mouse.move(usersHeader.x + 40, usersHeader.y + 12);
      await page.mouse.down();
      await page.mouse.move((target.x + visibleRight) / 2, (target.y + visibleBottom) / 2, {
        steps: 10,
      });
      await page.mouse.up();
      await expectFolder(page, "Sales", 2);
      // Users stays in Accounts, whose area followed it.
      await expect(groupHeader(page, "accounts")).toContainText("1");
      const accounts = await boxOf(groupRegion(page, "accounts"));
      const usersAfter = await boxOf(card(page, "users"));
      expect(usersAfter.x).toBeGreaterThanOrEqual(accounts.x);
      expect(usersAfter.y).toBeGreaterThanOrEqual(accounts.y);
      expect(usersAfter.x + usersAfter.width).toBeLessThanOrEqual(accounts.x + accounts.width);
    });

    test(`GR-04.1 a table belongs to one group at a time, a group has no resize handles and never nests, and notes never join a group (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await expectFolderCount(page, 6);

      // A selected group: no resize handle or resize cursor anywhere on its area.
      await selectGroup(page, "catalog");
      const resizeCursors = await groupRegion(page, "catalog").evaluate((region) =>
        [region, ...region.querySelectorAll("*")].filter((element) =>
          /resize/.test(getComputedStyle(element).cursor),
        ),
      );
      expect(resizeCursors).toHaveLength(0);
      // Grouping a selected group makes no group inside it.
      await page.keyboard.press("ControlOrMeta+g");
      await expect(
        notifications(page).getByText("Select a table first, then make a group from it."),
      ).toBeVisible();
      await expectFolderCount(page, 6);

      // Into Catalog means out of Sales.
      await moveWithTableMenu(page, "orders", "Catalog");
      await expectFolder(page, "Catalog", 4);
      await expectFolder(page, "Sales", 1);

      // A note: no Move to group in its menu, Ctrl/Cmd+G makes no group.
      await note(page, "note-ungrouped").click({ button: "right" });
      const menu = page.locator("[data-canvas-context-menu]");
      await expect(menu.getByRole("menuitem").first()).toBeVisible();
      await expect(menu.getByRole("menuitem", { name: "Move to group" })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await note(page, "note-ungrouped").click();
      await page.keyboard.press("ControlOrMeta+g");
      await expectFolderCount(page, 6);
      // Dropped on a group's area, a note does not join it: the area keeps its size.
      const catalogBefore = await boxOf(groupRegion(page, "catalog"));
      const noteBox = await boxOf(note(page, "note-ungrouped"));
      await page.mouse.move(noteBox.x + 30, noteBox.y + 40);
      await page.mouse.down();
      await page.mouse.move(catalogBefore.x + 60, catalogBefore.y + 80, { steps: 10 });
      await page.mouse.up();
      await expect(note(page, "note-ungrouped")).toHaveAttribute("aria-pressed", "true");
      expect(await boxOf(groupRegion(page, "catalog"))).toEqual(catalogBefore);
      await expectFolder(page, "Catalog", 4);
    });

    test(`GR-05.1 a group's menu deletes it keeping its tables, as one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const point = await groupHeaderPoint(page, "sales");
      await page.mouse.click(point.x, point.y, { button: "right" });
      await page
        .locator("[data-canvas-context-menu]")
        .getByRole("menuitem", { name: "Delete group" })
        .click();
      await expect(groupRegion(page, "sales")).toHaveCount(0);
      await expect(card(page, "orders")).toBeVisible();
      await expect(card(page, "order_items")).toBeVisible();
      await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);
      await page.locator("body").press("ControlOrMeta+z");
      await expect(groupHeader(page, "sales")).toContainText("2");
    });

    test(`GR-05.1 Copy its tables in a group's menu and Ctrl/Cmd+C on a selected group copy its tables (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const point = await groupHeaderPoint(page, "sales");
      await page.mouse.click(point.x, point.y, { button: "right" });
      await page
        .locator("[data-canvas-context-menu]")
        .getByRole("menuitem", { name: "Copy its tables" })
        .click();
      await expect(notifications(page).getByText("Copied 2 items")).toBeVisible();
      await page.locator("body").press("ControlOrMeta+v");
      await expect(tableCount(page)).toContainText(/(^|\D)19 tables/);
      // The copies are selected, and land in the group as their originals.
      await expect(selectedTables(page)).toBeVisible();
      await expectFolder(page, "Sales", 4);

      await selectGroup(page, "sales");
      await page.keyboard.press("ControlOrMeta+c");
      await expect(notifications(page).getByText("Copied 4 items")).toBeVisible();
      await page.keyboard.press("ControlOrMeta+v");
      await expect(tableCount(page)).toContainText(/(^|\D)23 tables/);
      await expectFolder(page, "Sales", 8);
    });

    test(`GR-09.1 a selected group's palette toggle sits above the right end of its header, the same size on screen at every zoom (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await selectGroup(page, "sales");
      const toggle = page.locator('button[data-group-controls="sales"]');
      await expect(toggle).toBeVisible();
      const atFull = await boxOf(toggle);
      const regionAtFull = await boxOf(groupRegion(page, "sales"));
      /** Above the header, a small gap below the toggle, its right end on the region's. */
      const expectAboveRightEnd = (
        box: { x: number; y: number; width: number; height: number },
        region: { x: number; y: number; width: number },
      ) => {
        expect(Math.abs(box.x + box.width - (region.x + region.width))).toBeLessThanOrEqual(3);
        const gap = region.y - (box.y + box.height);
        expect(gap).toBeGreaterThanOrEqual(2);
        expect(gap).toBeLessThanOrEqual(10);
      };
      expectAboveRightEnd(atFull, regionAtFull);
      for (const [key, presses] of [
        ["-", 2],
        ["=", 4],
      ] as const) {
        for (let press = 0; press < presses; press += 1) {
          await page.keyboard.press(key);
        }
        await waitUntilStill(groupRegion(page, "sales"));
        const region = await boxOf(groupRegion(page, "sales"));
        if (key === "-") {
          expect(region.width).toBeLessThan(regionAtFull.width * 0.9);
        } else {
          expect(region.width).toBeGreaterThan(regionAtFull.width * 1.1);
        }
        await expect(toggle).toBeVisible();
        const box = await boxOf(toggle);
        expect(box.width).toBeCloseTo(atFull.width, 0);
        expect(box.height).toBeCloseTo(atFull.height, 0);
        expectAboveRightEnd(box, region);
      }
    });

    test(`SE-01.1 Shift-click on a group's header or a note selects it alone, as on a click (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await note(page, "note-ungrouped").click({ modifiers: ["Shift"] });
      await expect(note(page, "note-ungrouped")).toHaveAttribute("aria-pressed", "true");
      await expect(card(page, "users")).not.toHaveClass(/ring-2/);
      const point = await groupHeaderPoint(page, "sales");
      await page.keyboard.down("Shift");
      await page.mouse.click(point.x, point.y);
      await page.keyboard.up("Shift");
      await expect(groupHeader(page, "sales")).toHaveAttribute("aria-pressed", "true");
      await expect(note(page, "note-ungrouped")).toHaveAttribute("aria-pressed", "false");
    });

    test(`SE-03.1 a pasted copy of a table in a group lands in that group (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "orders");
      await page.keyboard.press("ControlOrMeta+c");
      await page.keyboard.press("ControlOrMeta+v");
      await expect(groupHeader(page, "sales")).toContainText("3");
      await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
    });

    test(`SE-09.1 Backspace deletes the selection, a note and a group too, but not while typing in a field (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await uncoverLowerRightTables(page);
      await clickHeader(page, "reviews");
      await page.keyboard.press("Backspace");
      await expect(card(page, "reviews")).toHaveCount(0);
      await note(page, "note-ungrouped").click();
      await page.keyboard.press("Backspace");
      await expect(note(page, "note-ungrouped")).toHaveCount(0);
      await page.getByRole("searchbox", { name: "Search tables" }).fill("users");
      await clickHeader(page, "users");
      await page.getByRole("searchbox", { name: "Search tables" }).focus();
      await page.keyboard.press("Backspace");
      await expect(card(page, "users")).toBeVisible();
      await expect(page.getByRole("searchbox", { name: "Search tables" })).toHaveValue("user");
    });

    test(`SE-04.2 an edit in a text field is one undo step when it is left (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await selectGroup(page, "sales");
      const nameField = page
        .getByRole("region", { name: "Group settings" })
        .getByRole("textbox", { name: "Group name" });
      await nameField.click();
      await nameField.press("End");
      await nameField.pressSequentially(" team");
      await nameField.press("Tab");
      await expect(groupHeader(page, "sales")).toContainText("Sales team");
      await page.locator("body").press("ControlOrMeta+z");
      await expect(groupHeader(page, "sales")).toContainText("Sales");
      await expect(groupHeader(page, "sales")).not.toContainText("team");
    });

    test(`CO-12.3 a group's area follows its tables when comments make them taller (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const before = await boxOf(groupRegion(page, "accounts"));
      await page.getByRole("button", { name: /^Show comments/ }).click();
      await expect(card(page, "users").locator("[data-table-comment]")).toBeVisible();
      await expect
        .poll(async () => (await boxOf(groupRegion(page, "accounts"))).height)
        .toBeGreaterThan(before.height + 10);
      const region = await boxOf(groupRegion(page, "accounts"));
      const users = await boxOf(card(page, "users"));
      expect(region.y + region.height).toBeGreaterThan(users.y + users.height);
    });

    test(`SN-01.1 N adds a note in the middle of the view, open for writing; leaving it saves the text as one undo step (${side})`, async ({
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
      const spot = await emptyCanvasPoint(page);
      await page.mouse.click(spot.x, spot.y);
      await expect(page.locator("[data-note-node]", { hasText: "Ship on Fridays" })).toBeVisible();
      await page.keyboard.press("ControlOrMeta+z");
      await expect(notifications(page).getByText("Undone: Note edited")).toBeVisible();
      await expect(page.locator("[data-note-node]", { hasText: "Ship on Fridays" })).toHaveCount(0);
    });

    /** The zoom the canvas controls show, as a fraction. */
    async function shownZoom(page: Page): Promise<number> {
      const zoomButton = page.getByRole("button", { name: /^\d+%/ });
      return Number.parseInt(await zoomButton.innerText(), 10) / 100;
    }

    /** Right-clicks a screen point and picks the canvas menu's Add a note here (SN-01.1). */
    async function addNoteHere(page: Page, point: { x: number; y: number }) {
      await page.mouse.click(point.x, point.y, { button: "right" });
      await page
        .locator("[data-canvas-context-menu]")
        .getByRole("menuitem", { name: "Add a note here" })
        .click();
    }

    /** The note open for writing, as a locator by its id, so it is found once writing ends. */
    async function noteBeingWritten(page: Page): Promise<Locator> {
      const field = page.getByRole("textbox", { name: "Note text" });
      await expect(field).toBeFocused();
      const noteId = await page
        .locator("[data-note-node]", { has: field })
        .getAttribute("data-note-node");
      expect(noteId).toBeTruthy();
      return note(page, noteId!);
    }

    /** Ends writing a note with a click on empty canvas, as the N test does. */
    async function leaveNote(page: Page) {
      const spot = await emptyCanvasPoint(page);
      await page.mouse.click(spot.x, spot.y);
      await expect(page.getByRole("textbox", { name: "Note text" })).toHaveCount(0);
    }

    test(`SN-01.1 the canvas menu's Add a note here adds a note where it was opened, selected and open for writing (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const zoom = await shownZoom(page);
      const notesBefore = await page.locator("[data-note-node]").count();
      const spot = await emptyCanvasPoint(page);
      await addNoteHere(page, spot);
      const added = await noteBeingWritten(page);
      await expect(page.locator("[data-note-node]")).toHaveCount(notesBefore + 1);
      await expect(added).toHaveAttribute("aria-pressed", "true");
      // Its top left is the point the menu was opened at, within a snap step (12 units).
      const box = await boxOf(added);
      expect(Math.abs(box.x - spot.x)).toBeLessThanOrEqual(12 * zoom + 2);
      expect(Math.abs(box.y - spot.y)).toBeLessThanOrEqual(12 * zoom + 2);
      await page.keyboard.type("Check the totals");
      await leaveNote(page);
      await expect(added).toContainText("Check the totals");
    });

    test(`SN-01.1 a note added on a group's area with Add a note here does not join the group (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const catalogBefore = await boxOf(groupRegion(page, "catalog"));
      // A spot on Catalog's tinted area near its bottom, away from its tables, so a note that
      // joined would stretch the area.
      const spot = await page.evaluate((region) => {
        for (let y = region.y + region.height - 12; y > region.y + 40; y -= 6) {
          for (let x = region.x + 12; x < region.x + region.width - 12; x += 6) {
            const element = document.elementFromPoint(x, y);
            if (
              element &&
              !element.closest(
                "[data-table-node], [data-group-header], [data-note-node], svg, button, [role=toolbar]",
              )
            ) {
              return { x, y };
            }
          }
        }
        return null;
      }, catalogBefore);
      expect(spot).not.toBeNull();
      await addNoteHere(page, spot!);
      const added = await noteBeingWritten(page);
      await page.keyboard.type("Prices include tax");
      await leaveNote(page);
      await expect(added).toContainText("Prices include tax");
      const noteBox = await boxOf(added);
      expect(noteBox.y + noteBox.height).toBeGreaterThan(catalogBefore.y + catalogBefore.height);
      expect(await boxOf(groupRegion(page, "catalog"))).toEqual(catalogBefore);
      await expectFolder(page, "Catalog", 3);
    });

    test(`SN-02.1 a new note is warm yellow, from N, the toolbar's Note and the canvas menu (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const ways: [string, () => Promise<void>][] = [
        [
          "N",
          async () => {
            await page.locator("body").click({ position: { x: 5, y: 5 } });
            await page.keyboard.press("n");
          },
        ],
        [
          "the toolbar's Note",
          () =>
            page
              .getByRole("toolbar", { name: "Canvas tools" })
              .getByRole("button", { name: "Note", exact: true })
              .click(),
        ],
        ["the canvas menu", async () => addNoteHere(page, await emptyCanvasPoint(page))],
      ];
      for (const [way, addNote] of ways) {
        await addNote();
        const added = await noteBeingWritten(page);
        await leaveNote(page);
        await expect(added, way).toHaveAttribute("style", /--note-yellow/);
        // The note toolbar marks Yellow as its color (it stays open once opened).
        await added.click();
        const colors = page
          .getByRole("toolbar", { name: "Note", exact: true })
          .getByRole("radiogroup", { name: "Note color" });
        if (!(await colors.isVisible())) {
          await page.getByRole("button", { name: "Note color, text size and delete" }).click();
        }
        await expect(colors.getByRole("radio", { checked: true }), way).toHaveAccessibleName(
          "Yellow",
        );
      }
    });

    test(`SN-02.1 every note color keeps its text readable in the light and dark themes (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      // A note in the middle of the view, so its toolbar is clear of the side panels.
      await page.locator("body").click({ position: { x: 5, y: 5 } });
      await page.keyboard.press("n");
      const added = await noteBeingWritten(page);
      await page.keyboard.type("Readable");
      await leaveNote(page);
      await added.click();
      await page.getByRole("button", { name: "Note color, text size and delete" }).click();
      const colors = page
        .getByRole("toolbar", { name: "Note", exact: true })
        .getByRole("radiogroup", { name: "Note color" });
      const colorNames = ["Yellow", "Orange", "Pink", "Purple", "Blue", "Teal", "Green", "Gray"];
      await expect(colors.getByRole("radio")).toHaveCount(colorNames.length);
      /** The text's contrast ratio against the note (WCAG 2), read as drawn in sRGB. */
      const contrastRatio = () =>
        added.evaluate((element) => {
          const style = getComputedStyle(element);
          const pixel = document.createElement("canvas");
          pixel.width = 1;
          pixel.height = 1;
          const context = pixel.getContext("2d", { willReadFrequently: true })!;
          const toRgb = (color: string) => {
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
            return [...context.getImageData(0, 0, 1, 1).data];
          };
          const luminance = ([red, green, blue]: number[]) => {
            const linear = (channel: number) => {
              const value = channel / 255;
              return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
            };
            return 0.2126 * linear(red!) + 0.7152 * linear(green!) + 0.0722 * linear(blue!);
          };
          const background = toRgb(style.backgroundColor);
          if (background[3] !== 255) {
            return 0;
          }
          const text = luminance(toRgb(style.color));
          const note = luminance(background);
          return (Math.max(text, note) + 0.05) / (Math.min(text, note) + 0.05);
        });
      for (const theme of ["light", "dark"] as const) {
        await page.evaluate(
          (isDark) => document.documentElement.classList.toggle("dark", isDark),
          theme === "dark",
        );
        for (const colorName of colorNames) {
          await colors.getByRole("radio", { name: colorName, exact: true }).click();
          await expect
            .poll(contrastRatio, { message: `${colorName} in the ${theme} theme` })
            .toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    test(`CV-13.1 double-clicking a note or Enter on it opens it for writing (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await note(page, "note-ungrouped").dblclick();
      const field = page.getByRole("textbox", { name: "Note text" });
      await expect(field).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(field).toHaveCount(0);
      await note(page, "note-ungrouped").focus();
      await page.keyboard.press("Enter");
      await expect(field).toBeFocused();
    });

    test(`CV-13.2 a group name saves on Enter or leaving it and Escape cancels; a note's text saves when it is left or closed with Escape, one undo step each (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const point = await groupHeaderPoint(page, "sales");
      await page.mouse.dblclick(point.x, point.y);
      const nameField = groupRegion(page, "sales").getByRole("textbox", { name: "Group name" });
      await page.keyboard.type("Orders");
      await nameField.blur();
      await expect(groupHeader(page, "sales")).toContainText("Orders");
      await page.locator("body").press("ControlOrMeta+z");
      await expect(groupHeader(page, "sales")).toContainText("Sales");

      await note(page, "note-ungrouped").dblclick();
      await page.keyboard.press("End");
      await page.keyboard.type(" Soon.");
      await page.keyboard.press("Escape");
      await expect(note(page, "note-ungrouped")).toContainText("on their own. Soon.");
      await page.locator("body").press("ControlOrMeta+z");
      await expect(notifications(page).getByText("Undone: Note edited")).toBeVisible();
      await expect(note(page, "note-ungrouped")).not.toContainText("Soon.");
    });

    test(`SN-02.1 the note toolbar offers 8 colors, the current one marked, and recolors the note (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await note(page, "note-ungrouped").click();
      await page.getByRole("button", { name: "Note color, text size and delete" }).click();
      const colors = page
        .getByRole("toolbar", { name: "Note", exact: true })
        .getByRole("radiogroup", { name: "Note color" });
      await expect(colors.getByRole("radio")).toHaveCount(8);
      await expect(colors.getByRole("radio", { checked: true })).toHaveAccessibleName("Green");
      await colors.getByRole("radio", { name: "Pink" }).click();
      await expect(note(page, "note-ungrouped")).toHaveAttribute("style", /--note-pink/);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(note(page, "note-ungrouped")).toHaveAttribute("style", /--note-green/);
    });

    test(`SN-03.1 the note toolbar sets the text size S, M, L or XL (16, 18, 20, 22 px) (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await note(page, "note-ungrouped").click();
      await page.getByRole("button", { name: "Note color, text size and delete" }).click();
      const sizes = page.getByRole("toolbar", { name: "Note", exact: true }).getByRole("radio", {
        name: /^(small|medium|large|extra large)$/,
      });
      await expect(sizes).toHaveText(["S", "M", "L", "XL"]);
      for (const [label, pixels] of [
        ["S", 16],
        ["M", 18],
        ["L", 20],
        ["XL", 22],
      ] as const) {
        await sizes.filter({ hasText: new RegExp(`^${label}$`) }).click();
        await expect(note(page, "note-ungrouped")).toHaveAttribute(
          "style",
          new RegExp(`font-size: ${pixels}px`),
        );
      }
    });

    test(`SN-04.1 a selected note resizes from its corner and edge handles, each as one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await note(page, "note-ungrouped").click();
      const before = await boxOf(note(page, "note-ungrouped"));
      const handle = await boxOf(page.locator('[data-note-resize="se"]'));
      await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
      await page.mouse.down();
      await page.mouse.move(handle.x + 80, handle.y + 60, { steps: 6 });
      await page.mouse.up();
      const after = await boxOf(note(page, "note-ungrouped"));
      expect(after.width).toBeGreaterThan(before.width + 30);
      expect(after.height).toBeGreaterThan(before.height + 20);
      expect(Math.round(after.x)).toBe(Math.round(before.x));
      // An edge moves only its side: the left edge, to the left.
      const edge = await boxOf(page.locator('[data-note-resize="w"]'));
      await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
      await page.mouse.down();
      await page.mouse.move(edge.x - 40, edge.y + 30, { steps: 6 });
      await page.mouse.up();
      const widened = await boxOf(note(page, "note-ungrouped"));
      expect(widened.x).toBeLessThan(after.x - 15);
      expect(Math.round(widened.y)).toBe(Math.round(after.y));
      expect(Math.round(widened.height)).toBe(Math.round(after.height));
      await page.keyboard.press("ControlOrMeta+z");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(notifications(page).getByText("Undone: Note resized")).toBeVisible();
      await expect
        .poll(async () => Math.round((await boxOf(note(page, "note-ungrouped"))).width))
        .toBe(Math.round(before.width));
    });

    test(`SE-04.2 dragging a note moves it as one undo step (${side})`, async ({ page }) => {
      await openSample(page, side);
      const before = await boxOf(note(page, "note-ungrouped"));
      await page.mouse.move(before.x + 30, before.y + 40);
      await page.mouse.down();
      await page.mouse.move(before.x + 110, before.y + 100, { steps: 6 });
      await page.mouse.up();
      await expect(note(page, "note-ungrouped")).toHaveAttribute("aria-pressed", "true");
      expect((await boxOf(note(page, "note-ungrouped"))).x).toBeGreaterThan(before.x + 40);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(notifications(page).getByText("Undone: Note moved")).toBeVisible();
      await expect
        .poll(async () => JSON.stringify(await boxOf(note(page, "note-ungrouped"))))
        .toBe(JSON.stringify(before));
    });

    test(`GR-05.2 a group's right-click menu renames it in its header and recolors it, one undo step each (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const menu = page.locator("[data-canvas-context-menu]");
      const point = await groupHeaderPoint(page, "sales");
      await page.mouse.click(point.x, point.y, { button: "right" });
      await menu.getByRole("menuitem", { name: "Color" }).click();
      await page.getByRole("menuitem", { name: "Violet" }).click();
      await expect(groupRegion(page, "sales")).toHaveAttribute("style", /--table-violet/);
      await page.locator("body").press("ControlOrMeta+z");
      await expect(groupRegion(page, "sales")).toHaveAttribute("style", /--table-teal/);
      await page.mouse.click(point.x, point.y, { button: "right" });
      await menu.getByRole("menuitem", { name: "Rename" }).click();
      const nameField = groupRegion(page, "sales").getByRole("textbox", { name: "Group name" });
      await expect(nameField).toBeFocused();
      await page.keyboard.type("Orders");
      await page.keyboard.press("Enter");
      await expect(groupHeader(page, "sales")).toContainText("Orders");
    });

    test(`SE-08.2 a group's menu, the zoom menu and Shift+2 zoom to a group, a note and a line (${side})`, async ({
      page,
    }) => {
      /** Whether a box lies in the middle of the canvas, as a zoom to it leaves it. */
      const expectCentered = async (boxes: Locator[]) => {
        const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
        for (const target of boxes) {
          await waitUntilStill(target);
        }
        const found = await Promise.all(boxes.map((target) => boxOf(target)));
        const left = Math.min(...found.map((box) => box.x));
        const right = Math.max(...found.map((box) => box.x + box.width));
        const top = Math.min(...found.map((box) => box.y));
        const bottom = Math.max(...found.map((box) => box.y + box.height));
        expect(Math.abs((left + right) / 2 - (canvasBox.x + canvasBox.width / 2))).toBeLessThan(
          canvasBox.width / 8,
        );
        expect(Math.abs((top + bottom) / 2 - (canvasBox.y + canvasBox.height / 2))).toBeLessThan(
          canvasBox.height / 8,
        );
      };

      await openSample(page, side);
      const point = await groupHeaderPoint(page, "sales");
      await page.mouse.click(point.x, point.y, { button: "right" });
      await page
        .locator("[data-canvas-context-menu]")
        .getByRole("menuitem", { name: /^Zoom to it/ })
        .click();
      await expectCentered([groupRegion(page, "sales")]);

      await openSample(page, side);
      await note(page, "note-ungrouped").click();
      await page.getByRole("button", { name: /Zoom level/ }).click();
      await page.getByRole("menuitem", { name: /^Zoom to selection/ }).click();
      await expectCentered([note(page, "note-ungrouped")]);

      await openSample(page, side);
      const line = await exposedLinePoint(page, "orders.user_id->users.id");
      await page.mouse.click(line.x, line.y);
      await page.keyboard.press("Shift+Digit2");
      await expectCentered([card(page, "orders"), card(page, "users")]);
    });

    test(`SE-11.1 arrow keys nudge a selected note and a selected group's tables (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await note(page, "note-ungrouped").click();
      const noteBefore = await boxOf(note(page, "note-ungrouped"));
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(async () => (await boxOf(note(page, "note-ungrouped"))).x)
        .toBeGreaterThan(noteBefore.x + 5);
      await selectGroup(page, "sales");
      const ordersBefore = await boxOf(card(page, "orders"));
      await page.keyboard.press("Shift+ArrowDown");
      await expect
        .poll(async () => (await boxOf(card(page, "orders"))).y)
        .toBeGreaterThan(ordersBefore.y + 20);
    });

    test(`SE-08.2 Shift+2 zooms to a selected group and a selected note (${side})`, async ({
      page,
    }) => {
      const canvasBox = { x: 0, y: 0, width: 0, height: 0 };
      for (const [select, target] of [
        [() => selectGroup(page, "sales"), groupRegion(page, "sales")],
        [() => note(page, "note-ungrouped").click(), note(page, "note-ungrouped")],
      ] as const) {
        await openSample(page, side);
        Object.assign(canvasBox, await boxOf(page.getByRole("region", { name: "Diagram canvas" })));
        await select();
        // From farther out, since zoom to selection never goes past 100%.
        const start = await boxOf(target);
        await page.keyboard.press("-");
        await page.keyboard.press("-");
        await expect.poll(async () => (await boxOf(target)).width).toBeLessThan(start.width * 0.8);
        const before = await boxOf(target);
        await page.keyboard.press("Shift+Digit2");
        await expect
          .poll(async () => (await boxOf(target)).width)
          .toBeGreaterThan(before.width * 1.2);
        const after = await boxOf(target);
        const middle = after.x + after.width / 2;
        expect(Math.abs(middle - (canvasBox.x + canvasBox.width / 2))).toBeLessThan(
          canvasBox.width / 4,
        );
      }
    });
  });
}

// The Tables list lists groups as the design preview does (GR-10, TB-10.2, NV-02): the same
// steps on both pages.
for (const side of sides) {
  test.describe(`the Tables list on the ${side} page`, () => {
    const list = (page: Page) => page.getByRole("tabpanel", { name: "Tables" });
    const folder = (page: Page, groupName: string) =>
      list(page).getByRole("region", { name: new RegExp(`^Group ${groupName}, `) });
    const folderNames = async (page: Page) =>
      (await list(page)
        .locator("[data-group-folder]")
        .evaluateAll((sections) =>
          sections.map((section) => section.getAttribute("data-group-folder")),
        )) as string[];

    async function showTablesList(page: Page) {
      await page.getByRole("tab", { name: "Tables" }).click();
      await expect(list(page)).toBeVisible();
    }

    test(`TB-10.2 the buttons beside the search close or open every folder, and show or hide every table's columns (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showTablesList(page);
      await list(page).getByRole("button", { name: "Collapse all groups" }).click();
      await expect(list(page).locator("[data-group-folder] [aria-expanded=true]")).toHaveCount(0);
      await expect(folder(page, "Sales").locator("[data-table-item]")).toHaveCount(0);
      await list(page).getByRole("button", { name: "Expand all groups" }).click();
      await expect(folder(page, "Sales").locator("[data-table-item]")).toHaveCount(2);

      await list(page)
        .getByRole("button", { name: "Expand all tables, showing their columns" })
        .click();
      await expect(list(page).locator('[data-read-only-columns="orders"]')).toBeVisible();
      await clickHeader(page, "users");
      await expect(list(page).getByRole("region", { name: /users/ }).first()).toBeVisible();
      // Collapsing all tables also closes the open one.
      await list(page).getByRole("button", { name: "Collapse all tables" }).click();
      await expect(list(page).locator("[data-read-only-columns]")).toHaveCount(0);
      await expect(
        list(page).locator('[data-table-item="users"] [aria-expanded=true]'),
      ).toHaveCount(0);
    });

    test(`GR-03.2 a group's folder in the Tables list closes and opens, hiding and showing its tables only there, not saved (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showTablesList(page);
      const folderButton = folder(page, "Sales").getByRole("button", { name: /^Sales/ });
      await expect(folderButton).toHaveAttribute("aria-expanded", "true");
      await folderButton.click();
      await expect(folderButton).toHaveAttribute("aria-expanded", "false");
      await expect(folder(page, "Sales").locator("[data-table-item]")).toHaveCount(0);
      // The other folders stay open, and the canvas still draws the group with its tables.
      await expect(folder(page, "Catalog").locator("[data-table-item]")).toHaveCount(3);
      await expect(groupRegion(page, "sales")).toBeVisible();
      await expect(card(page, "orders")).toBeVisible();
      await expect(card(page, "order_items")).toBeVisible();
      // Not an edit: nothing to undo.
      await page.locator("body").press("ControlOrMeta+z");
      await expect(folderButton).toHaveAttribute("aria-expanded", "false");
      await folderButton.click();
      await expect(folder(page, "Sales").locator("[data-table-item]")).toHaveCount(2);

      // Not saved: closed again, the diagram opened anew shows the folder open.
      await folderButton.click();
      await expect(folderButton).toHaveAttribute("aria-expanded", "false");
      const browserContext = page.context();
      await page.close();
      const again = await browserContext.newPage();
      await openSample(again, side);
      await showTablesList(again);
      await expect(folder(again, "Sales").getByRole("button", { name: /^Sales/ })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      await expect(folder(again, "Sales").locator("[data-table-item]")).toHaveCount(2);
      await again.close();
    });

    /** A table's row in the Tables list, and whether it is open (its name button expanded). */
    const listItem = (page: Page, tableId: string) =>
      list(page).locator(`[data-table-item="${tableId}"]`);
    const openTableNames = (page: Page) =>
      list(page).locator("[data-table-item] button[aria-expanded=true]");

    test(`TB-10.1 clicking a table in the list opens it and closes the one open before; clicking its name closes it (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showTablesList(page);
      await listItem(page, "orders")
        .getByRole("button", { name: /^orders/ })
        .click();
      await expect(openTableNames(page)).toHaveCount(1);
      await expect(listItem(page, "orders").getByRole("button", { expanded: true })).toBeVisible();
      await expect(card(page, "orders")).toHaveClass(/ring-2/);

      // Opening another table closes the one open before: one open table at a time.
      await listItem(page, "users")
        .getByRole("button", { name: /^users/ })
        .click();
      await expect(listItem(page, "users").getByRole("button", { expanded: true })).toBeVisible();
      await expect(openTableNames(page)).toHaveCount(1);
      await expect(listItem(page, "orders").getByRole("button", { expanded: true })).toHaveCount(0);

      // Clicking the open table's name closes it, and the table is no longer selected.
      await listItem(page, "users").getByRole("button", { name: "users", exact: true }).click();
      await expect(openTableNames(page)).toHaveCount(0);
      await expect(card(page, "users")).not.toHaveClass(/ring-2/);
    });

    test(`NV-07.2 typing in the Tables list search dims the canvas tables that do not match by name or column and highlights the matching columns; clearing restores them (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showTablesList(page);
      const searchMatchRow = (tableId: string, columnId: string) =>
        card(page, tableId).locator(`[data-column-row="${columnId}"]`);
      await expect(page.locator("[data-table-node][data-dimmed]")).toHaveCount(0);

      // "categor" matches categories by its name and products by its category_id column.
      await list(page).getByRole("searchbox").fill("categor");
      await expect(card(page, "users")).toHaveAttribute("data-dimmed", "");
      for (const tableId of ["orders", "order_items", "reviews", "user_profiles", "audit_events"]) {
        await expect(card(page, tableId), tableId).toHaveAttribute("data-dimmed", "");
      }
      for (const tableId of ["categories", "products"]) {
        await expect(card(page, tableId), tableId).not.toHaveAttribute("data-dimmed");
      }
      await expect(searchMatchRow("products", "products.category_id")).toHaveClass(
        /is-relationship-end/,
      );
      await expect(searchMatchRow("products", "products.name")).not.toHaveClass(
        /is-relationship-end/,
      );
      await expect(searchMatchRow("categories", "categories.id")).not.toHaveClass(
        /is-relationship-end/,
      );
      // A line is dimmed when a table at either end is.
      await expect(drawnLine(page, "orders.user_id->users.id")).toHaveAttribute("data-dimmed", "");
      await expect(drawnLine(page, "order_items.product_id->products.id")).toHaveAttribute(
        "data-dimmed",
        "",
      );
      await expect(drawnLine(page, "products.category_id->categories.id")).not.toHaveAttribute(
        "data-dimmed",
      );

      // Clearing the search restores every table and column.
      await list(page).getByRole("searchbox").fill("");
      await expect(page.locator("[data-table-node][data-dimmed]")).toHaveCount(0);
      await expect(page.locator("g[data-dimmed]")).toHaveCount(0);
      await expect(searchMatchRow("products", "products.category_id")).not.toHaveClass(
        /is-relationship-end/,
      );
    });

    test(`NV-07.2 the Tables list search matches a name holding the typed text, ignoring case, not letters that are only in order (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showTablesList(page);
      // "COD" is in coupons.code and warehouses.code. Its letters are also in order, apart, in
      // archived_orders, payments.coupon_id, products.category_id and audit_events, which a
      // fuzzy search would match.
      await list(page).getByRole("searchbox").fill("COD");
      await expect(list(page).locator("[data-table-item]")).toHaveCount(2);
      await expect(listItem(page, "coupons")).toBeVisible();
      await expect(listItem(page, "warehouses")).toBeVisible();
      for (const tableId of ["archived_orders", "payments", "products", "audit_events"]) {
        await expect(listItem(page, tableId), tableId).toHaveCount(0);
      }
      for (const tableId of ["payments", "products", "orders"]) {
        await expect(card(page, tableId), tableId).toHaveAttribute("data-dimmed", "");
      }
      await expect(
        card(page, "payments").locator('[data-column-row="payments.coupon_id"]'),
      ).not.toHaveClass(/is-relationship-end/);

      // "Price_C" in another case is in order_items.price_cents and products.price_cents.
      await list(page).getByRole("searchbox").fill("Price_C");
      await expect(list(page).locator("[data-table-item]")).toHaveCount(2);
      for (const tableId of ["products", "order_items"]) {
        await expect(listItem(page, tableId), tableId).toBeVisible();
        await expect(card(page, tableId), tableId).not.toHaveAttribute("data-dimmed");
        await expect(
          card(page, tableId).locator(`[data-column-row="${tableId}.price_cents"]`),
        ).toHaveClass(/is-relationship-end/);
      }
      await expect(card(page, "orders")).toHaveAttribute("data-dimmed", "");
    });

    test(`GR-10.1 Alt+Down on a folder's header and dragging its grip reorder the groups, one undo step each; Escape cancels a drag and search turns dragging off (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showTablesList(page);
      const before = await folderNames(page);
      expect(before.slice(0, 3)).toEqual(["accounts", "sales", "catalog"]);
      await folder(page, "Accounts").getByRole("button", { expanded: true }).focus();
      await page.keyboard.press("Alt+ArrowDown");
      await expect.poll(() => folderNames(page)).toEqual(["sales", "accounts", ...before.slice(2)]);
      await page.keyboard.press("ControlOrMeta+z");
      await expect.poll(() => folderNames(page)).toEqual(before);

      const dragGrip = async (groupId: string, toGroupId: string) => {
        const header = folder(page, groupId === "accounts" ? "Accounts" : "Sales").locator(
          `[data-group-grip="${groupId}"]`,
        );
        await header.hover();
        const grip = await boxOf(header);
        const target = await boxOf(list(page).locator(`[data-group-folder="${toGroupId}"]`));
        await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
        await page.mouse.down();
        await page.mouse.move(grip.x + grip.width / 2, target.y + target.height - 4, {
          steps: 8,
        });
      };
      await dragGrip("accounts", "catalog");
      await expect(list(page).locator(".bg-blueprint.h-0\\.5")).toBeVisible();
      await page.keyboard.press("Escape");
      await page.mouse.up();
      await expect.poll(() => folderNames(page)).toEqual(before);

      await dragGrip("accounts", "catalog");
      await page.mouse.up();
      await expect
        .poll(() => folderNames(page))
        .toEqual(["sales", "catalog", "accounts", ...before.slice(3)]);
      await page.keyboard.press("ControlOrMeta+z");
      await expect.poll(() => folderNames(page)).toEqual(before);

      await list(page).getByRole("searchbox").fill("order");
      await expect(list(page).locator("[data-group-folder]")).not.toHaveCount(0);
      const shown = await folderNames(page);
      const firstGrip = list(page).locator("[data-group-grip]").first();
      await firstGrip.hover();
      const grip = await boxOf(firstGrip);
      await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
      await page.mouse.down();
      await page.mouse.move(grip.x + grip.width / 2, grip.y + 200, { steps: 6 });
      await page.mouse.up();
      expect(await folderNames(page)).toEqual(shown);
    });

    test(`NV-02.2 a folder's target button selects the group and centers it on the canvas (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showTablesList(page);
      const header = folder(page, "Catalog").locator(".sticky");
      await header.hover();
      await list(page).getByRole("button", { name: "Locate group Catalog on the canvas" }).click();
      await expect(groupHeader(page, "catalog")).toHaveAttribute("aria-pressed", "true");
      const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
      await waitUntilStill(groupRegion(page, "catalog"));
      const region = await boxOf(groupRegion(page, "catalog"));
      expect(
        Math.abs(region.x + region.width / 2 - (canvasBox.x + canvasBox.width / 2)),
      ).toBeLessThan(40);
      expect(
        Math.abs(region.y + region.height / 2 - (canvasBox.y + canvasBox.height / 2)),
      ).toBeLessThan(40);
    });

    test(`NV-02.3 double-clicking a table on the canvas opens it in the list, opening its closed folder; other folders keep their state (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showTablesList(page);
      await folder(page, "Sales").getByRole("button", { expanded: true }).click();
      await folder(page, "Catalog").getByRole("button", { expanded: true }).click();
      await expect(folder(page, "Sales").locator("[data-table-item]")).toHaveCount(0);
      await header(page, "orders").dblclick({ position: { x: 40, y: 12 } });
      await expect(folder(page, "Sales").locator('[data-table-item="orders"]')).toBeVisible();
      await expect(
        folder(page, "Sales").getByRole("button", { expanded: true }).first(),
      ).toBeVisible();
      await expect(folder(page, "Catalog").locator("[data-table-item]")).toHaveCount(0);
    });

    test(`NV-02.1 clicking a table in the list selects it and brings it into view (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showTablesList(page);
      await list(page)
        .locator('[data-table-item="products"]')
        .getByRole("button", { name: /^products/ })
        .click();
      await expect(card(page, "products")).toHaveClass(/ring-2/);
      await waitUntilStill(card(page, "products"));
      const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
      const box = await boxOf(card(page, "products"));
      expect(Math.abs(box.x + box.width / 2 - (canvasBox.x + canvasBox.width / 2))).toBeLessThan(
        60,
      );
    });
  });
}
