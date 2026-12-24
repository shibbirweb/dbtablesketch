// Exporting stays quick with SQL and Markdown for AI written in `export.wasm`, in another worker
// than the document's (D11; the budgets in performance-budgets.json, PF-03.2). Generated diagrams
// are exported through the real editor's export dialog once the app has loaded its modules, timed
// in the page's clock from the click on Download to the written file. The first export is timed by
// itself, since it makes the module's instance, then a few more. All exports of a diagram may be
// measured once more, on a fresh page, when one misses.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { generateDiagram, openDiagramFile } from "../e2e/canvas-diagrams";

type ExportBudget = {
  millisecondsByTableCount: Record<string, number>;
  exportsPerFormat: number;
  attempts: number;
};

const budget = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { export: ExportBudget }
).export;

const formatLabels = ["PostgreSQL", "Markdown for AI"];

type ExportTimes = { downloadClickedAt: number; fileWrittenAt: number };

/** Keeps the page clock when Download is clicked and when a written file becomes a download. */
function recordExportTimes() {
  const times: ExportTimes = { downloadClickedAt: 0, fileWrittenAt: 0 };
  (window as unknown as { exportTimes: ExportTimes }).exportTimes = times;
  window.addEventListener(
    "click",
    (event) => {
      const button = (event.target as Element | null)?.closest("[data-export-dialog] button");
      if (button?.textContent?.trim() === "Download") {
        times.downloadClickedAt = performance.now();
        times.fileWrittenAt = 0;
      }
    },
    { capture: true },
  );
  const createObjectURL = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (file: Blob | MediaSource) => {
    times.fileWrittenAt = performance.now();
    return createObjectURL(file);
  };
}

/** Exports the open diagram in a format and returns the milliseconds from Download to the file. */
async function timeExport(page: Page, formatLabel: string): Promise<number> {
  const dialog = page.getByRole("dialog", { name: "Export" });
  await expect(dialog).toBeHidden();
  await page.keyboard.press("ControlOrMeta+e");
  await dialog.getByText(formatLabel, { exact: true }).click();
  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  await downloadPromise;
  const times = await page.evaluate(
    () => (window as unknown as { exportTimes: ExportTimes }).exportTimes,
  );
  expect(times.fileWrittenAt).toBeGreaterThan(times.downloadClickedAt);
  return times.fileWrittenAt - times.downloadClickedAt;
}

for (const [tableCount, milliseconds] of Object.entries(budget.millisecondsByTableCount)) {
  test(`exporting ${tableCount} tables as SQL and as Markdown takes under ${milliseconds} ms`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(240_000);
    const diagram = generateDiagram(Number(tableCount), {
      groupSize: 25,
      noteEvery: 40,
      badgeEvery: 3,
      enumEvery: 5,
    });
    const attempts: Record<string, number[]>[] = [];
    let slowestMilliseconds = Infinity;
    while (slowestMilliseconds > milliseconds && attempts.length < budget.attempts) {
      const context = await browser.newContext({
        baseURL: testInfo.project.use.baseURL,
        viewport: testInfo.project.use.viewport,
        storageState: testInfo.project.use.storageState,
      });
      const page = await context.newPage();
      const timesByFormat: Record<string, number[]> = {};
      try {
        await page.addInitScript(recordExportTimes);
        await openDiagramFile(page, diagram);
        await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
        for (const formatLabel of formatLabels) {
          const times: number[] = [];
          while (times.length < budget.exportsPerFormat) {
            times.push(await timeExport(page, formatLabel));
          }
          timesByFormat[formatLabel] = times;
        }
      } finally {
        await context.close();
      }
      attempts.push(timesByFormat);
      slowestMilliseconds = Math.max(...Object.values(timesByFormat).flat());
    }
    const describeTimes = (times: number[]) => times.map((time) => time.toFixed(0)).join(", ");
    const line = `${tableCount} tables exported in ${attempts
      .map((timesByFormat) =>
        Object.entries(timesByFormat)
          .map(([formatLabel, times]) => `${formatLabel} ${describeTimes(times)} ms`)
          .join("; "),
      )
      .join(", then ")}`;
    console.log(line);
    await testInfo.attach(`export-${tableCount}-tables`, {
      body: JSON.stringify(attempts, null, 2),
      contentType: "application/json",
    });
    expect(slowestMilliseconds, line).toBeLessThanOrEqual(milliseconds);
  });
}
