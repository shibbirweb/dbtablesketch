// A large diagram opens at the view saved for it (a bug fix found by the low zoom measurements,
// D6 of the low zoom drawing plan): with 5,000 tables the light index takes long enough to load
// that the canvas's first view (0, 0 at 100%) was saved over the diagram's view before it was
// restored, so the diagram opened at the top-left at 100%.
import { expect, test } from "@playwright/test";

import {
  canvasViewport,
  generateDiagram,
  openDiagramFile,
  withOptimizedView,
} from "./canvas-diagrams";

test("a 5,000-table diagram opens at its saved view at 12% and keeps it saved", async ({
  page,
}) => {
  test.setTimeout(120_000);
  // Found at the low zoom drawing, where the tables are rectangles (Optimized view, CV-25.3).
  await withOptimizedView(page);
  const tableCount = 5000;
  const diagram = generateDiagram(tableCount, { farLinks: [tableCount - 1, tableCount / 2] });
  const storageKey = `dbtablesketch.viewport.${diagram.id}`;
  const savedView = { x: 260, y: -2140, zoom: 0.12 };
  await page.addInitScript(({ key, view }) => localStorage.setItem(key, JSON.stringify(view)), {
    key: storageKey,
    view: savedView,
  });
  await openDiagramFile(page, diagram);

  await expect.poll(() => canvasViewport(page)).toEqual(savedView);
  // The view is saved shortly after it stops moving: the saved one stays.
  await page.waitForTimeout(1000);
  expect(await canvasViewport(page)).toEqual(savedView);
  const stored = await page.evaluate((key) => localStorage.getItem(key), storageKey);
  expect(JSON.parse(stored ?? "null")).toEqual(savedView);
});
