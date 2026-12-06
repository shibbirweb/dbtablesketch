# Part 8d: Image parity

## Goal

A Playwright visual test compares the image renderer with the canvas (the design preview, which the real canvas matches, CV-19.3) on the online shop and blog fixtures at 100%, light and dark, so the two never drift (11-ui-architecture.md, Image export); the renderer is fixed where they differ.

## Read first

- `README.md`, and Handoff from part 8c.
- `apps/web/tests/e2e/design-parity-pages.ts` and one `design-parity-*.spec.ts` (the comparison pattern).
- The files the Code section names.

## Known facts

- Pixel comparisons go in `design-parity-<feature>.spec.ts`, which the `parity` project and its two CI shards pick up by name (AGENTS.md, Small e2e files), checked 2026-12-06.

## Code

- Approach: the exported SVG becomes a third side of the existing pixel comparison. `openBoth` opens the preview and the real editor as every parity test does (`design-parity-pages.ts:652`); the test downloads the whole diagram's SVG from the real side (File > Export, SVG, Online docs, Transparent background, scale 1), then opens a page of its own with the same context options and theme, whose body paints the canvas color and holds the SVG markup inline, placed so diagram point 0, 0 lands on the preview's `origin` (same zoom 1, same fraction of a pixel). That page is a `CanvasSide`, so `compareRect` compares every object of the preview with the image exactly as CV-19.3 compares the real canvas. Inline markup (not an `<img>`) so the text is laid out by the same engine and settings as the canvas.
- Files:
  - `apps/web/tests/e2e/design-parity-pages.ts`: `CanvasSide["name"]` also takes `"image"`; `compareEveryObject` moves here from `design-parity.spec.ts:41` to `:80` unchanged and exported (its `real` parameter renamed `compared: CanvasSide`); `design-parity.spec.ts` imports it.
  - `apps/web/tests/e2e/design-parity-image-pages.ts` (new): `downloadDiagramSvg(real: CanvasSide): Promise<string>` and `openExportedImage(browser: Browser, theme: Theme, svg: string, preview: CanvasSide): Promise<{ image: CanvasSide; close: () => Promise<void> }>`.
  - `apps/web/tests/e2e/design-parity-image-export.spec.ts` (new): the tests below.
  - `apps/web/src/lib/features/canvas-ui/image-export/*.ts`: the fixes the comparison asks for (the renderer, never the canvas or the preview).
- Names: as above; tests `EX-07.2 the Online docs image of the ${sample.name} matches the canvas in the ${theme} theme` for both samples and both themes (`samples` as `design-parity.spec.ts:27` to `:31`, move it to `design-parity-pages.ts` as `paritySamples` if both specs need it).
- Pattern to copy: `design-parity.spec.ts:83` to `:97` (a CV-19.3 test) and `design-parity-presentation.spec.ts:1` to `:16` (`test.use(parityPageOptions)`, parallel mode).

```ts
// design-parity-image-pages.ts
/** The whole diagram as SVG from the real editor's export dialog: Online docs, Transparent. */
export async function downloadDiagramSvg(real: CanvasSide): Promise<string> {
  const page = real.page;
  await page.keyboard.press("ControlOrMeta+e");
  const dialog = page.getByRole("dialog", { name: "Export" });
  // Whole diagram, the SVG format radio, Online docs, Transparent (labels as export-images.spec.ts uses them)
  const downloading = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  return readFileSync((await (await downloading).path())!, "utf8");
}

/** The SVG inline on its own page, diagram 0, 0 on the preview's origin, as a comparison side. */
export async function openExportedImage(browser, theme, svg, preview) {
  const context = await browser.newContext({ ...the contextOptions openBoth uses, colorScheme: theme });
  const page = await context.newPage();
  const viewBox = /viewBox="([-\d.]+) ([-\d.]+) /.exec(svg);  // its min x and y, diagram units
  const left = preview.origin.x + Number(viewBox[1]);
  const top = preview.origin.y + Number(viewBox[2]);
  await page.setContent(`<!doctype html><html><body style="margin:0;background:${canvasColorOf(theme)}">
    <div style="position:absolute;left:${left}px;top:${top}px">${svg}</div></body></html>`);
  // canvasColorOf: the `--canvas` token of the theme, read from the preview page:
  //   await preview.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--canvas"))
  const canvasBox = { x: 0, y: 0, width: 3000, height: 1800 };
  return { image: { page, name: "image", zoom: 1, origin: preview.origin, canvasBox }, close: () => context.close() };
}

// design-parity-image-export.spec.ts
for (const sample of paritySamples) {
  for (const theme of themes) {
    test(`EX-07.2 the Online docs image of the ${sample.name} matches the canvas in the ${theme} theme`, async ({ browser }, testInfo) => {
      test.setTimeout(120_000);
      const { preview, real, close } = await openBoth(browser, sample.id, theme, comparisonLevels[0]!);
      const svg = await downloadDiagramSvg(real);
      const { image, close: closeImage } = await openExportedImage(browser, theme, svg, preview);
      expectNoDifferences(await compareEveryObject(testInfo, preview, image, sample.id, comparisonLevels[0]!));
      await closeImage();
      await close();
    });
  }
}
```

- The image page has no grid behind it if the SVG's grid does not line up with the canvas's; the SVG draws its own grid (Online docs), so first check `compareRect`'s margin areas: if only the grid differs there, fix the SVG grid's pattern origin to the canvas's (`dot-grid.svelte`, the lines grid) rather than shrinking the margin.
- Fix order: the known gaps in part 8b's Handoff first (line labels drawn above the tables, card content inside the 1 px border), then whatever the attached difference images show. Push after each round of fixes and read the parity shards (`gh pr checks`, `gh run view --job <id> --log-failed`, the attached images in the job's artifacts).
- The target is the same as every parity test: no differing pixels apart from anti-aliased edges. If text glyphs still differ after the layout matches (SVG `<text>` and HTML text can place glyphs differently), do not loosen the test: end with `Part 8d blocked:` and put, per object type, the pixel counts that remain and an attached image in Handoff, so the owner can decide on an accepted difference (as for the groups at 50%, `acceptedGroupPixels`).

## Steps

1. `git pull` on `feat/core-handoff`.
2. Write `apps/web/tests/e2e/design-parity-image-export.spec.ts` as the Code section says (the SVG in Online docs style against a screenshot of the canvas at 100%, the same area, the tolerance the other parity tests use).
3. Push and read the parity shards' results; fix the renderer (not the canvas) until it passes, and record any difference left in Handoff.
4. `bun run check`.
5. Commit (`test:[#141] ...`) with Status and Handoff, push, wait for CI.

## Done when

- The image parity test passes in both parity shards; every other check passes.

## Review before ending

- The comparison covers tables, lines with notation and labels, groups and notes.
