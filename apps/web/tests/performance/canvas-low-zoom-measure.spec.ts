// Measures the real canvas where D11's open point lies: panning 5,000 tables at 15%, 12% and 10%
// zoom, and 2,000 tables at 10%, with the PF-01.4 recorder and pan. Report only: each test checks
// that the measurement was real and prints and attaches the numbers, which the low zoom drawing
// plan reads from the CI log to choose the cut-off zoom and the table count. Part 4 of that plan
// replaces this file with the PF-01.6 test.
import { expect, test } from "@playwright/test";

import { canvasViewport, generateDiagram, openDiagramFile } from "../e2e/canvas-diagrams";

import { describeFrameReport, measurePan, saveViewAt } from "./canvas-speed-pages";

const lowZoomScenarios = [
  { tableCount: 5000, zoom: 0.15 },
  { tableCount: 5000, zoom: 0.12 },
  { tableCount: 5000, zoom: 0.1 },
  { tableCount: 2000, zoom: 0.1 },
];

for (const { tableCount, zoom } of lowZoomScenarios) {
  const zoomPercent = Math.round(zoom * 100);
  test(`measures panning ${tableCount.toLocaleString("en")} tables at ${zoomPercent}% (report only, D11)`, async ({
    browser,
  }, testInfo) => {
    // Probe: whether the saved view is applied when the diagram opens, and stays.
    const probeContext = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    const probePage = await probeContext.newPage();
    const probeDiagram = generateDiagram(tableCount, {
      farLinks: [tableCount - 1, tableCount / 2],
    });
    await saveViewAt(probePage, probeDiagram.id, tableCount, zoom);
    const openStarted = Date.now();
    await openDiagramFile(probePage, probeDiagram);
    const probeLines: string[] = [`opened in ${Date.now() - openStarted} ms`];
    for (const waitMilliseconds of [0, 2000, 5000]) {
      await probePage.waitForTimeout(waitMilliseconds);
      const probeView = await canvasViewport(probePage);
      const stored = await probePage.evaluate(
        (key) => localStorage.getItem(key),
        `dbtablesketch.viewport.${probeDiagram.id}`,
      );
      probeLines.push(
        `+${waitMilliseconds} ms view ${probeView.x.toFixed(0)}, ${probeView.y.toFixed(0)}, ${probeView.zoom}; stored ${stored}`,
      );
    }
    console.log(`probe for ${tableCount} at ${zoomPercent}%: ${probeLines.join(" | ")}`);
    await probeContext.close();
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    const page = await context.newPage();
    const report = await measurePan(page, tableCount, zoom);
    // Where the view ended and what was drawn then, to check the saved view was the one measured.
    const view = await canvasViewport(page);
    const nodeCountAfter = await page.locator(".svelte-flow__node").count();
    const isStillDrawing = (await page.getByTestId("drawing-progress").count()) > 0;
    await context.close();
    const line = `${tableCount} tables at ${zoomPercent}%: ${describeFrameReport(report)}`;
    console.log(line);
    console.log(
      `view after the pan for ${tableCount} at ${zoomPercent}%: x ${view.x.toFixed(0)}, y ${view.y.toFixed(0)}, zoom ${view.zoom}, ${nodeCountAfter} nodes, ${isStillDrawing ? "still drawing" : "drawn"}`,
    );
    await testInfo.attach(`${tableCount}-tables-${zoomPercent}`, {
      body: JSON.stringify(report, null, 2),
      contentType: "application/json",
    });
    // The measurement is real: the view moved with the pointer and the tables were drawn.
    expect(report.firstStrokeMoved ?? 0).toBeGreaterThan(500);
    expect(report.drawnTables ?? 0).toBeGreaterThan(10);
  });
}
