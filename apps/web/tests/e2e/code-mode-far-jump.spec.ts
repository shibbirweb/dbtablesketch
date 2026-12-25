// A jump from the code keeps the canvas's zoom all the way (CM-07.2), as the design preview's
// scrolling does, to a table far away and to one nearby: a glide that zoomed out and back in
// restyled every element of the canvas in each frame (CM-03.6).
import { expect, test } from "@playwright/test";

import { generateDiagram, openDiagramFile } from "./canvas-diagrams";
import { putCursorBehind, selectedTableNode, showView } from "./code-mode-pages";

type ZoomWindow = { shownZooms: Set<string> };

test("CM-07.2 the canvas goes to a table far away and glides to one nearby without zooming", async ({
  page,
}) => {
  await openDiagramFile(page, generateDiagram(400));
  await showView(page, "Split");
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLElement>("[data-testid=diagram-canvas]")!;
    const shownZooms = new Set<string>();
    const keepZoom = () => {
      const layer = canvas.querySelector<HTMLElement>(".svelte-flow__viewport")!;
      const layerZoom = Number(/scale\(([^)]+)\)/.exec(layer.style.transform)![1]);
      shownZooms.add(`${layerZoom.toFixed(3)} ${canvas.style.getPropertyValue("--canvas-zoom")}`);
    };
    keepZoom();
    new MutationObserver(keepZoom).observe(canvas, {
      attributes: true,
      attributeFilter: ["style"],
      subtree: true,
    });
    (window as unknown as ZoomWindow).shownZooms = shownZooms;
  });

  await putCursorBehind(page, "Table table_0400");
  await expect(selectedTableNode(page)).toBeInViewport();
  await expect(selectedTableNode(page)).toContainText("table_0400");
  // The tables around it come a few at a time, and all of them come.
  await expect
    .poll(() => page.locator(".svelte-flow__node").filter({ visible: true }).count())
    .toBeGreaterThan(5);
  // A few tables to the side: out of view, and near enough to glide to.
  await putCursorBehind(page, "Table table_0394");
  await expect(selectedTableNode(page)).toContainText("table_0394");
  await expect(selectedTableNode(page)).toBeInViewport();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => [...(window as unknown as ZoomWindow).shownZooms])).toHaveLength(
    1,
  );
});
