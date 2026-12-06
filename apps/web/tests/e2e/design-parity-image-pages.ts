// The exported image as a third side of the pixel comparison (EX-07.2; 11-ui-architecture.md,
// Image export): the real editor's SVG of the whole diagram (Online docs, Transparent), shown
// inline on a page of its own that paints the canvas color, with diagram point 0, 0 on the
// preview's origin at zoom 1. Inline markup, not an `<img>`, so its text is laid out by the same
// engine and settings as the canvas's. The grid is hidden, as the comparison hides it on both
// canvases (`hiddenStyles` in design-parity-pages.ts), and the SVG gets its own layer, as each
// table and note does there, so it is rasterized the same way.
import { readFileSync } from "node:fs";

import { expect, type Browser } from "@playwright/test";

import type { CanvasSide, Theme } from "./design-parity-pages";

/** The whole diagram as SVG from the real editor's export dialog: Online docs, Transparent. */
export async function downloadDiagramSvg(real: CanvasSide): Promise<string> {
  const page = real.page;
  const dialog = page.getByRole("dialog", { name: "Export" });
  await page.keyboard.press("ControlOrMeta+e");
  await expect(dialog).toBeVisible();
  await dialog.getByText("SVG", { exact: true }).click();
  await expect(dialog.getByRole("radio", { name: "SVG", exact: true })).toBeChecked();
  await dialog.getByText("Whole diagram", { exact: true }).click();
  await dialog.getByText("Online docs", { exact: true }).click();
  await dialog.getByText("Transparent", { exact: true }).click();
  const downloading = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  const path = await (await downloading).path();
  await expect(dialog).toBeHidden();
  return readFileSync(path, "utf8");
}

/**
 * The SVG's root set to cover the whole window with its view box starting at minus the origin,
 * so diagram point 0, 0 lands on `origin` exactly, fraction of a pixel included.
 */
function placedSvg(svg: string, origin: { x: number; y: number }, width: number, height: number) {
  const rootTag = /^<svg\b[^>]*>/.exec(svg);
  expect(rootTag, "the export starts with its svg element").not.toBeNull();
  const placedRoot = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${-origin.x} ${-origin.y} ${width} ${height}" style="position:absolute;left:0;top:0">`;
  return placedRoot + svg.slice(rootTag![0].length);
}

/** The SVG inline on its own page, diagram 0, 0 on the preview's origin, as a comparison side. */
export async function openExportedImage(
  browser: Browser,
  theme: Theme,
  svg: string,
  preview: CanvasSide,
): Promise<{ image: CanvasSide; close: () => Promise<void> }> {
  const viewport = { width: 3000, height: 1800 };
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    colorScheme: theme,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const canvasColor = await preview.page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--canvas").trim(),
  );
  const markup = placedSvg(svg, preview.origin, viewport.width, viewport.height);
  await page.setContent(
    `<!doctype html><html><head><style>[data-grid] { display: none; } body > svg { will-change: transform; }</style></head><body style="margin:0;background:${canvasColor}">${markup}</body></html>`,
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  return {
    image: {
      page,
      name: "image",
      zoom: 1,
      origin: preview.origin,
      canvasBox: { x: 0, y: 0, ...viewport },
    },
    close: () => context.close(),
  };
}
