// The plain lines layer (PF-01.4, PF-01.5): below 25% with 500 or more lines built, the lines
// without ends that are not highlighted are paths on one layer, not Svelte Flow edges; a
// selected table's lines are edges again, drawn highlighted, and go back when it is let go. Only
// Optimized view has the name-only level (CV-25.3), so these tests switch it on.
import { expect, test, type Page } from "@playwright/test";

import {
  generateDiagram,
  openDiagramFile,
  tableNode,
  waitForCanvas,
  withOptimizedView,
} from "./canvas-diagrams";

test.use({ viewport: { width: 1600, height: 1000 } });

/** Saves the view the diagram opens at, so it does not fit (fit stops at 45%, CV-17.1). */
async function startAtView(
  page: Page,
  diagramId: string,
  view: { x: number; y: number; zoom: number },
) {
  await page.addInitScript(
    ({ key, savedView }) => localStorage.setItem(key, JSON.stringify(savedView)),
    { key: `dbtablesketch.viewport.${diagramId}`, savedView: view },
  );
}

async function openAtNameOnlyLevel(page: Page) {
  await withOptimizedView(page);
  const diagram = generateDiagram(2000);
  await startAtView(page, diagram.id, { x: 40, y: 80, zoom: 0.2 });
  await openDiagramFile(page, diagram);
  await waitForCanvas(page);
  await expect(page.getByTestId("diagram-canvas")).toHaveAttribute("data-detail", "compact");
}

test("PF-01.5 below 25% with 500 or more lines the lines are paths on the plain lines layer, not edges", async ({
  page,
}) => {
  await openAtNameOnlyLevel(page);
  const plainLines = page.locator("[data-testid=plain-lines] path[data-plain-line]");
  expect(await plainLines.count()).toBeGreaterThan(100);
  await expect(page.locator(".svelte-flow__edge")).toHaveCount(0);
  // Both read at the same moment, since the lines at the far ends may still be coming.
  const { drawnLineCount, pathCount } = await page.getByTestId("plain-lines").evaluate((layer) => ({
    drawnLineCount: Number(layer.getAttribute("data-drawn-lines")),
    pathCount: layer.querySelectorAll("path[data-plain-line]").length,
  }));
  expect(drawnLineCount).toBe(pathCount);
});

test("PF-01.5 a selected table's lines are edges while it is selected, then plain lines again", async ({
  page,
}) => {
  await openAtNameOnlyLevel(page);
  const table = tableNode(page, "table_0030");
  await table.click();
  // table_0030 links to table_0029, and table_0031 links to it.
  const edges = page.locator(".svelte-flow__edge");
  await expect(edges).toHaveCount(2);
  for (const edgeId of await edges.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-id")),
  )) {
    await expect(page.locator(`[data-plain-line="${edgeId}"]`)).toHaveCount(0);
  }
  // Shift and click takes it out of the selection (CV-09).
  await table.click({ modifiers: ["Shift"] });
  await expect(edges).toHaveCount(0);
});
