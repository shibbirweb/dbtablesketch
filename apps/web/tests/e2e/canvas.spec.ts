// The real canvas on Svelte Flow (01-canvas-editor.md, CV): pan and zoom, the grid, viewport
// culling, hover, selection, placing tables, collapsing, renaming in place, snapping,
// fullscreen, batched drawing, fit and zoom keys, and the selected table on top.
import { expect, test, type Page } from "@playwright/test";

import {
  canvasViewport,
  chooseMenuItem,
  generateDiagram,
  nodePosition,
  nodeWidth,
  openDiagramFile,
  tableNode,
  waitForCanvas,
  withOptimizedView,
} from "./canvas-diagrams";
import { basePath } from "../../playwright.config";
import { exposedLinePoint, openSample } from "./canvas-behavior-pages";
import {
  downloadWithSaveAs,
  openBlogFromTheList,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";

const canvasPane = (page: Page) => page.locator(".svelte-flow__pane");

async function canvasCenter(page: Page) {
  const box = (await page.getByTestId("diagram-canvas").boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

/** An empty spot on the canvas, away from the tables, the toolbar and the controls. */
async function emptySpot(page: Page) {
  const { box } = await canvasCenter(page);
  return { x: box.x + 60, y: box.y + box.height - 120 };
}

/**
 * Opens the diagram at a saved view instead of fitting it: its top left corner at the canvas's
 * top left, at `zoom`. Fit to view stops at 45% (CV-17.1), too close to show a large diagram.
 */
async function startAtView(page: Page, diagramId: string, zoom: number) {
  await page.addInitScript(({ key, view }) => localStorage.setItem(key, JSON.stringify(view)), {
    key: `dbtablesketch.viewport.${diagramId}`,
    view: { x: 0, y: 0, zoom },
  });
}

async function openBlog(page: Page) {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await waitForCanvas(page);
}

test.describe("canvas", () => {
  test("CV-01.1 dragging empty canvas with the pan tool, or while holding Space, moves the view", async ({
    page,
  }) => {
    await openBlog(page);
    await page.getByRole("button", { name: "Pan", exact: true }).click();
    const start = await canvasViewport(page);
    const spot = await emptySpot(page);
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await page.mouse.move(spot.x + 150, spot.y - 90, { steps: 6 });
    await page.mouse.up();
    const afterPanTool = await canvasViewport(page);
    expect(afterPanTool.x - start.x).toBeCloseTo(150, 0);
    expect(afterPanTool.y - start.y).toBeCloseTo(-90, 0);

    await page.getByRole("button", { name: "Select", exact: true }).click();
    await page.keyboard.down(" ");
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await page.mouse.move(spot.x - 200, spot.y + 40, { steps: 6 });
    await page.mouse.up();
    await page.keyboard.up(" ");
    const afterSpace = await canvasViewport(page);
    expect(afterSpace.x - afterPanTool.x).toBeCloseTo(-200, 0);
    // There is no edge: the view pans far past every table.
    await page.getByRole("button", { name: "Pan", exact: true }).click();
    for (let stroke = 0; stroke < 4; stroke++) {
      await page.mouse.move(spot.x + 300, spot.y);
      await page.mouse.down();
      await page.mouse.move(spot.x - 300, spot.y, { steps: 4 });
      await page.mouse.up();
    }
    expect((await canvasViewport(page)).x).toBeLessThan(afterSpace.x - 2000);
  });

  test("CV-01.2 pinch and Ctrl/Cmd + wheel zoom around the pointer, between 10% and 200%", async ({
    page,
  }) => {
    await openBlog(page);
    const users = tableNode(page, "users");
    const header = (await users.locator(".table-header").boundingBox())!;
    const pointer = { x: header.x + 20, y: header.y + 10 };
    const start = await canvasViewport(page);
    await page.mouse.move(pointer.x, pointer.y);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -20);
    await page.keyboard.up("Control");
    const zoomedIn = await canvasViewport(page);
    expect(zoomedIn.zoom).toBeGreaterThan(start.zoom);
    // The point under the pointer stays under it.
    const headerAfter = (await users.locator(".table-header").boundingBox())!;
    expect(headerAfter.x).toBeCloseTo(pointer.x - (20 * zoomedIn.zoom) / start.zoom, 0);

    await page.keyboard.down("Control");
    for (let notch = 0; notch < 12; notch++) {
      await page.mouse.wheel(0, -400);
    }
    expect((await canvasViewport(page)).zoom).toBeCloseTo(2, 5);
    for (let notch = 0; notch < 20; notch++) {
      await page.mouse.wheel(0, 400);
    }
    await page.keyboard.up("Control");
    expect((await canvasViewport(page)).zoom).toBeCloseTo(0.1, 5);
  });

  test("CV-01.3 a two-finger trackpad scroll pans the view instead of zooming", async ({
    page,
  }) => {
    await openBlog(page);
    const spot = await emptySpot(page);
    await page.mouse.move(spot.x, spot.y);
    const start = await canvasViewport(page);
    await page.mouse.wheel(30, 45);
    const after = await canvasViewport(page);
    expect(after.zoom).toBe(start.zoom);
    expect(after.x - start.x).toBeCloseTo(-30, 0);
    expect(after.y - start.y).toBeCloseTo(-45, 0);
  });

  test("CV-02.1 the canvas shows the design preview's line grid, keeping its size when zooming, in the theme colors", async ({
    page,
  }) => {
    await openBlog(page);
    // The grid is a layer of its own inside the canvas (PF-01.5), with the preview's grid style.
    const lineGrid = page.getByTestId("diagram-canvas").locator(".blueprint-grid");
    await expect(lineGrid).toHaveCount(1);
    const grid = () =>
      lineGrid.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          image: style.backgroundImage,
          size: style.backgroundSize,
          position: style.backgroundPosition,
        };
      });
    const atFull = await grid();
    expect(atFull.size).toContain("24px 24px");
    expect(atFull.size).toContain("120px 120px");
    await page.keyboard.press("-");
    await page.keyboard.press("-");
    await page.waitForTimeout(400);
    // The lines keep their size on screen when zooming, as in the design preview.
    expect((await grid()).size).toBe(atFull.size);
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    expect((await grid()).image).not.toBe(atFull.image);
  });

  test("CV-02.3 the grid switches between lines and dots from View and the canvas menu, remembered", async ({
    page,
  }) => {
    await openBlog(page);
    await chooseMenuItem(page, "View", "Use a dot grid");
    await expect(page.locator("[data-dot-grid]")).toHaveCount(1);
    // Saved in this browser first, so the reload opens it again.
    await saveInBrowser(page);
    await expect(page.getByTestId("saved-state")).toHaveText("saved now · in this browser");
    await page.reload();
    await waitForCanvas(page);
    await expect(page.locator("[data-dot-grid]")).toHaveCount(1);
    await page.getByRole("button", { name: "More canvas options" }).click();
    await page.getByRole("menuitemradio", { name: "Lines" }).click();
    await expect(page.locator("[data-dot-grid]")).toHaveCount(0);
    await expect(page.getByTestId("diagram-canvas").locator(".blueprint-grid")).toHaveCount(1);
  });

  test("CV-03.1 with 500 tables, only tables meeting the view and its margin are in the DOM", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openDiagramFile(page, generateDiagram(500));
    await page.keyboard.press("ControlOrMeta+0");
    await page.waitForTimeout(500);
    const renderedCount = await page.locator(".svelte-flow__node").count();
    expect(renderedCount).toBeGreaterThan(0);
    expect(renderedCount).toBeLessThan(60);
    const canvasBox = (await page.getByTestId("diagram-canvas").boundingBox())!;
    for (const box of await page
      .locator(".svelte-flow__node")
      .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()))) {
      expect(box.right).toBeGreaterThan(canvasBox.x - canvasBox.width / 2);
      expect(box.left).toBeLessThan(canvasBox.x + canvasBox.width * 1.5);
      expect(box.bottom).toBeGreaterThan(canvasBox.y - canvasBox.height / 2);
      expect(box.top).toBeLessThan(canvasBox.y + canvasBox.height * 1.5);
    }
  });

  test("CV-03.2 panning at a normal speed brings tables in without visible pop-in", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openDiagramFile(page, generateDiagram(500));
    await page.keyboard.press("ControlOrMeta+0");
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Pan", exact: true }).click();
    const { x, y } = await canvasCenter(page);
    for (let stroke = 0; stroke < 3; stroke++) {
      await page.mouse.move(x + 150, y);
      await page.mouse.down();
      // About 300 px in a quarter of a second, a normal pan.
      await page.mouse.move(x - 150, y, { steps: 15 });
      await page.mouse.up();
      // In the very next frame, every grid cell on screen already shows its table.
      const emptyCells = await page.evaluate(() => {
        const canvas = document.querySelector("[data-testid=diagram-canvas]")!;
        const viewport = document.querySelector<HTMLElement>(".svelte-flow__viewport")!;
        const match = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/.exec(
          viewport.style.transform,
        )!;
        const [viewX, viewY, zoom] = [Number(match[1]), Number(match[2]), Number(match[3])];
        const bounds = canvas.getBoundingClientRect();
        let empty = 0;
        for (let column = 0; column < 25; column++) {
          for (let row = 0; row < 20; row++) {
            // The middle of a table's header, in screen pixels.
            const screenX = bounds.left + viewX + (column * 360 + 120) * zoom;
            const screenY = bounds.top + viewY + (row * 220 + 17) * zoom;
            const isOnScreen =
              screenX > bounds.left + 10 &&
              screenX < bounds.right - 10 &&
              screenY > bounds.top + 60 &&
              screenY < bounds.bottom - 60;
            const found = document.elementFromPoint(screenX, screenY);
            // The minimap (CV-04) covers the canvas at the bottom right; tables under it are
            // not seen.
            if (isOnScreen && !found?.closest("[data-minimap]") && !found?.closest(".table-node")) {
              empty++;
            }
          }
        }
        return empty;
      });
      expect(emptyCells).toBe(0);
    }
  });

  for (const isOptimizedViewOn of [false, true]) {
    const viewName = isOptimizedViewOn ? "with Optimized view on" : "with Optimized view off";
    test(`CV-03.3 a line from a table in view to a table outside it stays drawn at every zoom ${viewName}`, async ({
      page,
    }) => {
      if (isOptimizedViewOn) {
        await withOptimizedView(page);
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      await openDiagramFile(page, generateDiagram(60, { farLinks: [24] }));
      const farLine = page.locator(
        '.svelte-flow__edge[data-id="00000000-0000-7000-8006-000000000000"]',
      );
      for (const zoomPercent of ["100%", "33%", "10%"]) {
        // Bring the first table to the middle of the view, then zoom out around it.
        await page.getByRole("button", { name: /^table_0001/ }).click();
        await page.waitForTimeout(300);
        await page.keyboard.press("ControlOrMeta+0");
        await page.waitForTimeout(300);
        const zoomOutPresses = { "100%": 0, "33%": 5, "10%": 7 }[zoomPercent]!;
        for (let press = 0; press < zoomOutPresses; press++) {
          await page.keyboard.press("-");
        }
        await page.waitForTimeout(500);
        await expect(page.getByTestId("zoom-level")).toContainText(zoomPercent);
        await expect(tableNode(page, "table_0025")).toBeHidden();
        await expect(farLine).toHaveCount(1);
      }
      // Only Optimized view has the name-only level (CV-25.3); without it every zoom is full.
      expect(await page.getByTestId("diagram-canvas").getAttribute("data-detail")).toBe(
        isOptimizedViewOn ? "compact" : "full",
      );
    });
  }

  test("CV-07.1 hovering a table shows it as the design preview does: a stronger shadow and its dots, no outline", async ({
    page,
  }) => {
    await openBlog(page);
    const users = tableNode(page, "users").locator(".table-node");
    const look = () =>
      users.evaluate((element) => {
        const style = getComputedStyle(element);
        const dot = element.querySelector(".column-dot");
        return {
          shadow: style.boxShadow,
          outline: style.outlineStyle,
          dotOpacity: dot ? getComputedStyle(dot).opacity : "",
        };
      });
    const resting = await look();
    expect(resting.outline).toBe("none");
    expect(resting.dotOpacity).toBe("0");
    await users.hover();
    await expect.poll(async () => (await look()).dotOpacity).toBe("1");
    await expect.poll(async () => (await look()).shadow).not.toBe(resting.shadow);
    expect((await look()).outline).toBe("none");
    const spot = await emptySpot(page);
    await page.mouse.move(spot.x, spot.y);
    await expect.poll(async () => (await look()).dotOpacity).toBe("0");
  });

  test("CV-10.1 panning or zooming never clears the selection", async ({ page }) => {
    await openBlog(page);
    await tableNode(page, "users").click();
    await expect(tableNode(page, "users")).toHaveClass(/selected/);
    await page.getByRole("button", { name: "Pan", exact: true }).click();
    const spot = await emptySpot(page);
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await page.mouse.move(spot.x + 120, spot.y - 60, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.press("-");
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");
    await page.mouse.wheel(20, 20);
    await expect(tableNode(page, "users")).toHaveClass(/selected/);
  });

  test("CV-12.1 Collapse all tables collapses every table to its header as one undo step; Expand all reverses it", async ({
    page,
  }) => {
    await openBlog(page);
    await chooseMenuItem(page, "View", "Collapse all tables");
    await expect(page.locator('.table-node[data-collapsed="true"]')).toHaveCount(2);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.locator('.table-node[data-collapsed="true"]')).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+Shift+z");
    await expect(page.locator('.table-node[data-collapsed="true"]')).toHaveCount(2);
    // Saved in the diagram's layout.
    const saved = JSON.parse(await downloadWithSaveAs(page)) as {
      layout: { tables: Record<string, { collapsed: boolean }> };
    };
    expect(Object.values(saved.layout.tables).every((table) => table.collapsed)).toBe(true);
    await chooseMenuItem(page, "View", "Expand all tables");
    await expect(page.locator('.table-node[data-collapsed="true"]')).toHaveCount(0);
  });

  test("TB-13.1 a table collapsed by its chevron is saved in the layout and opens collapsed again", async ({
    page,
  }) => {
    // The real editor only: the design preview keeps its sample in memory.
    await openBlog(page);
    const users = tableNode(page, "users");
    await users.hover();
    await users.locator("[data-collapse-toggle]").click();
    await expect(users.locator('.table-node[data-collapsed="true"]')).toHaveCount(1);
    const savedText = await downloadWithSaveAs(page);
    const saved = JSON.parse(savedText) as {
      id: string;
      schema: { tables: { id: string; name: string }[] };
      layout: { tables: Record<string, { collapsed: boolean }> };
    };
    const collapsedNames = saved.schema.tables
      .filter((table) => saved.layout.tables[table.id]?.collapsed)
      .map((table) => table.name);
    expect(collapsedNames).toEqual(["users"]);
    // Opening the saved file draws users collapsed again.
    await page.goto(`${basePath}/`);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Open file" }).click();
    await (
      await chooser
    ).setFiles({
      name: "blog.dbts.json",
      mimeType: "application/json",
      buffer: Buffer.from(savedText),
    });
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/${saved.id}$`));
    await waitForCanvas(page);
    await expect(
      tableNode(page, "users").locator('.table-node[data-collapsed="true"]'),
    ).toHaveCount(1);
    await expect(tableNode(page, "users").locator("[data-collapsed-count]")).toBeVisible();
  });

  test("TB-14.1 a table locked from its right-click menu is saved in the layout and opens locked again", async ({
    page,
  }) => {
    // The real editor only: the design preview keeps its sample in memory.
    await openBlog(page);
    const users = tableNode(page, "users");
    await users.locator("[data-column-row]").first().click({ button: "right" });
    await page
      .locator("[data-canvas-context-menu]")
      .getByRole("menuitem", { name: "Lock in place" })
      .click();
    await expect(users.locator("[data-lock-badge]")).toBeVisible();
    const savedText = await downloadWithSaveAs(page);
    const saved = JSON.parse(savedText) as {
      id: string;
      schema: { tables: { id: string; name: string }[] };
      layout: { tables: Record<string, { locked: boolean }> };
    };
    const lockedNames = saved.schema.tables
      .filter((table) => saved.layout.tables[table.id]?.locked)
      .map((table) => table.name);
    expect(lockedNames).toEqual(["users"]);
    // Opening the saved file draws users locked again.
    await page.goto(`${basePath}/`);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Open file" }).click();
    await (
      await chooser
    ).setFiles({
      name: "blog.dbts.json",
      mimeType: "application/json",
      buffer: Buffer.from(savedText),
    });
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/${saved.id}$`));
    await waitForCanvas(page);
    await expect(tableNode(page, "users").locator("[data-lock-badge]")).toBeVisible();
  });

  test("SN-03.1 a note's text size is saved in the file and opens the same again", async ({
    page,
  }) => {
    // The real editor only: the design preview keeps its sample in memory.
    await openSample(page, "real");
    const ungrouped = page.locator('[data-note-node="note-ungrouped"]');
    await ungrouped.click();
    await page.getByRole("button", { name: "Note color, text size and delete" }).click();
    await page
      .getByRole("toolbar", { name: "Note", exact: true })
      .getByRole("radio", { name: "extra large" })
      .click();
    await expect(ungrouped).toHaveAttribute("style", /font-size: 22px/);
    const savedText = await downloadWithSaveAs(page);
    const saved = JSON.parse(savedText) as {
      id: string;
      schema: { notes: { id: string; font_size: string }[] };
    };
    expect(saved.schema.notes.find((note) => note.id === "note-ungrouped")?.font_size).toBe("xl");
    // Opening the saved file draws the note at 22 px again.
    await page.goto(`${basePath}/`);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Open file" }).click();
    await (
      await chooser
    ).setFiles({
      name: "online-shop.dbts.json",
      mimeType: "application/json",
      buffer: Buffer.from(savedText),
    });
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/${saved.id}$`));
    await waitForCanvas(page);
    await expect(ungrouped).toHaveAttribute("style", /font-size: 22px/);
  });

  test("RL-12.4 a line shaped by hand is saved with the layout and drawn the same when opened again", async ({
    page,
  }) => {
    // The real editor only: the design preview keeps its sample in memory.
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSample(page, "real");
    const relationshipId = "shipments.order_id->orders.id";
    const line = page.locator(`[data-relationship-hit-area="${relationshipId}"]`);
    await page.keyboard.press("Shift+1");
    await page.waitForTimeout(400);
    const fixturePath = await line.getAttribute("d");
    // The first vertical run (x 300 in the sample) slides left by hand.
    const selectSpot = await exposedLinePoint(page, relationshipId);
    await page.mouse.click(selectSpot.x, selectSpot.y);
    const runCenters = await page.locator('[data-line-segment="vertical"]').evaluateAll((handles) =>
      handles.map((handle) => {
        const box = handle.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }),
    );
    const firstRun = runCenters.toSorted((left, right) => left.x - right.x)[0]!;
    await page.mouse.move(firstRun.x, firstRun.y);
    await page.mouse.down();
    await page.mouse.move(firstRun.x - 40, firstRun.y, { steps: 8 });
    await page.mouse.up();
    await expect(line).not.toHaveAttribute("d", fixturePath!);
    // shipments moves down, so the run on its row moves too.
    await page.keyboard.press("Escape");
    const shipmentsHeader = (await tableNode(page, "shipments")
      .locator(".table-header")
      .boundingBox())!;
    const shapedPath = await line.getAttribute("d");
    await page.mouse.move(shipmentsHeader.x + 40, shipmentsHeader.y + 12);
    await page.mouse.down();
    await page.mouse.move(shipmentsHeader.x + 40, shipmentsHeader.y + 52, { steps: 8 });
    await page.mouse.up();
    await expect(line).not.toHaveAttribute("d", shapedPath!);
    const movedPath = (await line.getAttribute("d"))!;

    const savedText = await downloadWithSaveAs(page);
    const saved = JSON.parse(savedText) as {
      id: string;
      layout: {
        relationships: Record<
          string,
          { bend?: unknown; route?: { from_side: string; vertical_xs: number[] } }
        >;
      };
    };
    const savedLayout = saved.layout.relationships[relationshipId];
    expect(savedLayout?.bend).toBeUndefined();
    expect(savedLayout?.route?.from_side).toBe("left");
    expect(savedLayout?.route?.vertical_xs[0]).toBeLessThan(300);
    expect(savedLayout?.route?.vertical_xs[1]).toBe(640);

    // Opening the saved file draws the line the same.
    await page.goto(`${basePath}/`);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Open file" }).click();
    await (
      await chooser
    ).setFiles({
      name: "online-shop.dbts.json",
      mimeType: "application/json",
      buffer: Buffer.from(savedText),
    });
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/${saved.id}$`));
    await waitForCanvas(page);
    await page.keyboard.press("Shift+1");
    await expect(line).toHaveAttribute("d", movedPath);
  });

  test("CV-12.2 a collapsed table's relationships attach to its header and stay drawn", async ({
    page,
  }) => {
    await openBlog(page);
    const line = page.locator(".svelte-flow__edge path.relationship-line");
    const lineEnds = async () => {
      const path = (await line.getAttribute("d")) ?? "";
      const numbers = [...path.matchAll(/-?[\d.]+/g)].map((match) => Number(match[0]));
      return { startY: numbers[1]!, endY: numbers.at(-1)! };
    };
    const usersTop = (await nodePosition(tableNode(page, "users"))).y;
    const expanded = await lineEnds();
    // Expanded: the line meets users at its id row, below the header.
    expect(expanded.endY - usersTop).toBeGreaterThan(34);
    await chooseMenuItem(page, "View", "Collapse all tables");
    await expect(line).toHaveCount(1);
    await expect.poll(async () => (await lineEnds()).endY - usersTop).toBeLessThan(34);
    await chooseMenuItem(page, "View", "Expand all tables");
    await expect.poll(async () => (await lineEnds()).endY - usersTop).toBeGreaterThan(34);
  });

  test("NV-02.3 double-clicking a table on the canvas opens it in the Tables list and scrolls to it", async ({
    page,
  }) => {
    await openBlog(page);
    await page.getByRole("tab", { name: "Inspector" }).click();
    await tableNode(page, "posts").locator("[data-column-row]").first().dblclick();
    await expect(page.getByRole("tab", { name: "Tables" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const posts = page.getByRole("region", { name: "Edit table posts" });
    await expect(posts).toBeInViewport();
    await expect(tableNode(page, "posts")).toHaveClass(/selected/);
    // No name field opens on the canvas.
    await expect(page.locator(".svelte-flow input")).toHaveCount(0);
  });

  test("CV-13.2 Enter or leaving a table's name field in the Tables list saves it as one undo step; Escape cancels", async ({
    page,
  }) => {
    await openBlog(page);
    // Selecting the table opens it in the Tables list, where its pencil renames it.
    const rename = async (tableName: string) => {
      await tableNode(page, tableName).locator(".table-header").click();
      await page.getByRole("button", { name: `Rename ${tableName}` }).click();
    };
    await rename("users");
    await page.keyboard.type("accounts");
    await page.keyboard.press("Enter");
    await expect(tableNode(page, "accounts")).toBeVisible();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(tableNode(page, "users")).toBeVisible();

    await rename("users");
    await page.keyboard.type("members");
    await page.keyboard.press("Escape");
    await expect(tableNode(page, "users")).toBeVisible();

    await rename("posts");
    await page.keyboard.type("articles");
    const spot = await emptySpot(page);
    await page.mouse.click(spot.x, spot.y);
    await expect(tableNode(page, "articles")).toBeVisible();
  });

  test("CV-14.1 moving and resizing snap to the grid", async ({ page }) => {
    await openBlog(page);
    const users = tableNode(page, "users");
    const header = (await users.locator(".table-header").boundingBox())!;
    await page.mouse.move(header.x + 30, header.y + 10);
    await page.mouse.down();
    // Far below the other table, so no snap guide lines it up (CV-14.3).
    await page.mouse.move(header.x + 30 + 53, header.y + 10 + 161, { steps: 6 });
    await page.mouse.up();
    await expect.poll(async () => (await nodePosition(users)).x).not.toBe(0);
    const moved = await nodePosition(users);
    expect(moved.x % 12).toBe(0);
    expect(moved.y % 12).toBe(0);

    await users.click();
    // The bottom-right corner mark resizes the selected table (TB-11.3).
    const corner = (await users
      .locator('[data-table-resize-corner="right"]')
      .last()
      .boundingBox())!;
    await page.mouse.move(corner.x + 4, corner.y + 4);
    await page.mouse.down();
    await page.mouse.move(corner.x + 51, corner.y + 4, { steps: 6 });
    await page.mouse.up();
    await expect
      .poll(async () => {
        const width = await nodeWidth(users);
        return width > 240 && width % 12 === 0;
      })
      .toBe(true);
  });

  test("CV-14.2 snapping can be turned off in View and the choice is remembered", async ({
    page,
  }) => {
    await openBlog(page);
    await chooseMenuItem(page, "View", "Turn off snap to grid");
    const users = tableNode(page, "users");
    const header = (await users.locator(".table-header").boundingBox())!;
    await page.mouse.move(header.x + 30, header.y + 10);
    await page.mouse.down();
    // Far below the other table, so no snap guide lines it up (CV-14.3).
    await page.mouse.move(header.x + 30 + 53, header.y + 10 + 161, { steps: 6 });
    await page.mouse.up();
    await expect.poll(async () => (await nodePosition(users)).x).toBeGreaterThan(40);
    const unsnapped = await nodePosition(users);
    expect(unsnapped.x % 12 !== 0 || unsnapped.y % 12 !== 0).toBe(true);
    await saveInBrowser(page);
    await expect(page.getByTestId("saved-state")).toHaveText("saved now · in this browser");
    await page.reload();
    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "View" })
      .click();
    await expect(page.getByRole("menuitem", { name: "Turn on snap to grid" })).toBeVisible();
  });

  test("CV-15.1 View > Fullscreen puts the editor in fullscreen and back", async ({ page }) => {
    await openBlog(page);
    await chooseMenuItem(page, "View", "Fullscreen");
    await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
    await chooseMenuItem(page, "View", "Fullscreen");
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  });

  test("CV-15.2 without the Fullscreen API the action is hidden and nothing throws", async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on("pageerror", (error) => pageErrors.push(error));
    await page.addInitScript(() => {
      Object.defineProperty(Document.prototype, "fullscreenEnabled", { get: () => false });
    });
    await openBlog(page);
    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "View" })
      .click();
    await expect(page.getByRole("menuitem", { name: "Collapse all tables" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Fullscreen" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.keyboard.press("F11");
    expect(pageErrors).toEqual([]);
  });

  test("CV-16.1 a 1,000-table diagram is drawn in batches, and the page responds meanwhile", async ({
    page,
  }) => {
    const diagram = generateDiagram(1000);
    // At 15%, a few hundred tables in view: drawn as nodes, in batches. Lower, with 500 or more
    // in view, they would be drawn as rectangles on one canvas instead (PF-01.6).
    await startAtView(page, diagram.id, 0.15);
    await openDiagramFile(page, diagram);
    // The left panel still answers while the canvas fills in.
    await page.getByRole("tab", { name: "Inspector" }).click();
    await expect(page.getByRole("tab", { name: "Inspector" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByTestId("drawing-progress")).toHaveCount(0);
    expect(await page.locator(".svelte-flow__node").count()).toBeGreaterThan(150);
  });

  test("CV-16.2 a progress note shows while tables are drawn and goes once every visible table is drawn", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const seen = { progress: false };
      (window as unknown as { drawing: typeof seen }).drawing = seen;
      new MutationObserver(() => {
        if (document.querySelector("[data-testid=drawing-progress]")) {
          seen.progress = true;
        }
      }).observe(document, { childList: true, subtree: true });
    });
    const diagram = generateDiagram(1000);
    // At 15%, a few hundred tables in view: drawn as nodes, in batches. Lower, with 500 or more
    // in view, they would be drawn as rectangles on one canvas instead (PF-01.6).
    await startAtView(page, diagram.id, 0.15);
    await openDiagramFile(page, diagram);
    expect(
      await page.evaluate(
        () => (window as unknown as { drawing: { progress: boolean } }).drawing.progress,
      ),
    ).toBe(true);
    await expect(page.getByTestId("drawing-progress")).toHaveCount(0);
    expect(await page.locator(".svelte-flow__node").count()).toBeGreaterThan(150);
  });

  test("CV-17.1 Fit to view shows every table with a margin", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openDiagramFile(page, generateDiagram(3));
    await page.keyboard.press("ControlOrMeta+0");
    await page.keyboard.press("Shift+1");
    await page.waitForTimeout(500);
    const canvasBox = (await page.getByTestId("diagram-canvas").boundingBox())!;
    const boxes = await page
      .locator(".svelte-flow__node")
      .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
    expect(boxes).toHaveLength(3);
    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(canvasBox.x + 20);
      expect(box.right).toBeLessThanOrEqual(canvasBox.x + canvasBox.width - 20);
      expect(box.top).toBeGreaterThanOrEqual(canvasBox.y + 20);
      expect(box.bottom).toBeLessThanOrEqual(canvasBox.y + canvasBox.height - 20);
    }
  });

  test("CV-17.2 = zooms in and - zooms out by fixed steps, the same as the zoom buttons", async ({
    page,
  }) => {
    await openBlog(page);
    await page.keyboard.press("ControlOrMeta+0");
    await expect(page.getByTestId("zoom-level")).toContainText("100%");
    await page.keyboard.press("=");
    await expect(page.getByTestId("zoom-level")).toContainText("110%");
    await page.keyboard.press("=");
    await expect(page.getByTestId("zoom-level")).toContainText("125%");
    await page.getByRole("button", { name: "Zoom out" }).click();
    await expect(page.getByTestId("zoom-level")).toContainText("110%");
    await page.keyboard.press("-");
    await page.keyboard.press("-");
    await expect(page.getByTestId("zoom-level")).toContainText("90%");
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(page.getByTestId("zoom-level")).toContainText("100%");
  });

  test("CV-17.3 holding Space shows a hand and dragging pans; releasing keeps the tool", async ({
    page,
  }) => {
    await openBlog(page);
    await page.keyboard.down(" ");
    await expect(canvasPane(page)).toHaveCSS("cursor", "grab");
    const start = await canvasViewport(page);
    const users = (await tableNode(page, "users").boundingBox())!;
    // Dragging over a table pans too while Space is held.
    await page.mouse.move(users.x + 40, users.y + 50);
    await page.mouse.down();
    await page.mouse.move(users.x + 140, users.y + 50, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.up(" ");
    expect((await canvasViewport(page)).x - start.x).toBeCloseTo(100, 0);
    expect(await nodePosition(tableNode(page, "users"))).toEqual({ x: 0, y: 0 });
    await expect(canvasPane(page)).not.toHaveCSS("cursor", "grab");
    await expect(page.getByRole("button", { name: "Select", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("CV-18.1 a selected table is drawn above the tables it overlaps", async ({ page }) => {
    await openBlog(page);
    await tableNode(page, "users").click();
    await page.keyboard.press("ControlOrMeta+d");
    await expect(tableNode(page, "users_copy")).toBeVisible();
    const zIndex = (name: string) =>
      tableNode(page, name).evaluate((element) => Number(getComputedStyle(element).zIndex));
    expect(await zIndex("users_copy")).toBeGreaterThan(await zIndex("users"));
    // Click the original where the copy does not cover it.
    const users = (await tableNode(page, "users").boundingBox())!;
    await page.mouse.click(users.x + 10, users.y + 10);
    await expect.poll(() => zIndex("users")).toBeGreaterThan(0);
    expect(await zIndex("users")).toBeGreaterThan(await zIndex("users_copy"));
  });

  for (const [appTheme, systemTheme] of [
    ["light", "dark"],
    ["dark", "light"],
  ] as const) {
    test(`TH-01.3 with the app ${appTheme} on a ${systemTheme} system, the canvas, its grid and its lines follow the app`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: systemTheme });
      await page.addInitScript((mode) => localStorage.setItem("mode-watcher-mode", mode), appTheme);
      await openDiagramFile(page, generateDiagram(4));
      await expect(page.locator("html")).toHaveClass(appTheme === "dark" ? /dark/ : /^(?!.*dark)/);
      const colors = await page.evaluate(() => {
        /** A token as the browser paints it, through a probe element. */
        const resolve = (token: string, property: "backgroundColor" | "color") => {
          const probe = document.createElement("div");
          probe.style[property] = `var(${token})`;
          document.querySelector(".diagram-canvas")!.append(probe);
          const value = getComputedStyle(probe)[property];
          probe.remove();
          return value;
        };
        const flow = document.querySelector(".svelte-flow")!;
        const container = document.querySelector(".diagram-canvas")!;
        // The grid is a layer of its own inside the canvas (PF-01.5).
        const grid = container.querySelector(".blueprint-grid")!;
        const line = document.querySelector(".relationship-edge");
        return {
          canvas: resolve("--canvas", "backgroundColor"),
          gridLines: `${resolve("--grid-line-strong", "color")}|${resolve("--grid-line", "color")}`,
          backgroundLayer: getComputedStyle(container).backgroundColor,
          gridImage: getComputedStyle(grid).backgroundImage,
          flowColorScheme: getComputedStyle(flow).colorScheme,
          lineColor: line ? getComputedStyle(line).color : null,
        };
      });
      // The canvas color and the design preview's grid lines are the app theme's (CV-02.1).
      expect(colors.backgroundLayer).toBe(colors.canvas);
      expect(colors.flowColorScheme).toBe(appTheme);
      for (const gridLine of colors.gridLines.split("|")) {
        expect(colors.gridImage).toContain(gridLine);
      }
      expect(colors.lineColor).not.toBeNull();
      // The canvas controls follow the app too.
      const controlsBackground = await page
        .getByRole("button", { name: "Zoom in" })
        .evaluate(
          (element) =>
            getComputedStyle(element.closest("[class*='bg-card']") ?? element).backgroundColor,
        );
      const cardColor = await page.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.backgroundColor = "var(--card)";
        document.body.append(probe);
        const value = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return value;
      });
      expect(controlsBackground).toBe(cardColor);
    });
  }
  test("CV-19.1 connection points are round 10px dots with a ring in the card color at every zoom, shown on hover, selection and drawing; header handles never", async ({
    page,
  }) => {
    await openBlog(page);
    const users = tableNode(page, "users");
    const dot = users.locator("[data-column-row] .column-dot").first();
    const headerHandles = users.locator(".table-anchor");
    const dotLook = () =>
      dot.evaluate((element) => {
        const style = getComputedStyle(element);
        const card = getComputedStyle(document.documentElement).getPropertyValue("--card");
        return {
          opacity: style.opacity,
          radius: style.borderTopLeftRadius,
          size: element.getBoundingClientRect().width,
          ringColor: style.borderTopColor,
          card: card.trim(),
        };
      });
    expect((await dotLook()).opacity).toBe("0");
    await users.locator(".table-header").hover();
    await expect.poll(async () => (await dotLook()).opacity).toBe("1");
    const atHundred = await dotLook();
    expect(atHundred.radius).toBe("9999px");
    expect(atHundred.size).toBeCloseTo(10, 1);
    // The ring is the card color, so the dot stands apart from the row and the line.
    const ringIsCard = await dot.evaluate((element) => {
      const probe = document.createElement("div");
      probe.style.color = "var(--card)";
      element.parentElement!.append(probe);
      const card = getComputedStyle(probe).color;
      probe.remove();
      return getComputedStyle(element).borderTopColor === card;
    });
    expect(ringIsCard).toBe(true);
    for (const handle of await headerHandles.all()) {
      expect(await handle.evaluate((element) => getComputedStyle(element).visibility)).toBe(
        "hidden",
      );
    }
    // 10px on screen at another zoom too.
    const firstZoom = (await canvasViewport(page)).zoom;
    await page.mouse.move(5, 5);
    for (let press = 0; press < 3; press++) {
      await page.keyboard.press("=");
    }
    await expect
      .poll(async () => (await canvasViewport(page)).zoom)
      .toBeGreaterThan(firstZoom + 0.2);
    await users.locator(".table-header").click();
    await expect.poll(async () => (await dotLook()).opacity).toBe("1");
    await page.mouse.move(5, 5);
    // Shown on the selected table without hovering, still 10px; the header handles still hidden.
    expect((await dotLook()).opacity).toBe("1");
    expect((await dotLook()).size).toBeCloseTo(10, 1);
    for (const handle of await headerHandles.all()) {
      expect(await handle.evaluate((element) => getComputedStyle(element).visibility)).toBe(
        "hidden",
      );
    }
    // While a relationship is drawn, every table shows its dots.
    const posts = tableNode(page, "posts");
    const postsDot = posts.locator("[data-column-row] .column-dot").first();
    await page.keyboard.press("Escape");
    await users.locator(".table-header").hover();
    const rightDot = users
      .locator("[data-column-row]")
      .first()
      .locator(".svelte-flow__handle-right");
    const start = (await rightDot.boundingBox())!;
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(start.x + 80, start.y + 60, { steps: 8 });
    await expect
      .poll(() => postsDot.evaluate((element) => getComputedStyle(element).opacity))
      .toBe("1");
    await page.mouse.up();
  });

  test("CV-19.2 a selected table has the blue border, the soft ring and four corner marks, and no hover outline", async ({
    page,
  }) => {
    await openBlog(page);
    const users = tableNode(page, "users");
    await expect(users.locator("[data-table-corner-mark]")).toHaveCount(0);
    await users.locator(".table-header").click();
    await expect(users.locator("[data-table-corner-mark]")).toHaveCount(4);
    const node = users.locator(".table-node");
    await node.hover();
    const look = await node.evaluate((element) => {
      const style = getComputedStyle(element);
      return { border: style.borderTopColor, outline: style.outlineStyle, shadow: style.boxShadow };
    });
    expect(look.outline).toBe("none");
    // The ring is a box shadow next to the shadow; the border is the blueprint blue.
    expect(look.shadow.split("rgb").length).toBeGreaterThan(2);
    expect(look.border).toBe(
      await node.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.color = "var(--blueprint)";
        document.body.append(probe);
        const blueprint = getComputedStyle(probe).color;
        probe.remove();
        return blueprint;
      }),
    );
    // Each mark sits on a corner of the table.
    const box = (await node.boundingBox())!;
    for (const mark of await users.locator("[data-table-corner-mark]").all()) {
      const markBox = (await mark.boundingBox())!;
      const centerX = markBox.x + markBox.width / 2;
      const centerY = markBox.y + markBox.height / 2;
      expect(
        Math.min(Math.abs(centerX - box.x), Math.abs(centerX - box.x - box.width)),
      ).toBeLessThan(2);
      expect(
        Math.min(Math.abs(centerY - box.y), Math.abs(centerY - box.y - box.height)),
      ).toBeLessThan(2);
    }
  });
});
