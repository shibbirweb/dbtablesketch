// The docs of a large diagram open and answer a search quickly (DC-01.6; the `docs` budgets in
// performance-budgets.json, PF-03.2). A generated diagram is saved in the browser and its docs are
// opened at their address, as a pasted link is: timed in the page's clock, which starts with the
// navigation, until the overview shows its tables, with every main-thread task over 50 ms kept from
// the first script until the last row is drawn. Then a few texts are typed in the search, each timed
// from the input to the frame that shows its answer, the slowest counting. All of it may be measured
// once more, on a fresh page, when it misses.
import { readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { expect, test, type Page } from "@playwright/test";

import { generateDiagram } from "../e2e/canvas-diagrams";
import { docsAddress, saveDocumentInBrowser } from "../e2e/docs-pages";
import { staticBuildDiagrams } from "../e2e/browser-diagrams";

type DocsBudget = {
  tableCount: number;
  openMilliseconds: number;
  searchMilliseconds: number;
  longestTaskMilliseconds: number;
  attempts: number;
};

const budget = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { docs: DocsBudget }
).docs;

type LongTask = { startedAt: number; milliseconds: number; during: string };
type DocsMeasurement = {
  openMilliseconds: number;
  drawnMilliseconds: number;
  searchMilliseconds: Record<string, number>;
  longTasks: LongTask[];
  /** Every frame over 50 ms with its scripts, so that a long task names its cause. */
  longFrames: unknown[];
};

type PageRecorder = {
  longTasks: { startTime: number; duration: number }[];
  longFrames: unknown[];
  inputAt: number;
};
type RecorderWindow = { docsRecorder: PageRecorder };

/** Keeps the long tasks from the first script on, and when a text was last typed. */
function installRecorder() {
  const recorder: PageRecorder = { longTasks: [], longFrames: [], inputAt: 0 };
  (window as unknown as RecorderWindow).docsRecorder = recorder;
  new PerformanceObserver((list) => {
    for (const { startTime, duration } of list.getEntries()) {
      recorder.longTasks.push({ startTime, duration });
    }
  }).observe({ type: "longtask", buffered: true });
  new PerformanceObserver((list) => {
    recorder.longFrames.push(...list.getEntries().map((entry) => entry.toJSON()));
  }).observe({ type: "long-animation-frame", buffered: true });
  window.addEventListener("input", () => (recorder.inputAt = performance.now()), {
    capture: true,
  });
}

/** The page clock on the first frame where an element has a text that matches. */
async function timeWhenTextShows(page: Page, selector: string, textPattern: string) {
  const shownAt = await page.waitForFunction(
    ({ elementSelector, source }) =>
      new RegExp(source).test(document.querySelector(elementSelector)?.textContent ?? "") &&
      performance.now(),
    { elementSelector: selector, source: textPattern },
    { polling: "raf", timeout: 60_000 },
  );
  return (await shownAt.jsonValue()) as number;
}

async function measureDocs(page: Page, diagram: Diagram): Promise<DocsMeasurement> {
  await page.goto(staticBuildDiagrams.listAddress);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDocumentInBrowser(page, diagram);
  await page.addInitScript(installRecorder);
  await page.goto(docsAddress(diagram.id), { waitUntil: "commit" });
  const openMilliseconds = await timeWhenTextShows(page, "[data-docs-table]", "table_0001");
  const drawnAt = await page.waitForFunction(
    () => document.querySelector("[data-docs-undrawn]") === null && performance.now(),
    undefined,
    { polling: "raf", timeout: 60_000 },
  );
  const drawnMilliseconds = (await drawnAt.jsonValue()) as number;
  await expect(page.locator("[data-docs-table]")).toHaveCount(budget.tableCount);

  await page.keyboard.press("ControlOrMeta+k");
  const field = page.getByRole("combobox", { name: "Search tables and columns" });
  await expect(field).toBeFocused();
  const lastTable = `table_${budget.tableCount}`;
  const searchMilliseconds: Record<string, number> = {};
  for (const [text, answer] of [
    // Nearly every column.
    ["a", "tables, "],
    [lastTable, "^\\s*1 table, "],
    ["nothing has this name", "Nothing matches"],
    [`${lastTable}.name`, "^\\s*0 tables, 1 column\\s*$"],
  ] as const) {
    await field.fill(text);
    const shownAt = await timeWhenTextShows(page, "[data-docs-search] [role=status]", answer);
    const inputAt = await page.evaluate(
      () => (window as unknown as RecorderWindow).docsRecorder.inputAt,
    );
    expect(inputAt).toBeGreaterThan(0);
    searchMilliseconds[text] = shownAt - inputAt;
  }
  // Tasks are told a moment after they end.
  await page.waitForTimeout(300);
  const { longTasks, longFrames } = await page.evaluate(
    () => (window as unknown as RecorderWindow).docsRecorder,
  );
  return {
    openMilliseconds,
    drawnMilliseconds,
    searchMilliseconds,
    longTasks: longTasks.map(({ startTime, duration }) => ({
      startedAt: startTime,
      milliseconds: duration,
      during:
        startTime < openMilliseconds
          ? "opening"
          : startTime < drawnMilliseconds
            ? "drawing"
            : "searching",
    })),
    longFrames,
  };
}

const slowestSearch = ({ searchMilliseconds }: DocsMeasurement) =>
  Math.max(...Object.values(searchMilliseconds));
const longestTask = ({ longTasks }: DocsMeasurement) =>
  Math.max(0, ...longTasks.map(({ milliseconds }) => milliseconds));
const isWithinBudget = (measurement: DocsMeasurement) =>
  measurement.openMilliseconds <= budget.openMilliseconds &&
  slowestSearch(measurement) <= budget.searchMilliseconds &&
  longestTask(measurement) <= budget.longestTaskMilliseconds;

const describeMeasurement = (measurement: DocsMeasurement) =>
  [
    `opened in ${measurement.openMilliseconds.toFixed(0)} ms`,
    `every row drawn at ${measurement.drawnMilliseconds.toFixed(0)} ms`,
    `searches ${Object.values(measurement.searchMilliseconds)
      .map((milliseconds) => milliseconds.toFixed(0))
      .join(", ")} ms`,
    `long tasks: ${
      measurement.longTasks
        .map(
          ({ startedAt, milliseconds, during }) =>
            `${milliseconds.toFixed(0)} ms ${during} at ${startedAt.toFixed(0)}`,
        )
        .join(", ") || "none"
    }`,
  ].join("; ");

test(`DC-01.6 the docs of ${budget.tableCount} tables open and answer a search within the budgets`, async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const diagram = JSON.parse(
    generateDiagram(budget.tableCount, { groupSize: 25, badgeEvery: 3, enumEvery: 5 }).text,
  ) as Diagram;
  const attempts: DocsMeasurement[] = [];
  while (attempts.length < budget.attempts && !attempts.some(isWithinBudget)) {
    // A fresh context each attempt, so nothing from the last one is stored.
    const context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
      viewport: testInfo.project.use.viewport,
      storageState: testInfo.project.use.storageState,
    });
    try {
      attempts.push(await measureDocs(await context.newPage(), diagram));
    } finally {
      await context.close();
    }
  }
  const line = `The docs of ${budget.tableCount} tables: ${attempts.map(describeMeasurement).join("; then ")}`;
  console.log(line);
  if (attempts.length > 1) {
    console.log(`Its long frames: ${JSON.stringify(attempts.at(-1)!.longFrames)}`);
  }
  await testInfo.attach("docs-speed", {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  const last = attempts.at(-1)!;
  expect(last.openMilliseconds, line).toBeLessThanOrEqual(budget.openMilliseconds);
  expect(slowestSearch(last), line).toBeLessThanOrEqual(budget.searchMilliseconds);
  expect(longestTask(last), line).toBeLessThanOrEqual(budget.longestTaskMilliseconds);
});
