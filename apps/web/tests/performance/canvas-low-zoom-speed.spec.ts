// PF-01.6: zoomed out to the lowest zoom (10%, CV-01.2) on a diagram of 5,000 tables, the canvas
// draws the tables as rectangles on one canvas, and panning stays within the PF-01.4 budgets:
// no task over 50 ms and a dropped frame share under the budget for the table count. Each
// scenario may be measured once more when it misses, like PF-01.4.
import { expect, test } from "@playwright/test";

import { budgets, describeFrameReport, measurePan, type FrameReport } from "./canvas-speed-pages";

const tableCount = 5000;
const zoom = 0.1;

test("PF-01.6 panning 5,000 tables at 10% draws them as rectangles and stays within the frame and long-task budgets", async ({
  browser,
}, testInfo) => {
  const droppedBudget = budgets.droppedFrameShareByTableCount[String(tableCount)]!;
  const attempts: FrameReport[] = [];
  let isWithin = false;
  for (let attempt = 0; attempt < budgets.attemptsPerScenario && !isWithin; attempt++) {
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    const page = await context.newPage();
    const report = await measurePan(page, tableCount, zoom, "pan", {
      beforeMeasuring: async (openedPage) => {
        // The tables are rectangles on one canvas, and Svelte Flow holds no table node.
        const layer = openedPage.getByTestId("table-rectangles");
        await expect(layer).toBeVisible();
        const drawnTables = Number(await layer.getAttribute("data-drawn-tables"));
        expect(drawnTables).toBeGreaterThanOrEqual(500);
        await expect(openedPage.locator("[data-table-node]")).toHaveCount(0);
      },
    });
    await context.close();
    attempts.push(report);
    expect(report.firstStrokeMoved ?? 0).toBeGreaterThan(500);
    isWithin =
      report.longestTaskMilliseconds <= budgets.longestTaskMilliseconds &&
      report.droppedFrameShare <= droppedBudget;
  }
  const line = `${tableCount} tables at ${Math.round(zoom * 100)}%: ${attempts.map(describeFrameReport).join("; ")}`;
  console.log(line);
  await testInfo.attach(`${tableCount}-tables-${Math.round(zoom * 100)}`, {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  expect(
    isWithin,
    `${line}; budgets: no task over ${budgets.longestTaskMilliseconds} ms, at most ${droppedBudget * 100}% dropped frames`,
  ).toBe(true);
});
