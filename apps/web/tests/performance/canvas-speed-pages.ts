// Shared helpers for the canvas speed tests (PF-01.4, PF-01.5 and the low zoom measurements,
// D11): the budgets from performance-budgets.json, the frame and long-task recorder, the saved
// view, the pan strokes, the lasso, the presentation with drawings, and the summary line every
// speed test prints.
import { readFileSync } from "node:fs";

import { expect, type Page } from "@playwright/test";

import {
  canvasViewport,
  generateDiagram,
  openDiagramFile,
  withOptimizedView,
} from "../e2e/canvas-diagrams";

/** The long-task and dropped-frame budgets one scenario at one zoom is held to. */
export type PanBudget = {
  longestTaskMilliseconds: number;
  droppedFrameShare: number;
};

export type CanvasBudgets = {
  longestTaskMilliseconds: number;
  droppedFrameShareByTableCount: Record<string, number>;
  budgetsByTableCountAndZoom: Record<string, Record<string, PanBudget>>;
  /** CV-25.4: the default view's (Optimized view off) budgets for 500 tables, by zoom. */
  defaultViewBudgetsByZoom: Record<string, PanBudget>;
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
  /**
   * The DOM under Svelte Flow's tables and lines when the pan started: what each mounted table
   * and line costs to insert, style, lay out and paint.
   */
  drawnElements?: DrawnElements;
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
  /** PF-01.5: the presentation drawings on the canvas while it was panned. */
  drawnDrawings?: number;
  /**
   * Every animation frame over 50 ms (Chromium's Long Animation Frames API), with the scripts
   * that ran in it, so a long task names its cause. Measurement only: no pass rule reads it.
   */
  longFrames: LongAnimationFrame[];
  /**
   * With CANVAS_PROFILE=1, or in the traced measurement after the budgeted attempts (#694; a
   * diagnosis, never in a budgeted attempt): the longest main-thread task of the measured pan and
   * the work with the most self time in it, from a browser trace.
   */
  longestTaskWork?: string[];
  /**
   * With CANVAS_PROFILE=1 only, PF-01.5 lasso: the functions with the most self and total time
   * in the busiest 150 ms of the lasso (its release), from a sampling CPU profile.
   */
  lassoReleaseWork?: string[];
};

/** Elements and text nodes under Svelte Flow's tables (`.svelte-flow__nodes`) and lines. */
export type DrawnElements = {
  tableElements: number;
  tableTextNodes: number;
  lineElements: number;
};

/** A script that ran in a long animation frame, as the browser attributes it. */
export type LongFrameScript = {
  sourceURL: string;
  sourceFunctionName: string;
  sourceCharPosition: number;
  invoker: string;
  invokerType: string;
  duration: number;
  forcedStyleAndLayoutDuration: number;
};

/** An animation frame over 50 ms: how long it took, how long it blocked, and its scripts. */
export type LongAnimationFrame = {
  duration: number;
  blockingDuration: number;
  /** The time from the frame's render start (rAF callbacks, style, layout, paint) to its end. */
  renderDuration: number;
  /** The time from the frame's style and layout start to its end. */
  styleAndLayoutDuration: number;
  scripts: LongFrameScript[];
};

/**
 * What a speed test does: `pan` pans with the pan tool (PF-01.4); `lasso` and `presentation` use
 * the design preview's features (PF-01.5): a lasso selection before the pan, or presenting with
 * drawings and panning with the presentation's Pan tool.
 */
export type PanScenario = "pan" | "lasso" | "presentation";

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
    longFrames: [] as LongAnimationFrame[],
    isRecording: false,
    startedAt: 0,
    observer: null as PerformanceObserver | null,
    frameObserver: null as PerformanceObserver | null,
    keepLongFrames(entries: PerformanceEntryList) {
      type FrameTiming = PerformanceEntry & {
        blockingDuration: number;
        renderStart: number;
        styleAndLayoutStart: number;
        scripts: (PerformanceEntry & {
          sourceURL: string;
          sourceFunctionName: string;
          sourceCharPosition: number;
          invoker: string;
          invokerType: string;
          forcedStyleAndLayoutDuration: number;
        })[];
      };
      for (const entry of entries as FrameTiming[]) {
        if (entry.duration <= 50) {
          continue;
        }
        const end = entry.startTime + entry.duration;
        this.longFrames.push({
          duration: entry.duration,
          blockingDuration: entry.blockingDuration,
          renderDuration: entry.renderStart > 0 ? end - entry.renderStart : 0,
          styleAndLayoutDuration:
            entry.styleAndLayoutStart > 0 ? end - entry.styleAndLayoutStart : 0,
          scripts: entry.scripts.map((script) => ({
            sourceURL: script.sourceURL,
            sourceFunctionName: script.sourceFunctionName,
            sourceCharPosition: script.sourceCharPosition,
            invoker: script.invoker,
            invokerType: script.invokerType,
            duration: script.duration,
            forcedStyleAndLayoutDuration: script.forcedStyleAndLayoutDuration,
          })),
        });
      }
    },
    start() {
      this.frameTimes = [];
      this.longTasks = [];
      this.longFrames = [];
      this.isRecording = true;
      this.startedAt = performance.now();
      this.observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          this.longTasks.push(entry.duration);
        }
      });
      this.observer.observe({ type: "longtask", buffered: false });
      if (PerformanceObserver.supportedEntryTypes.includes("long-animation-frame")) {
        this.frameObserver = new PerformanceObserver((list) =>
          this.keepLongFrames(list.getEntries()),
        );
        this.frameObserver.observe({ type: "long-animation-frame", buffered: false });
      }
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
      this.keepLongFrames(this.frameObserver?.takeRecords() ?? []);
      this.frameObserver?.disconnect();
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
        longFrames: this.longFrames,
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

/** CANVAS_PROFILE=1 records a browser trace of each measured pan, to find what a long task runs. */
const isProfiling = process.env.CANVAS_PROFILE === "1";

const traceCategories = [
  "toplevel",
  "devtools.timeline",
  "v8",
  "blink.gc",
  "disabled-by-default-v8.gc",
  "disabled-by-default-devtools.timeline.invalidationTracking",
];

/**
 * The categories of a trace saved as a file (#694): what a browser's performance panel records,
 * with the sampling CPU profile and garbage collection, without invalidation tracking (heavy).
 */
const savedTraceCategories = [
  "toplevel",
  "devtools.timeline",
  "disabled-by-default-devtools.timeline",
  "disabled-by-default-devtools.timeline.frame",
  "disabled-by-default-devtools.timeline.stack",
  "v8.execute",
  "disabled-by-default-v8.cpu_profiler",
  "blink.gc",
  "disabled-by-default-v8.gc",
  "blink.user_timing",
  "latencyInfo",
];

/**
 * #694: a trace of the 2,000-table scenarios at 15% is saved on CI (or with CANVAS_TRACE=1), from
 * one more measurement after the budgeted attempts, so tracing never slows a measured attempt.
 */
export const isSavingTraces = Boolean(process.env.CI) || process.env.CANVAS_TRACE === "1";

/** The table count and zoom whose scenarios get a saved trace (#694). */
export const tracedTableCount = 2000;
export const tracedZoom = 0.15;

/** One traced measurement: a name for its files and a style the test adds before it pans. */
export type TraceVariant = { name: string; style: string };

/**
 * #694 part 3: the traced measurements, never budgeted. Each variant adds a style before the pan
 * to switch one suspect off, so its trace shows what that suspect costs (part 3 traced the grid,
 * the minimap and the viewport on a layer of its own this way, findings M6; part 4 the viewport
 * layer again with the minimap and grid hidden, then the nodes' own transforms, findings M7; part 5
 * showed that last variant moved the tables out of the view rather than measuring their transforms,
 * findings M8). Only the baseline is traced now; a new suspect adds its variant here.
 */
export const traceVariants: TraceVariant[] = [{ name: "baseline", style: "" }];

/**
 * CV-25.4 (part 5 of the canvas-lines-and-detail plan): the default view's 500-table pan at 15%
 * (Optimized view off, every row drawn) is traced on CI too, once per variant, to find what its
 * long tasks cost. Each variant switches one suspect off with a style. The first run (findings in
 * the plan's measurements.md) showed the rows hold most of the cost; these split it among the
 * connection dots' transforms, their opacity, the dots themselves, the rows' own positioning and
 * the rows' icons.
 */
export const defaultViewTracedZoom = 0.15;
export const defaultViewTraceVariants: TraceVariant[] = [
  { name: "baseline", style: "" },
  { name: "dots-without-transform", style: ".svelte-flow__handle { transform: none !important; }" },
  {
    name: "dots-hidden-not-transparent",
    style: ".svelte-flow__handle { opacity: 1 !important; visibility: hidden !important; }",
  },
  { name: "dots-removed", style: ".svelte-flow__handle { display: none !important; }" },
  { name: "rows-not-positioned", style: "[data-column-row] { position: static !important; }" },
  { name: "row-icons-removed", style: "[data-column-row] svg { display: none !important; }" },
];

type TraceEvent = {
  name: string;
  ph: string;
  ts: number;
  dur?: number;
  pid: number;
  tid: number;
  args?: {
    name?: string;
    elementCount?: number;
    beginData?: { dirtyObjects?: number; totalObjects?: number };
    data?: { reason?: string; nodeName?: string; invalidationSet?: unknown };
  };
};

/**
 * The 2 longest tasks on the page's main thread in a browser trace, each as its length and the 8
 * kinds of work with the most self time in it (`name milliseconds`).
 */
export function longestTaskWorkOf(traceEvents: TraceEvent[]): string[] {
  const mainThreads = new Set(
    traceEvents
      .filter((event) => event.name === "thread_name" && event.args?.name === "CrRendererMain")
      .map((event) => `${event.pid}:${event.tid}`),
  );
  const onMain = traceEvents.filter(
    (event) =>
      event.ph === "X" && event.dur !== undefined && mainThreads.has(`${event.pid}:${event.tid}`),
  );
  const longestTasks = onMain
    .filter((event) => event.name === "RunTask" || event.name === "ThreadControllerImpl::RunTask")
    .sort((first, second) => second.dur! - first.dur!)
    .slice(0, 2);
  const invalidationCounts = new Map<string, number>();
  for (const event of traceEvents) {
    if (event.name.endsWith("InvalidationTracking") && event.args?.data) {
      const key = `${event.name.replace("InvalidationTracking", "")} ${event.args.data.reason ?? ""} ${event.args.data.nodeName ?? ""}`;
      invalidationCounts.set(key, (invalidationCounts.get(key) ?? 0) + 1);
    }
  }
  const invalidations = [...invalidationCounts]
    .sort((first, second) => second[1] - first[1])
    .slice(0, 6)
    .map(([key, count]) => `${key} x${count}`);
  // The pan's typical frame, to tell the work of every frame from the mounting in the longest:
  // the middle one of the tasks over 8 ms (input and render frames), by length.
  const frameTasks = onMain
    .filter(
      (event) =>
        (event.name === "RunTask" || event.name === "ThreadControllerImpl::RunTask") &&
        event.dur! > 8_000,
    )
    .sort((first, second) => first.dur! - second.dur!);
  const typicalTask = frameTasks[Math.floor(frameTasks.length / 2)];
  return [
    ...longestTasks.flatMap((longest) => workInTask(onMain, longest)),
    ...(typicalTask
      ? [`typical of ${frameTasks.length} tasks over 8 ms:`, ...workInTask(onMain, typicalTask)]
      : []),
    `invalidations: ${invalidations.join(", ") || "none"}`,
  ];
}

/** The task's length, then the 8 kinds of work with the most self time in it. */
function workInTask(onMain: TraceEvent[], longest: TraceEvent): string[] {
  const inside = onMain
    .filter(
      (event) =>
        event.pid === longest.pid &&
        event.tid === longest.tid &&
        event.ts >= longest.ts &&
        event.ts + event.dur! <= longest.ts + longest.dur!,
    )
    .sort((first, second) => first.ts - second.ts || second.dur! - first.dur!);
  const selfTimeByName = new Map<string, number>();
  const open: { event: TraceEvent; childTime: number }[] = [];
  const close = (until: number) => {
    while (open.length > 0) {
      const last = open[open.length - 1]!;
      if (last.event.ts + last.event.dur! > until) {
        break;
      }
      open.pop();
      const self = last.event.dur! - last.childTime;
      selfTimeByName.set(last.event.name, (selfTimeByName.get(last.event.name) ?? 0) + self);
    }
  };
  for (const event of inside) {
    close(event.ts);
    if (open.length > 0) {
      open[open.length - 1]!.childTime += event.dur!;
    }
    open.push({ event, childTime: 0 });
  }
  close(Number.POSITIVE_INFINITY);
  const work = [...selfTimeByName]
    .sort((first, second) => second[1] - first[1])
    .slice(0, 8)
    .map(([name, microseconds]) => `${name} ${(microseconds / 1000).toFixed(1)} ms`);
  const styledElements = inside
    .filter((event) => event.name === "UpdateLayoutTree")
    .reduce((total, event) => total + (event.args?.elementCount ?? 0), 0);
  const layouts = inside
    .filter((event) => event.name === "Layout" && event.args?.beginData)
    .map(
      (event) => `${event.args!.beginData!.dirtyObjects}/${event.args!.beginData!.totalObjects}`,
    );
  return [
    `task ${(longest.dur! / 1000).toFixed(1)} ms (styled ${styledElements} elements, layout dirty/total ${layouts.join(" ") || "none"})`,
    ...work,
  ];
}

type CpuProfile = {
  nodes: {
    id: number;
    children?: number[];
    callFrame: { functionName: string; url: string; lineNumber: number; columnNumber: number };
  }[];
  samples: number[];
  timeDeltas: number[];
};

/**
 * The 10 functions with the most self time and the 10 with the most total time (their own and
 * their callees') in the busiest 150 ms of a CPU profile (the window with the least idle time),
 * each as `name file:line:column milliseconds`.
 */
export function busiestFunctionsOf(profile: CpuProfile): string[] {
  const nodeById = new Map(profile.nodes.map((node) => [node.id, node]));
  const parentById = new Map<number, number>();
  for (const node of profile.nodes) {
    for (const childId of node.children ?? []) {
      parentById.set(childId, node.id);
    }
  }
  const sampleTimes: number[] = [];
  let time = 0;
  for (const delta of profile.timeDeltas) {
    time += delta;
    sampleTimes.push(time);
  }
  const selfTimes = sampleTimes.map((sampleTime, position) =>
    position + 1 < sampleTimes.length ? sampleTimes[position + 1]! - sampleTime : 0,
  );
  const isIdle = (position: number) =>
    nodeById.get(profile.samples[position]!)?.callFrame.functionName === "(idle)";
  const windowMicroseconds = 150_000;
  let busiest = { start: 0, end: 0, busyTime: -1 };
  let windowStart = 0;
  let busyTime = 0;
  for (let position = 0; position < sampleTimes.length; position++) {
    busyTime += isIdle(position) ? 0 : selfTimes[position]!;
    while (sampleTimes[position]! - sampleTimes[windowStart]! > windowMicroseconds) {
      busyTime -= isIdle(windowStart) ? 0 : selfTimes[windowStart]!;
      windowStart += 1;
    }
    if (busyTime > busiest.busyTime) {
      busiest = { start: windowStart, end: position, busyTime };
    }
  }
  const nameOf = (nodeId: number) => {
    const frame = nodeById.get(nodeId)!.callFrame;
    return `${frame.functionName || "(anonymous)"} ${frame.url.split("/").pop() ?? ""}:${frame.lineNumber}:${frame.columnNumber}`;
  };
  const selfTimeByFunction = new Map<string, number>();
  const totalTimeByFunction = new Map<string, number>();
  for (let position = busiest.start; position <= busiest.end; position++) {
    const nodeId = profile.samples[position]!;
    if (isIdle(position)) {
      continue;
    }
    const sampleTime = selfTimes[position]!;
    const selfName = nameOf(nodeId);
    selfTimeByFunction.set(selfName, (selfTimeByFunction.get(selfName) ?? 0) + sampleTime);
    const namesOnStack = new Set<string>();
    for (let stackId: number | undefined = nodeId; stackId !== undefined;) {
      namesOnStack.add(nameOf(stackId));
      stackId = parentById.get(stackId);
    }
    for (const name of namesOnStack) {
      totalTimeByFunction.set(name, (totalTimeByFunction.get(name) ?? 0) + sampleTime);
    }
  }
  const topTen = (timeByFunction: Map<string, number>) =>
    [...timeByFunction]
      .sort((first, second) => second[1] - first[1])
      .slice(0, 10)
      .map(([name, microseconds]) => `${name} ${(microseconds / 1000).toFixed(1)} ms`);
  return [
    `busy ${(busiest.busyTime / 1000).toFixed(1)} ms, self:`,
    ...topTen(selfTimeByFunction),
    "total:",
    ...topTen(totalTimeByFunction),
  ];
}

/** From this zoom the canvas draws every column (PF-01.2, `canvas-geometry.ts`). */
const fullDetailZoom = 0.5;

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

/**
 * The lines drawn: the edges Svelte Flow mounted plus the paths the plain lines layer drew
 * (PF-01.4, D5 of the steady pan plan), so it counts the same lines whichever draws them.
 */
async function countDrawnLines(page: Page): Promise<number> {
  const plainLines = page.getByTestId("plain-lines");
  const plainLineCount =
    (await plainLines.count()) > 0
      ? Number((await plainLines.getAttribute("data-drawn-lines")) ?? 0)
      : 0;
  return (await page.locator(".svelte-flow__edge").count()) + plainLineCount;
}

/**
 * The elements and text nodes mounted for tables and for lines (Svelte Flow's edges and the
 * plain lines layer's paths).
 */
async function countDrawnElements(page: Page): Promise<DrawnElements> {
  return page.evaluate(() => {
    const tables = document.querySelector(".svelte-flow__nodes");
    const lines = document.querySelector(".svelte-flow__edges");
    const plainLines = document.querySelector("[data-testid=plain-lines]");
    let tableTextNodes = 0;
    if (tables) {
      const walker = document.createTreeWalker(tables, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        tableTextNodes += 1;
      }
    }
    return {
      tableElements: tables?.querySelectorAll("*").length ?? 0,
      tableTextNodes,
      lineElements:
        (lines?.querySelectorAll("*").length ?? 0) +
        (plainLines?.querySelectorAll("*").length ?? 0),
    };
  });
}

/** Four strokes in a square (left, up, right, down) with the pan tool, 800 ms each. */
export async function panInASquare(page: Page): Promise<FrameReport> {
  const canvas = (await page.getByTestId("diagram-canvas").boundingBox())!;
  const middle = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 };
  // Counted before the recording starts, so the count is not measured.
  const drawnElements = await countDrawnElements(page);
  await page.evaluate(() =>
    (
      window as unknown as { canvasFrameRecorder: { start: () => void } }
    ).canvasFrameRecorder.start(),
  );
  const before = await canvasViewport(page);
  const drawnTables = await countDrawnTables(page);
  const drawnLines = await countDrawnLines(page);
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
  return { ...report, drawnTables, drawnLines, drawnElements, firstStrokeMoved };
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
  const profiler = isProfiling ? await page.context().newCDPSession(page) : null;
  if (profiler) {
    await profiler.send("Profiler.enable");
    await profiler.send("Profiler.setSamplingInterval", { interval: 200 });
    await profiler.send("Profiler.start");
  }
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
  let lassoReleaseWork: string[] | undefined;
  if (profiler) {
    const { profile } = (await profiler.send("Profiler.stop")) as { profile: CpuProfile };
    lassoReleaseWork = busiestFunctionsOf(profile);
  }
  const selectedCount = await page.locator(".svelte-flow__node.selected").count();
  expect(selectedCount, "the lasso selected several tables").toBeGreaterThan(1);
  await page.getByRole("button", { name: "Pan", exact: true }).click();
  // Picking the Pan tool restyles every mounted table (they stop being draggable). The plain pan
  // picks it before measuring, so here too that frame renders before the pan is measured (D6 of
  // the steady pan plan): the measured pan is the same strokes, without the tool switch.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.waitForTimeout(200);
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
    longFrames: [...lassoReport.longFrames, ...panReport.longFrames],
    lassoReleaseWork,
  };
}

/** Waits until the view stops moving (a glide such as the fit when presenting starts). */
async function waitForStillView(page: Page) {
  let last = await canvasViewport(page);
  await expect
    .poll(async () => {
      const now = await canvasViewport(page);
      const isStill = now.x === last.x && now.y === last.y && now.zoom === last.zoom;
      last = now;
      return isStill;
    })
    .toBe(true);
}

/** Drags from a point by (dx, dy) in small steps, like a hand drawing a stroke. */
async function dragBy(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 8 });
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 });
  await page.mouse.up();
}

/**
 * PF-01.5 (D5): presents (which fits the diagram), zooms to the measured zoom with Ctrl and the
 * wheel around the middle of the view, draws three pen strokes, an arrow and a box there, then
 * picks the presentation's Pan tool, so the pan runs with the drawings on the canvas. The
 * presentation is read-only, so it has its own scenario beside the lasso.
 */
async function presentWithDrawings(page: Page, zoom: number): Promise<number> {
  await page.getByRole("button", { name: "Present", exact: true }).click();
  const presentationBar = page.getByRole("toolbar", { name: "Presentation tools" });
  await expect(presentationBar).toBeVisible();
  await waitForStillView(page);
  const canvas = (await page.getByTestId("diagram-canvas").boundingBox())!;
  const middle = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 };
  // Ctrl and the wheel scale the zoom by exp(-deltaY / 100) (canvas-view.svelte, handleWheel).
  // The aim is a hair above the zoom, so 15% never rounds below the rectangles cut-off (PF-01.6).
  const fittedZoom = (await canvasViewport(page)).zoom;
  await page.mouse.move(middle.x, middle.y);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, 100 * Math.log(fittedZoom / (zoom * 1.001)));
  await page.keyboard.up("Control");
  await waitForStillView(page);
  expect((await canvasViewport(page)).zoom).toBeCloseTo(zoom, 2);
  const pickTool = (name: string) =>
    presentationBar.getByRole("radio", { name, exact: true }).click();
  await pickTool("Pen");
  for (const offset of [-120, -60, 0]) {
    await dragBy(page, { x: middle.x - 200, y: middle.y + offset }, 160, 40);
  }
  await pickTool("Arrow");
  await dragBy(page, { x: middle.x + 40, y: middle.y - 120 }, 140, 80);
  await pickTool("Box");
  await dragBy(page, { x: middle.x + 40, y: middle.y + 20 }, 160, 90);
  const drawings = page.locator("[data-presentation-drawings] [data-drawing]");
  await expect(drawings).toHaveCount(5);
  await pickTool("Pan");
  return drawings.count();
}

/** What a pan measurement may change: a step before measuring, a saved trace, the view switch. */
export type MeasurePanOptions = {
  beforeMeasuring?: (page: Page) => Promise<void>;
  tracePath?: string;
  /**
   * Optimized view (CV-25), on by default: the PF-01.4 to PF-01.6 budgets were set for its levels
   * of detail and rectangles (D3); CV-25.4 measures the default view with it off.
   */
  isOptimizedViewOn?: boolean;
};

export async function measurePan(
  page: Page,
  tableCount: number,
  zoom: number,
  scenario: PanScenario = "pan",
  { beforeMeasuring, tracePath, isOptimizedViewOn = true }: MeasurePanOptions = {},
): Promise<FrameReport> {
  // PF-01.5 uses the design preview's features too: every row of 25 tables is a group (its area
  // hugs the row), a sticky note sits beside every 40th table, the line from every 5th table is
  // shaped by hand (RL-12), every 3rd table has an enum column and every 4th the AI, = and
  // unique badges.
  const diagram = generateDiagram(tableCount, {
    farLinks: [tableCount - 1, tableCount / 2],
    ...(scenario === "pan"
      ? {}
      : { groupSize: 25, noteEvery: 40, handShapedLineEvery: 5, enumEvery: 3, badgeEvery: 4 }),
  });
  await page.addInitScript(installFrameRecorder);
  // The PF-01.4 to PF-01.6 budgets were set for the levels of detail and the rectangles, which
  // only Optimized view draws (D3 of the canvas-lines-and-detail plan).
  if (isOptimizedViewOn) {
    await withOptimizedView(page);
  }
  await saveViewAt(page, diagram.id, tableCount, zoom);
  await openDiagramFile(page, diagram);
  // CV-04.2: the minimap is shown, with every table, while the view moves.
  await expect(page.getByRole("img", { name: "Minimap" })).toBeVisible();
  await expect(page.locator("[data-minimap-table]")).toHaveCount(tableCount);
  if (scenario === "pan") {
    await page.getByRole("button", { name: "Pan", exact: true }).click();
  }
  if (scenario !== "pan" && zoom >= fullDetailZoom) {
    // The design preview's features are drawn at full detail: enum types and attribute badges.
    await expect(page.locator("[data-auto-increment]").first()).toBeVisible();
    await expect(
      page
        .getByTestId("column-type")
        .filter({ hasText: /status_\d{4}/ })
        .first(),
    ).toBeVisible();
  }
  const drawnDrawings =
    scenario === "presentation" ? await presentWithDrawings(page, zoom) : undefined;
  await page.waitForTimeout(800);
  await beforeMeasuring?.(page);
  if (cpuSlowdown > 1) {
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate: cpuSlowdown });
  }
  await measureRefresh(page);
  const browser = isProfiling || tracePath ? page.context().browser() : null;
  if (browser) {
    await browser.startTracing(page, {
      categories: tracePath ? savedTraceCategories : traceCategories,
      ...(tracePath ? { path: tracePath } : {}),
    });
  }
  const report =
    scenario === "lasso"
      ? await lassoThenPan(page)
      : { ...(await panInASquare(page)), drawnDrawings };
  if (browser) {
    const trace = JSON.parse((await browser.stopTracing()).toString("utf8")) as {
      traceEvents: TraceEvent[];
    };
    report.longestTaskWork = longestTaskWorkOf(trace.traceEvents);
  }
  return report;
}

/**
 * The longest animation frame over 50 ms and its 3 longest scripts, or nothing when there was
 * none: where a long task came from.
 */
function describeLongestFrame(report: FrameReport): string {
  const longest = report.longFrames.reduce<LongAnimationFrame | undefined>(
    (found, frame) => (found === undefined || frame.duration > found.duration ? frame : found),
    undefined,
  );
  if (longest === undefined) {
    return "";
  }
  const scripts = [...longest.scripts]
    .sort((first, second) => second.duration - first.duration)
    .slice(0, 3)
    .map(
      (script) =>
        `${script.invoker} ${script.sourceFunctionName || "(anonymous)"} at ${script.sourceURL.split("/").pop()}:${script.sourceCharPosition} ${script.duration.toFixed(0)} ms (forced layout ${script.forcedStyleAndLayoutDuration.toFixed(0)} ms)`,
    )
    .join(" | ");
  return `, ${report.longFrames.length} long frames, longest ${longest.duration.toFixed(0)} ms (blocking ${longest.blockingDuration.toFixed(0)} ms, render ${longest.renderDuration.toFixed(0)} ms, style and layout ${longest.styleAndLayoutDuration.toFixed(0)} ms): ${scripts || "no scripts"}`;
}

/**
 * Every long animation frame's scripts grouped by invoker, function and place (`file:position`),
 * each with how many frames it ran in and its total time, longest first, plus the long frames
 * with no script (rendering, garbage collection or browser work only), so every run names what
 * its long frames ran, not only a failing one (#694).
 */
export function describeLongFrameScripts(report: FrameReport): string {
  if (report.longFrames.length === 0) {
    return "";
  }
  const scriptGroups = new Map<string, { frameCount: number; milliseconds: number }>();
  let framesWithoutScripts = 0;
  for (const frame of report.longFrames) {
    if (frame.scripts.length === 0) {
      framesWithoutScripts += 1;
    }
    for (const script of frame.scripts) {
      const place = `${script.sourceURL.split("/").pop()}:${script.sourceCharPosition}`;
      const key = `${script.invoker} ${script.sourceFunctionName || "(anonymous)"} at ${place}`;
      const group = scriptGroups.get(key) ?? { frameCount: 0, milliseconds: 0 };
      group.frameCount += 1;
      group.milliseconds += script.duration;
      scriptGroups.set(key, group);
    }
  }
  const renderMilliseconds = report.longFrames.reduce(
    (total, frame) => total + frame.renderDuration,
    0,
  );
  const styleAndLayoutMilliseconds = report.longFrames.reduce(
    (total, frame) => total + frame.styleAndLayoutDuration,
    0,
  );
  const groups = [...scriptGroups]
    .sort((first, second) => second[1].milliseconds - first[1].milliseconds)
    .map(
      ([key, group]) => `${key} in ${group.frameCount} frames ${group.milliseconds.toFixed(0)} ms`,
    );
  return `, long frame scripts: ${[...groups, `no script in ${framesWithoutScripts} frames`].join(" | ")} (render ${renderMilliseconds.toFixed(0)} ms, style and layout ${styleAndLayoutMilliseconds.toFixed(0)} ms in all long frames)`;
}

/** The one-line summary of a pan measurement that the speed tests print and attach. */
export function describeFrameReport(report: FrameReport): string {
  const elements = report.drawnElements
    ? ` (${report.drawnElements.tableElements} elements and ${report.drawnElements.tableTextNodes} text nodes under the tables, ${report.drawnElements.lineElements} elements under the lines)`
    : "";
  return `${report.drawnTables} tables and ${report.drawnLines} lines drawn${elements}, moved ${report.firstStrokeMoved?.toFixed(0)} px, ${(report.droppedFrameShare * 100).toFixed(1)}% dropped, ${report.framesPerSecond.toFixed(0)} fps, ${report.longTaskCount} long tasks, longest ${report.longestTaskMilliseconds.toFixed(0)} ms, longest frame ${report.longestFrameMilliseconds.toFixed(0)} ms${report.lassoLongestFrameMilliseconds === undefined ? "" : ` (lasso ${report.lassoLongestFrameMilliseconds.toFixed(0)} ms)`}${report.drawnDrawings === undefined ? "" : `, ${report.drawnDrawings} drawings`}${describeLongestFrame(report)}${describeLongFrameScripts(report)}${report.longestTaskWork ? `, longest task: ${report.longestTaskWork.join(" | ")}` : ""}${report.lassoReleaseWork ? `, lasso release: ${report.lassoReleaseWork.join(" | ")}` : ""}`;
}
