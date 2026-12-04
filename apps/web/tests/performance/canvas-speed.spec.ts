// The canvas stays fast with large diagrams (PF-01.4; budgets in performance-budgets.json,
// PF-03.2). A generated diagram of 500 or 2,000 tables (each linked to the one before, plus far
// links) is opened at 100%, 35% and 15% zoom and panned with the pan tool in four strokes, like
// a person dragging the view; a recorder in the page counts the frames and the main-thread
// tasks. No task may take over 50 ms, and the share of dropped frames stays under the budget for
// the table count. Each scenario may be measured once more when it misses (SPIKE-01, D11).
// The numbers of every attempt are attached to the test and printed. CANVAS_CPU_SLOWDOWN=4
// slows the page's CPU (Chrome's throttling) to stand in for a CI runner on a fast laptop.
// The minimap is shown in every scenario, with every table on it, so its frame follows the pan
// (CV-04.2: with 2,000 tables the minimap stays within these budgets).
import { readFileSync } from "node:fs";

import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";

import { canvasViewport, generateDiagram, openDiagramFile } from "../e2e/canvas-diagrams";

type CanvasBudgets = {
  longestTaskMilliseconds: number;
  droppedFrameShareByTableCount: Record<string, number>;
  panZooms: number[];
  attemptsPerScenario: number;
};

const budgets = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { canvas: CanvasBudgets }
).canvas;

type FrameReport = {
  /** Tables and lines drawn when the pan started, and how far the first stroke moved the view. */
  drawnTables?: number;
  drawnLines?: number;
  firstStrokeMoved?: number;
  frameCount: number;
  framesPerSecond: number;
  droppedFrameShare: number;
  longTaskCount: number;
  longestTaskMilliseconds: number;
  /** The longest gap between two frames, which also shows tasks under 50 ms. */
  longestFrameMilliseconds: number;
  /** PF-01.5: the longest gap between frames while the lasso was drawn and released. */
  lassoLongestFrameMilliseconds?: number;
};

/**
 * Records every animation frame and every long task (over 50 ms) between start and stop, in the
 * page. A frame interval over 1.5 refreshes counts the refreshes it missed as dropped.
 */
function installFrameRecorder() {
  type Recorder = { start: () => void; stop: () => FrameReport; refresh: number };
  const recorder = {
    refresh: 1000 / 60,
    frameTimes: [] as number[],
    longTasks: [] as number[],
    isRecording: false,
    startedAt: 0,
    observer: null as PerformanceObserver | null,
    start() {
      this.frameTimes = [];
      this.longTasks = [];
      this.isRecording = true;
      this.startedAt = performance.now();
      this.observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          this.longTasks.push(entry.duration);
        }
      });
      this.observer.observe({ type: "longtask", buffered: false });
      const step = (time: number) => {
        if (this.isRecording) {
          this.frameTimes.push(time);
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    },
    stop(): FrameReport {
      this.isRecording = false;
      for (const entry of this.observer?.takeRecords() ?? []) {
        this.longTasks.push(entry.duration);
      }
      this.observer?.disconnect();
      const duration = performance.now() - this.startedAt;
      const intervals = this.frameTimes
        .slice(1)
        .map((time, position) => time - this.frameTimes[position]!);
      const missed = intervals.reduce(
        (total, interval) =>
          total + (interval > this.refresh * 1.5 ? Math.round(interval / this.refresh) - 1 : 0),
        0,
      );
      const expected = intervals.length + missed;
      return {
        frameCount: intervals.length,
        framesPerSecond: intervals.length / (duration / 1000),
        droppedFrameShare: expected === 0 ? 0 : missed / expected,
        longTaskCount: this.longTasks.length,
        longestTaskMilliseconds: Math.max(0, ...this.longTasks),
        longestFrameMilliseconds: Math.max(0, ...intervals),
      };
    },
  };
  (window as unknown as { canvasFrameRecorder: Recorder }).canvasFrameRecorder =
    recorder as unknown as Recorder;
}

/** The display's refresh interval, measured while idle (16.7 ms at 60 Hz). */
async function measureRefresh(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const stamps: number[] = [];
        const step = (time: number) => {
          stamps.push(time);
          if (stamps.length < 61) {
            requestAnimationFrame(step);
            return;
          }
          const intervals = stamps
            .slice(1)
            .map((stamp, position) => stamp - stamps[position]!)
            .sort((first, second) => first - second);
          (
            window as unknown as { canvasFrameRecorder: { refresh: number } }
          ).canvasFrameRecorder.refresh = intervals[Math.floor(intervals.length / 2)]!;
          resolve();
        };
        requestAnimationFrame(step);
      }),
  );
}

const cpuSlowdown = Number(process.env.CANVAS_CPU_SLOWDOWN ?? 1);

const gridColumns = 25;
const cellWidth = 360;
const cellHeight = 220;

/** The view saved for the diagram before it opens: its middle at the zoom. */
async function saveViewAt(page: Page, diagramId: string, tableCount: number, zoom: number) {
  const rows = Math.ceil(tableCount / gridColumns);
  const middle = { x: (gridColumns * cellWidth) / 2, y: (rows * cellHeight) / 2 };
  await page.addInitScript(({ key, view }) => localStorage.setItem(key, JSON.stringify(view)), {
    key: `dbtablesketch.viewport.${diagramId}`,
    view: { x: 800 - middle.x * zoom, y: 500 - middle.y * zoom, zoom },
  });
}

/** Moves the pointer along a straight line at about 60 moves a second, like a real hand. */
async function strokeAlong(
  page: Page,
  from: { x: number; y: number },
  by: { x: number; y: number },
  durationMilliseconds: number,
) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  const started = Date.now();
  for (;;) {
    const progress = Math.min(1, (Date.now() - started) / durationMilliseconds);
    await page.mouse.move(from.x + by.x * progress, from.y + by.y * progress);
    if (progress >= 1) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
  await page.mouse.up();
}

/** Four strokes in a square (left, up, right, down) with the pan tool, 800 ms each. */
async function panInASquare(page: Page): Promise<FrameReport> {
  const canvas = (await page.getByTestId("diagram-canvas").boundingBox())!;
  const middle = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 };
  await page.evaluate(() =>
    (
      window as unknown as { canvasFrameRecorder: { start: () => void } }
    ).canvasFrameRecorder.start(),
  );
  const before = await canvasViewport(page);
  const drawnTables = await page.locator(".svelte-flow__node").count();
  const drawnLines = await page.locator(".svelte-flow__edge").count();
  await strokeAlong(page, { x: middle.x + 300, y: middle.y }, { x: -600, y: 0 }, 800);
  const firstStrokeMoved = before.x - (await canvasViewport(page)).x;
  await strokeAlong(page, { x: middle.x, y: middle.y + 200 }, { x: 0, y: -400 }, 800);
  await strokeAlong(page, { x: middle.x - 300, y: middle.y }, { x: 600, y: 0 }, 800);
  await strokeAlong(page, { x: middle.x, y: middle.y - 200 }, { x: 0, y: 400 }, 800);
  await page.waitForTimeout(200);
  const report = await page.evaluate(() =>
    (
      window as unknown as { canvasFrameRecorder: { stop: () => FrameReport } }
    ).canvasFrameRecorder.stop(),
  );
  return { ...report, drawnTables, drawnLines, firstStrokeMoved };
}

/**
 * PF-01.5: a Shift-drag lasso across the view that selects the tables it touches, measured, then
 * the pan with those tables selected. The lasso starts on empty canvas (between tables).
 */
async function lassoThenPan(page: Page): Promise<FrameReport> {
  const canvas = (await page.getByTestId("diagram-canvas").boundingBox())!;
  const start = await page.evaluate(
    (box) => {
      for (let y = box.y + 60; y < box.y + box.height / 2; y += 7) {
        for (let x = box.x + 60; x < box.x + box.width / 2; x += 7) {
          const element = document.elementFromPoint(x, y);
          if (element?.classList.contains("svelte-flow__pane")) {
            return { x, y };
          }
        }
      }
      return null;
    },
    { x: canvas.x, y: canvas.y, width: canvas.width, height: canvas.height },
  );
  expect(start, "an empty spot to start the lasso").not.toBeNull();
  await page.evaluate(() =>
    (
      window as unknown as { canvasFrameRecorder: { start: () => void } }
    ).canvasFrameRecorder.start(),
  );
  await page.keyboard.down("Shift");
  await strokeAlong(page, start!, { x: canvas.width * 0.4, y: canvas.height * 0.35 }, 800);
  await page.keyboard.up("Shift");
  await page.waitForTimeout(200);
  const lassoReport = await page.evaluate(() =>
    (
      window as unknown as { canvasFrameRecorder: { stop: () => FrameReport } }
    ).canvasFrameRecorder.stop(),
  );
  const selectedCount = await page.locator(".svelte-flow__node.selected").count();
  expect(selectedCount, "the lasso selected several tables").toBeGreaterThan(1);
  await page.getByRole("button", { name: "Pan", exact: true }).click();
  const panReport = await panInASquare(page);
  return {
    ...panReport,
    droppedFrameShare: Math.max(panReport.droppedFrameShare, lassoReport.droppedFrameShare),
    longTaskCount: panReport.longTaskCount + lassoReport.longTaskCount,
    longestTaskMilliseconds: Math.max(
      panReport.longestTaskMilliseconds,
      lassoReport.longestTaskMilliseconds,
    ),
    lassoLongestFrameMilliseconds: lassoReport.longestFrameMilliseconds,
  };
}

async function measurePan(
  page: Page,
  tableCount: number,
  zoom: number,
  withSelection = false,
): Promise<FrameReport> {
  // PF-01.5 uses the design preview's features too: every row of 25 tables is a group (its area
  // hugs the row), a sticky note sits beside every 40th table and the line from every 5th table
  // is shaped by hand (RL-12).
  const diagram = generateDiagram(tableCount, {
    farLinks: [tableCount - 1, tableCount / 2],
    ...(withSelection ? { groupSize: 25, noteEvery: 40, handShapedLineEvery: 5 } : {}),
  });
  await page.addInitScript(installFrameRecorder);
  await saveViewAt(page, diagram.id, tableCount, zoom);
  await openDiagramFile(page, diagram);
  // CV-04.2: the minimap is shown, with every table, while the view moves.
  await expect(page.getByRole("img", { name: "Minimap" })).toBeVisible();
  await expect(page.locator("[data-minimap-table]")).toHaveCount(tableCount);
  if (!withSelection) {
    await page.getByRole("button", { name: "Pan", exact: true }).click();
  }
  await page.waitForTimeout(800);
  if (cpuSlowdown > 1) {
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate: cpuSlowdown });
  }
  await measureRefresh(page);
  return withSelection ? lassoThenPan(page) : panInASquare(page);
}

/** Measures every zoom in the budgets file, each scenario once more when it misses. */
async function checkBudgets(
  browser: Browser,
  testInfo: TestInfo,
  tableCount: number,
  withSelection: boolean,
): Promise<void> {
  const droppedBudget = budgets.droppedFrameShareByTableCount[String(tableCount)]!;
  const failures: string[] = [];
  for (const zoom of budgets.panZooms) {
    const attempts: FrameReport[] = [];
    let isWithin = false;
    for (let attempt = 0; attempt < budgets.attemptsPerScenario && !isWithin; attempt++) {
      const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
      const page = await context.newPage();
      const report = await measurePan(page, tableCount, zoom, withSelection);
      await context.close();
      attempts.push(report);
      // The measurement is real: the view moved with the pointer and the tables were drawn.
      expect(report.firstStrokeMoved ?? 0).toBeGreaterThan(500);
      expect(report.drawnTables ?? 0).toBeGreaterThan(10);
      isWithin =
        report.longestTaskMilliseconds <= budgets.longestTaskMilliseconds &&
        report.droppedFrameShare <= droppedBudget;
    }
    const summary = attempts
      .map(
        (report) =>
          `${report.drawnTables} tables and ${report.drawnLines} lines drawn, moved ${report.firstStrokeMoved?.toFixed(0)} px, ${(report.droppedFrameShare * 100).toFixed(1)}% dropped, ${report.framesPerSecond.toFixed(0)} fps, ${report.longTaskCount} long tasks, longest ${report.longestTaskMilliseconds.toFixed(0)} ms, longest frame ${report.longestFrameMilliseconds.toFixed(0)} ms${report.lassoLongestFrameMilliseconds === undefined ? "" : ` (lasso ${report.lassoLongestFrameMilliseconds.toFixed(0)} ms)`}`,
      )
      .join("; ");
    const line = `${tableCount} tables at ${Math.round(zoom * 100)}%: ${summary}`;
    console.log(line);
    await testInfo.attach(`${tableCount}-tables-${Math.round(zoom * 100)}`, {
      body: JSON.stringify(attempts, null, 2),
      contentType: "application/json",
    });
    if (!isWithin) {
      failures.push(line);
    }
  }
  expect(
    failures,
    `budgets: no task over ${budgets.longestTaskMilliseconds} ms, at most ${droppedBudget * 100}% dropped frames`,
  ).toEqual([]);
}

const panZoomList = budgets.panZooms.map((zoom) => `${Math.round(zoom * 100)}%`).join(", ");

for (const tableCount of [500, 2000]) {
  test(`PF-01.4 panning ${tableCount.toLocaleString("en")} tables at ${panZoomList} stays within the frame and long-task budgets`, async ({
    browser,
  }, testInfo) => {
    await checkBudgets(browser, testInfo, tableCount, false);
  });

  test(`PF-01.5 a lasso selecting several tables, then panning ${tableCount.toLocaleString("en")} tables in groups with notes and hand-shaped lines, with them selected, at ${panZoomList}, stays within the same budgets`, async ({
    browser,
  }, testInfo) => {
    await checkBudgets(browser, testInfo, tableCount, true);
  });
}
