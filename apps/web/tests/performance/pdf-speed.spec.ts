// The data dictionary's PDF of a large diagram is written quickly and away from the page (DC-05.5;
// the `pdf` budget in performance-budgets.json, PF-03.2). A generated diagram is saved in the browser,
// its docs are opened, and once every row is drawn Download PDF is clicked: timed in the page's clock
// from the click to the written file, the loading of the writer and its fonts included, with every
// main-thread task over 50 ms kept. It may be measured once more, on a fresh page, when it misses.
import { readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { expect, test, type Page } from "@playwright/test";

import { generateDiagram } from "../e2e/canvas-diagrams";
import { openSavedDocs } from "../e2e/docs-pages";
import { downloadPdfButton } from "../e2e/docs-pdf-pages";

type PdfBudget = {
  tableCount: number;
  milliseconds: number;
  longestTaskMilliseconds: number;
  attempts: number;
};

const budget = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { pdf: PdfBudget }
).pdf;

type PdfRecorder = { clickedAt: number; writtenAt: number; longTasks: number[] };
type RecorderWindow = { pdfRecorder: PdfRecorder };
type PdfMeasurement = { milliseconds: number; longTasks: number[] };

/** Keeps when Download PDF is clicked, when its file is there, and the long tasks from the click on. */
function installRecorder() {
  const recorder: PdfRecorder = { clickedAt: 0, writtenAt: 0, longTasks: [] };
  (window as unknown as RecorderWindow).pdfRecorder = recorder;
  window.addEventListener(
    "click",
    ({ isTrusted }) => {
      // The app hands the file over by clicking a link itself, which is not the person's click.
      if (isTrusted) {
        recorder.clickedAt = performance.now();
      }
    },
    { capture: true },
  );
  const createObjectURL = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (file: Blob | MediaSource) => {
    if ((file as Blob).type === "application/pdf") {
      recorder.writtenAt = performance.now();
    }
    return createObjectURL(file);
  };
  new PerformanceObserver((list) => {
    for (const { startTime, duration } of list.getEntries()) {
      if (recorder.clickedAt > 0 && startTime + duration > recorder.clickedAt) {
        recorder.longTasks.push(duration);
      }
    }
  }).observe({ type: "longtask" });
}

async function measurePdf(page: Page, diagram: Diagram): Promise<PdfMeasurement> {
  await page.addInitScript(installRecorder);
  await openSavedDocs(page, diagram);
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  await expect(page.locator("[data-docs-undrawn]")).toHaveCount(0);
  const downloadPromise = page.waitForEvent("download");
  await downloadPdfButton(page).click();
  await downloadPromise;
  // Tasks are told a moment after they end.
  await page.waitForTimeout(300);
  const { clickedAt, writtenAt, longTasks } = await page.evaluate(
    () => (window as unknown as RecorderWindow).pdfRecorder,
  );
  expect(clickedAt).toBeGreaterThan(0);
  expect(writtenAt).toBeGreaterThan(clickedAt);
  return { milliseconds: writtenAt - clickedAt, longTasks };
}

const longestTask = ({ longTasks }: PdfMeasurement) => Math.max(0, ...longTasks);
const isWithinBudget = (measurement: PdfMeasurement) =>
  measurement.milliseconds <= budget.milliseconds &&
  longestTask(measurement) <= budget.longestTaskMilliseconds;

test(`DC-05.5 the PDF of ${budget.tableCount} tables is written within the budget`, async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const diagram = JSON.parse(
    generateDiagram(budget.tableCount, { groupSize: 25, badgeEvery: 3, enumEvery: 5 }).text,
  ) as Diagram;
  const attempts: PdfMeasurement[] = [];
  while (attempts.length < budget.attempts && !attempts.some(isWithinBudget)) {
    // A fresh context each attempt, so the writer and its fonts load again.
    const context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
      viewport: testInfo.project.use.viewport,
      storageState: testInfo.project.use.storageState,
    });
    try {
      attempts.push(await measurePdf(await context.newPage(), diagram));
    } finally {
      await context.close();
    }
  }
  const line = `The PDF of ${budget.tableCount} tables: ${attempts
    .map(
      ({ milliseconds, longTasks }) =>
        `${milliseconds.toFixed(0)} ms, long tasks ${longTasks.map((task) => task.toFixed(0)).join(", ") || "none"}`,
    )
    .join("; then ")}`;
  console.log(line);
  await testInfo.attach("pdf-speed", {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  const last = attempts.at(-1)!;
  expect(last.milliseconds, line).toBeLessThanOrEqual(budget.milliseconds);
  expect(longestTask(last), line).toBeLessThanOrEqual(budget.longestTaskMilliseconds);
});
