// SPIKE-01 (#305): scripted pan, zoom, drag and lasso on generated diagrams of 500, 2,000 and
// 5,000 tables, with the frame, long task and memory numbers written to results/<project>.jsonl.
// Suites (SPIKE_SUITE): `main` runs every gesture per size and setup; `cutoffs` pans at fixed
// zooms with a forced level of detail, to find the zoom cut-offs that hold the targets.
// Filters: SPIKE_SIZES=500,2000 SPIKE_SETUPS=plain,culled,react.
import { appendFileSync } from "node:fs";

import { expect, test, type CDPSession, type Page } from "@playwright/test";

type Point = { x: number; y: number };
type Setup = "plain" | "culled" | "react";

const suite = process.env.SPIKE_SUITE ?? "main";
const sizes = (process.env.SPIKE_SIZES ?? "500,2000,5000").split(",").map(Number);
const setups = (process.env.SPIKE_SETUPS ?? "plain,culled").split(",") as Setup[];
const moveIntervalMilliseconds = 16;
/** Extra URL settings for a variant (`&visible=0`), and the label its results get (`own-culling`). */
const variantSettings = process.env.SPIKE_EXTRA ?? "";
const variantLabel = process.env.SPIKE_LABEL ? `-${process.env.SPIKE_LABEL}` : "";

function pageUrl(setup: Setup, tableCount: number, extra = ""): string {
  if (setup === "react") {
    return `/spike/react-flow?tables=${tableCount}${extra}`;
  }
  return `/spike/canvas?tables=${tableCount}&setup=${setup}${extra}`;
}

async function readMetrics(session: CDPSession): Promise<Record<string, number>> {
  const { metrics } = await session.send("Performance.getMetrics");
  return Object.fromEntries(metrics.map((metric) => [metric.name, metric.value]));
}

/** Moves the mouse along a path at about 60 moves per second, like a real pointer. */
async function moveAlong(page: Page, path: (progress: number) => Point, durationMilliseconds: number): Promise<void> {
  const started = Date.now();
  for (;;) {
    const elapsed = Date.now() - started;
    if (elapsed >= durationMilliseconds) {
      const end = path(1);
      await page.mouse.move(end.x, end.y);
      return;
    }
    const point = path(elapsed / durationMilliseconds);
    await page.mouse.move(point.x, point.y);
    const nextMove = started + (Math.floor(elapsed / moveIntervalMilliseconds) + 1) * moveIntervalMilliseconds;
    const wait = nextMove - Date.now();
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

async function settle(page: Page): Promise<void> {
  await page.waitForTimeout(400);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

/** Centers the view on the diagram at a zoom and waits for the canvas to catch up. */
async function viewMiddleAt(page: Page, zoom: number): Promise<void> {
  await page.evaluate(async (targetZoom) => {
    const spike = (window as never as { spike: { summary: { width: number; height: number }; setViewport: (viewport: unknown) => Promise<void> } }).spike;
    await spike.setViewport({
      x: -(spike.summary.width / 2) * targetZoom + window.innerWidth / 2,
      y: -(spike.summary.height / 2) * targetZoom + window.innerHeight / 2,
      zoom: targetZoom,
    });
  }, zoom);
  await settle(page);
}

async function point(page: Page, helper: "emptyPoint" | "tableHeaderPoint" | "groupHeaderPoint"): Promise<Point | null> {
  return page.evaluate((name) => (window as never as { spike: Record<string, () => Point | null> }).spike[name]!(), helper);
}

type GestureResult = Record<string, unknown>;

/** Four strokes in a square (left, up, right, down), 700 px each, re-gripping empty canvas. */
async function pan(page: Page): Promise<GestureResult> {
  const strokes: Point[] = [
    { x: -700, y: 0 },
    { x: 0, y: -450 },
    { x: 700, y: 0 },
    { x: 0, y: 450 },
  ];
  let strokesDone = 0;
  for (const stroke of strokes) {
    const start = await point(page, "emptyPoint");
    if (!start) {
      continue;
    }
    // Keep the stroke on screen: start from the side it moves away from.
    const origin = {
      x: stroke.x < 0 ? Math.max(start.x, 900) : stroke.x > 0 ? Math.min(start.x, 380) : start.x,
      y: stroke.y < 0 ? Math.max(start.y, 600) : stroke.y > 0 ? Math.min(start.y, 200) : start.y,
    };
    const grip = (await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.classList.contains("svelte-flow__pane") || document.elementFromPoint(x, y)?.classList.contains("react-flow__pane"), origin))
      ? origin
      : start;
    await page.mouse.move(grip.x, grip.y);
    await page.mouse.down();
    await moveAlong(page, (progress) => ({ x: grip.x + stroke.x * progress, y: grip.y + stroke.y * progress }), 800);
    await page.mouse.up();
    strokesDone++;
  }
  return { strokesDone };
}

/** Wheel out from the current zoom to about a sixteenth, then back in, at the middle. */
async function zoomSweep(page: Page): Promise<GestureResult> {
  await page.mouse.move(640, 400);
  const wheel = async (deltaY: number, count: number) => {
    for (let index = 0; index < count; index++) {
      const started = Date.now();
      await page.mouse.wheel(0, deltaY);
      const wait = moveIntervalMilliseconds - (Date.now() - started);
      if (wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  };
  await wheel(25, 80);
  const outZoom = await page.evaluate(() => (window as never as { spike: { getViewport: () => { zoom: number } } }).spike.getViewport().zoom);
  await wheel(-25, 80);
  const backZoom = await page.evaluate(() => (window as never as { spike: { getViewport: () => { zoom: number } } }).spike.getViewport().zoom);
  return { outZoom, backZoom };
}

async function dragFrom(page: Page, helper: "tableHeaderPoint" | "groupHeaderPoint", offset: Point): Promise<GestureResult> {
  const start = await point(page, helper);
  if (!start) {
    return { skipped: `no ${helper}` };
  }
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await moveAlong(page, (progress) => ({ x: start.x + offset.x * progress, y: start.y + offset.y * progress }), 1500);
  await page.mouse.up();
  await page.waitForTimeout(800);
  return { dragCheck: await page.evaluate(() => (window as never as { spike: { status: { dragCheck: string } } }).spike.status.dragCheck) };
}

async function lasso(page: Page): Promise<GestureResult> {
  const start = await point(page, "emptyPoint");
  if (!start) {
    return { skipped: "no empty point" };
  }
  // Start on empty canvas: the clipped point only when it is still empty canvas.
  const clipped = { x: Math.min(start.x, 500), y: Math.min(start.y, 300) };
  const isClippedEmpty = await page.evaluate(({ x, y }) => {
    const target = document.elementFromPoint(x, y);
    return !!target && (target.classList.contains("svelte-flow__pane") || target.classList.contains("react-flow__pane"));
  }, clipped);
  const origin = isClippedEmpty ? clipped : start;
  await page.keyboard.down("Shift");
  await page.mouse.move(origin.x, origin.y);
  await page.mouse.down();
  await moveAlong(page, (progress) => ({ x: origin.x + 600 * progress, y: origin.y + 380 * progress }), 1500);
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await page.waitForTimeout(300);
  return page.evaluate(() => {
    const spikeWindow = window as never as {
      spike: { status: { lassoSelectedCount: number } };
      spikeLasso?: { hitTestMilliseconds: number[] };
    };
    const hitTests = spikeWindow.spikeLasso?.hitTestMilliseconds ?? [];
    return {
      lassoSelectedCount: spikeWindow.spike.status.lassoSelectedCount,
      hitTests: hitTests.length,
      longestHitTestMilliseconds: Math.max(0, ...hitTests),
    };
  });
}

type Gesture = { name: string; zoom: number; isOnGroup?: boolean; run: (page: Page) => Promise<GestureResult> };

async function viewGroupAt(page: Page, zoom: number): Promise<void> {
  await page.evaluate((targetZoom) => (window as never as { spike: { centerOnGroup: (zoom: number) => Promise<boolean> } }).spike.centerOnGroup(targetZoom), zoom);
  await settle(page);
}

const mainGestures: Gesture[] = [
  { name: "pan at 100%", zoom: 1, run: pan },
  { name: "pan at 35%", zoom: 0.35, run: pan },
  { name: "pan at 15%", zoom: 0.15, run: pan },
  { name: "zoom 100% to 6% and back", zoom: 1, run: zoomSweep },
  { name: "drag table at 100%", zoom: 1, run: (page) => dragFrom(page, "tableHeaderPoint", { x: 350, y: 200 }) },
  { name: "drag group at 50%", zoom: 0.5, isOnGroup: true, run: (page) => dragFrom(page, "groupHeaderPoint", { x: 300, y: 150 }) },
  { name: "lasso at 20%", zoom: 0.2, run: lasso },
];

async function measureGesture(page: Page, session: CDPSession, gesture: Gesture) {
  if (gesture.isOnGroup) {
    await viewGroupAt(page, gesture.zoom);
  } else {
    await viewMiddleAt(page, gesture.zoom);
  }
  const before = await readMetrics(session);
  await page.evaluate(() => (window as never as { spike: { startRecording: () => void } }).spike.startRecording());
  const gestureResult = await gesture.run(page);
  await page.waitForTimeout(200);
  const frames = await page.evaluate(() => (window as never as { spike: { stopRecording: () => unknown } }).spike.stopRecording());
  const after = await readMetrics(session);
  const counts = await page.evaluate(() => (window as never as { spike: { counts: () => unknown } }).spike.counts());
  const status = await page.evaluate(() => {
    const spikeStatus = (window as never as { spike: { status: { viewportRoundTrips: number[]; buildMilliseconds: number[]; stubCount: number; missingHandleErrors: number; positionMismatches: number } } }).spike.status;
    return {
      viewportRequests: spikeStatus.viewportRoundTrips.length,
      longestRoundTripMilliseconds: Math.max(0, ...spikeStatus.viewportRoundTrips.slice(-40)),
      longestBuildMilliseconds: Math.max(0, ...spikeStatus.buildMilliseconds.slice(-40)),
      stubCount: spikeStatus.stubCount,
      missingHandleErrors: spikeStatus.missingHandleErrors,
      positionMismatches: spikeStatus.positionMismatches,
    };
  });
  const delta = (name: string) => Number(((after[name] ?? 0) - (before[name] ?? 0)).toFixed(3));
  return {
    gesture: gesture.name,
    gestureResult,
    frames,
    counts,
    status,
    mainThread: {
      scriptSeconds: delta("ScriptDuration"),
      layoutSeconds: delta("LayoutDuration"),
      styleSeconds: delta("RecalcStyleDuration"),
      taskSeconds: delta("TaskDuration"),
      jsHeapMegabytes: Number(((after.JSHeapUsedSize ?? 0) / 1048576).toFixed(1)),
      domNodes: after.Nodes,
    },
  };
}

async function openSpikePage(page: Page, url: string) {
  await page.addInitScript(() => {
    const loadLongTasks: number[] = [];
    (window as never as { loadLongTasks: number[] }).loadLongTasks = loadLongTasks;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        loadLongTasks.push(entry.duration);
      }
    }).observe({ type: "longtask", buffered: true });
  });
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  const started = Date.now();
  await page.goto(url);
  await page.waitForFunction(
    () => {
      const phase = (window as never as { spike?: { status: { phase: string } } }).spike?.status.phase;
      return phase === "ready" || phase === "failed";
    },
    null,
    { timeout: 10 * 60_000 },
  );
  const readyMilliseconds = Date.now() - started;
  const load = await page.evaluate(() => {
    const spikeWindow = window as never as {
      spike: { status: { phase: string; error: string; loadMilliseconds: unknown; positionMismatches: number }; summary: unknown; refreshInterval: () => number };
      loadLongTasks: number[];
    };
    return {
      phase: spikeWindow.spike.status.phase,
      error: spikeWindow.spike.status.error,
      loadMilliseconds: spikeWindow.spike.status.loadMilliseconds,
      positionMismatches: spikeWindow.spike.status.positionMismatches,
      summary: spikeWindow.spike.summary,
      refreshIntervalMilliseconds: spikeWindow.spike.refreshInterval(),
      longestLoadTaskMilliseconds: Math.max(0, ...spikeWindow.loadLongTasks),
      loadBlockingMilliseconds: spikeWindow.loadLongTasks.reduce((total, duration) => total + Math.max(0, duration - 50), 0),
    };
  });
  await session.send("HeapProfiler.enable");
  await session.send("HeapProfiler.collectGarbage");
  const metrics = await readMetrics(session);
  return {
    session,
    load: {
      ...load,
      readyMilliseconds,
      jsHeapMegabytesAfterLoad: Number(((metrics.JSHeapUsedSize ?? 0) / 1048576).toFixed(1)),
      domNodesAfterLoad: metrics.Nodes,
    },
  };
}

function record(projectName: string, entry: Record<string, unknown>): void {
  appendFileSync(new URL(`./results/${projectName}.jsonl`, import.meta.url), `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
}

if (suite === "main") {
  for (const setup of setups) {
    for (const tableCount of sizes) {
      test(`SPIKE-01 ${setup}${variantLabel} ${tableCount} tables`, async ({ page, browser }, testInfo) => {
        const url = pageUrl(setup, tableCount, variantSettings);
        const { session, load } = await openSpikePage(page, url);
        expect(load.phase, load.error).toBe("ready");
        const base = { suite, setup: `${setup}${variantLabel}`, tableCount, url, browser: browser.version(), project: testInfo.project.name };
        record(testInfo.project.name, { ...base, kind: "load", load });
        for (const gesture of mainGestures) {
          const result = await measureGesture(page, session, gesture);
          record(testInfo.project.name, { ...base, kind: "gesture", ...result });
        }
      });
    }
  }
}

if (suite === "cutoffs") {
  const zoomsByDetail: Record<string, number[]> = {
    full: [1, 0.75, 0.5, 0.4, 0.3, 0.25],
    keys: [0.5, 0.4, 0.3, 0.25, 0.2, 0.15],
    compact: [0.25, 0.2, 0.15, 0.1, 0.07, 0.05],
  };
  for (const tableCount of sizes) {
    for (const [detail, zooms] of Object.entries(zoomsByDetail)) {
      test(`SPIKE-01 cut-offs ${tableCount} tables ${detail}`, async ({ page, browser }, testInfo) => {
        const url = pageUrl("culled", tableCount, `&detail=${detail}`);
        const { session, load } = await openSpikePage(page, url);
        expect(load.phase, load.error).toBe("ready");
        for (const zoom of zooms) {
          const result = await measureGesture(page, session, { name: `pan at ${zoom * 100}%`, zoom, run: pan });
          record(testInfo.project.name, {
            suite,
            setup: "culled",
            detail,
            zoom,
            tableCount,
            url,
            browser: browser.version(),
            project: testInfo.project.name,
            kind: "gesture",
            ...result,
          });
        }
      });
    }
  }
}
