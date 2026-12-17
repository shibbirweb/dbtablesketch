// The canvas stays fast with large diagrams (PF-01.4; budgets in performance-budgets.json,
// PF-03.2). A generated diagram of 500 or 2,000 tables (each linked to the one before, plus far
// links) is opened at 100%, 35% and 15% zoom and panned with the pan tool in four strokes, like
// a person dragging the view; a recorder in the page counts the frames and the main-thread
// tasks. No task may take over 50 ms, and the share of dropped frames stays under the budget for
// the table count, except where budgetsByTableCountAndZoom sets a zoom's own budgets (the
// 2,000-table pans at 15% and 35%, set from the worst CI measurements, owner 2026-12-17 and
// 2026-12-18, #694). Each scenario may be measured once more when it misses (SPIKE-01, D11).
// The numbers of every attempt are attached to the test and printed. CANVAS_CPU_SLOWDOWN=4
// slows the page's CPU (Chrome's throttling) to stand in for a CI runner on a fast laptop.
// The minimap is shown in every scenario, with every table on it, so its frame follows the pan
// (CV-04.2: with 2,000 tables the minimap stays within these budgets).
// On CI each 2,000-table scenario at 15% is measured once more with a browser trace saved in
// performance-results (#694), once per traced variant (traceVariants: the app as it is, and any
// suspect switched off); those traced measurements are printed but no budget reads them.

import { expect, test, type Browser, type TestInfo } from "@playwright/test";

import {
  budgets,
  describeFrameReport,
  isSavingTraces,
  measurePan,
  tracedTableCount,
  tracedZoom,
  traceVariants,
  type FrameReport,
  type PanBudget,
  type PanScenario,
  type TraceVariant,
} from "./canvas-speed-pages";

/**
 * #694: one more measurement of the scenario with a browser trace saved in the test's output
 * folder (uploaded with performance-results). It runs after the budgeted attempts and no budget
 * reads it, since tracing slows the page; its numbers are printed and attached as traced.
 */
async function saveTrace(
  browser: Browser,
  testInfo: TestInfo,
  tableCount: number,
  zoom: number,
  scenario: PanScenario,
  variant: TraceVariant,
): Promise<void> {
  const isBaseline = variant.style === "";
  const name = `${tableCount}-tables-${Math.round(zoom * 100)}-${scenario}-traced${isBaseline ? "" : `-${variant.name}`}`;
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await context.newPage();
  const report = await measurePan(
    page,
    tableCount,
    zoom,
    scenario,
    isBaseline
      ? undefined
      : async (variantPage) => {
          await variantPage.addStyleTag({ content: variant.style });
        },
    testInfo.outputPath(`${name}.trace.json`),
  );
  await context.close();
  console.log(
    `${tableCount} tables at ${Math.round(zoom * 100)}%, traced ${variant.name} (not budgeted): ${describeFrameReport(report)}`,
  );
  await testInfo.attach(name, {
    body: JSON.stringify(report, null, 2),
    contentType: "application/json",
  });
}

/**
 * The budgets a pan of this many tables at this zoom is held to: the zoom's own budgets when the
 * budgets file sets them (#694), else the long-task budget and the table count's dropped share.
 */
function budgetFor(tableCount: number, zoom: number): PanBudget {
  const zoomBudget = budgets.budgetsByTableCountAndZoom[String(tableCount)]?.[String(zoom)];
  if (zoomBudget) {
    return zoomBudget;
  }
  return {
    longestTaskMilliseconds: budgets.longestTaskMilliseconds,
    droppedFrameShare: budgets.droppedFrameShareByTableCount[String(tableCount)]!,
  };
}

/** Measures every zoom in the budgets file, each scenario once more when it misses. */
async function checkBudgets(
  browser: Browser,
  testInfo: TestInfo,
  tableCount: number,
  scenario: PanScenario,
): Promise<void> {
  const failures: string[] = [];
  for (const zoom of budgets.panZooms) {
    const budget = budgetFor(tableCount, zoom);
    const attempts: FrameReport[] = [];
    let isWithin = false;
    for (let attempt = 0; attempt < budgets.attemptsPerScenario && !isWithin; attempt++) {
      const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
      const page = await context.newPage();
      const report = await measurePan(page, tableCount, zoom, scenario);
      await context.close();
      attempts.push(report);
      // The measurement is real: the view moved with the pointer and the tables were drawn.
      expect(report.firstStrokeMoved ?? 0).toBeGreaterThan(500);
      expect(report.drawnTables ?? 0).toBeGreaterThan(10);
      isWithin =
        report.longestTaskMilliseconds <= budget.longestTaskMilliseconds &&
        report.droppedFrameShare <= budget.droppedFrameShare;
    }
    const summary = attempts.map(describeFrameReport).join("; ");
    const line = `${tableCount} tables at ${Math.round(zoom * 100)}%: ${summary}`;
    console.log(line);
    await testInfo.attach(`${tableCount}-tables-${Math.round(zoom * 100)}`, {
      body: JSON.stringify(attempts, null, 2),
      contentType: "application/json",
    });
    if (!isWithin) {
      failures.push(
        `${line}; budgets: no task over ${budget.longestTaskMilliseconds} ms, at most ${Math.round(budget.droppedFrameShare * 100)}% dropped frames`,
      );
    }
    if (isSavingTraces && tableCount === tracedTableCount && zoom === tracedZoom) {
      for (const variant of traceVariants) {
        await saveTrace(browser, testInfo, tableCount, zoom, scenario, variant);
      }
    }
  }
  expect(failures, "every zoom within its budgets").toEqual([]);
}

const panZoomList = budgets.panZooms.map((zoom) => `${Math.round(zoom * 100)}%`).join(", ");

for (const tableCount of [500, 2000]) {
  test(`PF-01.4 panning ${tableCount.toLocaleString("en")} tables at ${panZoomList} stays within the frame and long-task budgets`, async ({
    browser,
  }, testInfo) => {
    await checkBudgets(browser, testInfo, tableCount, "pan");
  });

  test(`PF-01.5 a lasso selecting several tables, then panning ${tableCount.toLocaleString("en")} tables in groups with notes, hand-shaped lines, enums and attribute badges, with them selected, at ${panZoomList}, stays within the same budgets`, async ({
    browser,
  }, testInfo) => {
    await checkBudgets(browser, testInfo, tableCount, "lasso");
  });

  test(`PF-01.5 presenting ${tableCount.toLocaleString("en")} tables in groups with notes, hand-shaped lines, enums and attribute badges, drawing on them and panning with the presentation's Pan tool at ${panZoomList} stays within the same budgets`, async ({
    browser,
  }, testInfo) => {
    await checkBudgets(browser, testInfo, tableCount, "presentation");
  });
}
