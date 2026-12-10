// Shared helpers for the canvas speed tests (PF-01.4, PF-01.5 and the low zoom measurements,
// D11): the budgets from performance-budgets.json, the frame and long-task recorder, the saved
// view, the pan strokes and the lasso, and the summary line every speed test prints.
import { readFileSync } from "node:fs";

import { expect, type Page } from "@playwright/test";

import { canvasViewport, generateDiagram, openDiagramFile } from "../e2e/canvas-diagrams";

export type CanvasBudgets = {
  longestTaskMilliseconds: number;
  droppedFrameShareByTableCount: Record<string, number>;
  panZooms: number[];
  attemptsPerScenario: number;
};

export const budgets = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { canvas: CanvasBudgets }
).canvas;

export type FrameReport = {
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
export function installFrameRecorder() {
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
export async function measureRefresh(page: Page): Promise<void> {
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

export const cpuSlowdown = Number(process.env.CANVAS_CPU_SLOWDOWN ?? 1);

export const gridColumns = 25;
export const cellWidth = 360;
export const cellHeight = 220;

/** The view saved for the diagram before it opens: its middle at the zoom. */
export async function saveViewAt(page: Page, diagramId: string, tableCount: number, zoom: number) {
  const rows = Math.ceil(tableCount / gridColumns);
  const middle = { x: (gridColumns * cellWidth) / 2, y: (rows * cellHeight) / 2 };
  await page.addInitScript(({ key, view }) => localStorage.setItem(key, JSON.stringify(view)), {
    key: `dbtablesketch.viewport.${diagramId}`,
    view: { x: 800 - middle.x * zoom, y: 500 - middle.y * zoom, zoom },
  });
}

/** Moves the pointer along a straight line at about 60 moves a second, like a real hand. */
export async function strokeAlong(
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

/**
 * The tables drawn: the rectangles the layer drew in its last frame while the tables are drawn
 * as rectangles (PF-01.6), otherwise the nodes Svelte Flow mounted.
 */
async function countDrawnTables(page: Page): Promise<number> {
  const rectangles = page.getByTestId("table-rectangles");
  if ((await rectangles.count()) > 0) {
    return Number((await rectangles.getAttribute("data-drawn-tables")) ?? 0);
  }
  return page.locator(".svelte-flow__node").count();
}

/** Four strokes in a square (left, up, right, down) with the pan tool, 800 ms each. */
export async function panInASquare(page: Page): Promise<FrameReport> {
  const canvas = (await page.getByTestId("diagram-canvas").boundingBox())!;
  const middle = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 };
  await page.evaluate(() =>
    (
      window as unknown as { canvasFrameRecorder: { start: () => void } }
    ).canvasFrameRecorder.start(),
  );
  const before = await canvasViewport(page);
  const drawnTables = await countDrawnTables(page);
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
export async function lassoThenPan(page: Page): Promise<FrameReport> {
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

export async function measurePan(
  page: Page,
  tableCount: number,
  zoom: number,
  withSelection = false,
  beforeMeasuring?: (page: Page) => Promise<void>,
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
  await beforeMeasuring?.(page);
  if (cpuSlowdown > 1) {
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate: cpuSlowdown });
  }
  await measureRefresh(page);
  return withSelection ? lassoThenPan(page) : panInASquare(page);
}

/** The one-line summary of a pan measurement that the speed tests print and attach. */
export function describeFrameReport(report: FrameReport): string {
  return `${report.drawnTables} tables and ${report.drawnLines} lines drawn, moved ${report.firstStrokeMoved?.toFixed(0)} px, ${(report.droppedFrameShare * 100).toFixed(1)}% dropped, ${report.framesPerSecond.toFixed(0)} fps, ${report.longTaskCount} long tasks, longest ${report.longestTaskMilliseconds.toFixed(0)} ms, longest frame ${report.longestFrameMilliseconds.toFixed(0)} ms${report.lassoLongestFrameMilliseconds === undefined ? "" : ` (lasso ${report.lassoLongestFrameMilliseconds.toFixed(0)} ms)`}`;
}
