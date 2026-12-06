# Part 8c: Image download

## Goal

On the real editor, the export dialog's image formats download real files for the chosen scope: SVG from part 8b's renderer, and WebP (default), PNG or JPG rasterized from it in an `OffscreenCanvas` with quality Standard or High (WebP, JPG) and scale Standard (1.25x) or Large (2x) (EX-07.1). An image over 25 megapixels or 16,384 px on an edge is refused with the dialog's message before rendering (EX-07.3). A whole-diagram export holds objects outside the view at full detail (EX-07.5), and every format, SQL included, respects the scope (EX-01.2). The preview keeps its dialog as it is (D4, D14).

## Read first

- `README.md` (D4, D14), and Handoff from part 8b.
- `docs/plans/acceptance/03-import-export.md` lines 61 to 96.
- The files the Code section names.

## Known facts

- The preview's dialog estimates the image size from the scope's bounds and disables Download over the limits (`design-preview/preview-export.ts:27` to `:95`, `export-dialog.svelte:73` to `:80`), checked 2026-12-06; part 7 moves the dialog into `canvas-ui/`, part 8 puts it on the real editor.

## Code

- Approach: the real editor's export source (part 8) learns the image formats. The size comes from the scope's bounds in the diagram index, checked before anything is drawn (EX-07.3). Writing an image asks the core for the scope's render data at `full` (`CoreSession.renderScope`, part 8b), draws it with `diagramSvg` in the canvas's current look, then downloads the SVG as it is, or rasterizes it in an `OffscreenCanvas` for WebP, PNG and JPG. Nothing here changes the preview (D4, D14).
- Files:
  - `apps/web/src/lib/features/canvas-ui/image-export/image-size.ts` (new): `imageSizeOf(bounds: Rect | null, scale: number): ImageSize | null` (null bounds give null; `width = Math.ceil((bounds.w + imageMargin * 2) * scale)`, the same for height; `isTooLarge` when `width * height > imageMegapixelLimit * 1_000_000` or either edge `> imageEdgeLimit`), and `boundsOfEntries(entries: readonly Pick<IndexEntry, "x" | "y" | "w" | "h">[]): Rect | null`. Import `imageMargin` from `diagram-svg.ts` (export it there if it is not) and the limits and `ImageSize` from `canvas-ui/export-dialog/export-source.ts`.
  - `apps/web/src/lib/features/canvas-ui/image-export/rasterize-image.ts` (new): `rasterizeSvg(drawn: DiagramSvg, mediaType: RasterMediaType, quality: number | undefined, backgroundColor: string | null): Promise<Blob>`, `type RasterMediaType = "image/webp" | "image/png" | "image/jpeg"`.
  - `apps/web/src/lib/features/canvas-ui/image-export/image-size.test.ts` (new).
  - `apps/web/src/lib/features/import-export/editor-export-source.ts`: `createEditorExportSource(dependencies: EditorExportDependencies)` with `type EditorExportDependencies = { session: CoreSession; index: DiagramIndex; canvasLook: () => CanvasLook }` and `type CanvasLook = { gridStyle: GridStyle; lineLabels: LineLabels }`; image formats become writable; `imageSize` and the image branch of `write` as below.
  - `apps/web/src/lib/features/import-export/editor-export-source.test.ts`: tests below.
  - `apps/web/src/lib/features/shell/diagram-editor.svelte` (`:241`): `createEditorExportSource({ session, index, canvasLook: () => ({ gridStyle: layout.gridStyle, lineLabels: layout.lineLabels }) })`.
  - `apps/web/src/lib/i18n/en.ts` `exportDialog`: `imageFormatNotSupported: (formatLabel: string) => \`This browser cannot write ${formatLabel} images. Pick PNG or JPG.\``, `imageTooLargeToWrite: "The image is too large. Pick a smaller scale or scope."`.
  - `apps/web/tests/e2e/export-images.spec.ts` (new); `apps/web/tests/e2e/export-dialog.spec.ts`: the flake from part 8b's Handoff, below.
  - `CHANGELOG.md`: one line under Unreleased, Added.
- Names: as in the code; unit tests `EX-07.3 the image size follows the scope and refuses over the limits`, `EX-01.2 an image of the selection draws only its tables`, `EX-01.2 an image of a group draws the group and its tables`, `EX-08.1 SVG downloads the drawn SVG with a transparent or white background`, `imageSizeOf gives null for an empty scope`; e2e titles below.
- Pattern to copy: `download-file.ts` for the download (a `Blob` variant: `downloadBlob(fileName: string, blob: Blob)` next to `downloadFile`); `editor-export-source.test.ts` for a real session on a fixture with `downloadFile` mocked.

```ts
// editor-export-source.ts, the image parts
const rasterMediaTypes: Record<string, RasterMediaType> = { webp: "image/webp", png: "image/png", jpg: "image/jpeg" };
const imageQualities: Record<string, number> = { standard: 0.82, high: 0.95 };

function isImageFormat(format: ExportFormat): boolean {
  return format.category === "image";
}

/** The ids `render.get` needs: a group's own id does not bring its tables (part 8b Handoff). */
function renderScopeFor(choice: ExportScopeChoice, index: DiagramIndex): Scope {
  if (choice.scope === "selection") {
    return { ids: choice.selectedTableIds };
  }
  if (choice.scope === "group" && choice.groupId) {
    return { ids: [choice.groupId, ...index.tablesOf(choice.groupId).map((table) => table.id)] };
  }
  return "all";
}

/** The index entries an image of the scope covers, for its size before drawing (EX-07.3). */
function entriesInScope(choice: ExportScopeChoice, index: DiagramIndex): IndexEntry[] {
  if (choice.scope === "selection") { return choice.selectedTableIds.map((id) => index.get(id)).filter(isDefined); }
  if (choice.scope === "group" && choice.groupId) { return [index.get(choice.groupId), ...index.tablesOf(choice.groupId)].filter(isDefined); }
  return [...index.entries.values()];  // tables, groups and notes
}

canWrite: (format) => isImageFormat(format) || coreFormatFor(format, session.dialect) !== null,
downloadNote: (format, formatLabel) => isImageFormat(format) || coreFormatFor(…) !== null ? labels.editorNote : …(as now),
imageSize: (scope, scale) => imageSizeOf(boundsOfEntries(entriesInScope(scope, index)), scale),

// write, before the core formats
if (isImageFormat(format)) {
  const scale = format.optionsKind === "svg" ? 1 : options.imageScale;
  const size = imageSizeOf(boundsOfEntries(entriesInScope(scope, index)), scale);
  if (!size || size.isTooLarge) {
    throw new Error(labels.imageTooLargeToWrite);
  }
  const render = await session.renderScope(renderScopeFor(scope, index));
  const look = canvasLook();
  const background =
    format.optionsKind === "svg" ? options.svgBackground   // "transparent" | "white"
    : format.optionsKind === "png" ? options.pngBackground // "style" | "transparent"
    : "style";                                             // WebP and JPG
  const drawn = diagramSvg(render, {
    style: options.imageStyle === "print" ? "print" : "onlineDocs",
    background, scale,
    notation: session.relationshipStyle,
    gridStyle: look.gridStyle, lineLabels: look.lineLabels, dialect: session.dialect,
    colors: readImageColors(),
  });
  if (!drawn) { throw new Error(labels.emptyScope); }
  if (format.optionsKind === "svg") {
    downloadBlob(fileName, new Blob([drawn.svg], { type: "image/svg+xml" }));
    return;
  }
  const mediaType = rasterMediaTypes[format.id]!;
  const quality = format.optionsKind === "lossyImage" ? imageQualities[options.imageQuality] : undefined;
  // JPG has no transparency: the style's page color under it.
  const fill = mediaType === "image/jpeg" ? (options.imageStyle === "print" ? "#ffffff" : readImageColors().background) : null;
  downloadBlob(fileName, await rasterizeSvg(drawn, mediaType, quality, fill));
  return;
}

// rasterize-image.ts
export async function rasterizeSvg(drawn, mediaType, quality, backgroundColor) {
  const url = URL.createObjectURL(new Blob([drawn.svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = new OffscreenCanvas(drawn.width, drawn.height);
    const context = canvas.getContext("2d");  // throw when null
    if (backgroundColor) { context.fillStyle = backgroundColor; context.fillRect(0, 0, drawn.width, drawn.height); }
    context.drawImage(image, 0, 0, drawn.width, drawn.height);
    const blob = await canvas.convertToBlob({ type: mediaType, quality });
    if (blob.type !== mediaType) {
      // Safari writes PNG when asked for WebP.
      throw new Error(messages.exportDialog.imageFormatNotSupported(…the format's label…));
    }
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
```

If the option fields' names in `ExportOptions` differ from those used above, use `export-source.ts`'s names. Check that `session.relationshipStyle`'s type fits `DiagramSvgOptions["notation"]`; adapt types only.

E2e, `apps/web/tests/e2e/export-images.spec.ts`, real editor only (the preview writes only JSON, D4), each test on its own page, `openSample(page, "real")` (online shop) unless it says otherwise; read a download with `download.path()` and `readFileSync`; read an image's pixel size in the page: `page.evaluate` with the bytes as base64, `createImageBitmap(new Blob([bytes], { type }))`, return `{ width, height }`:
- `EX-07.1 WebP, PNG and JPG download at the chosen scale`: for each of WebP (default), PNG and JPG, the file starts with its magic bytes (`RIFF`…`WEBP`, `\x89PNG`, `\xFF\xD8\xFF`) and its size equals the dialog's `[data-export-image-size]` numbers; PNG at Large is 1.6 times PNG at Standard (within 1 px).
- `EX-08.1 SVG downloads with every table name as text`: SVG, Transparent background; the file parses as XML (in the page, `DOMParser`), has a `<text>` for every fixture table name and no `@font-face`.
- `EX-07.3 an image over the limits is refused before drawing`: open a diagram file made in the test with two tables 9,000 units apart (write it as a `.dbts.json` text like the fixtures and open it with `openFixtureFile`'s steps or `dropFile` on the list page); PNG at Large shows the too-large message in `[data-export-image-size]` and Download is disabled; at Standard it downloads (EX-07.5: its width covers both tables).
- `EX-01.2 an image of the selected tables holds only them`: select `orders`, Mod+E, Selected tables, SVG; the SVG's `<text>` has `orders` and none of the other tables' names.
- `export-dialog.spec.ts`, `real: EX-01.1 JSON and DBML of a group hold only its tables`: after the first download, wait for the dialog to be hidden (`await expect(dialog).toBeHidden()`) before pressing Mod+E again (the flake in part 8b's Handoff).

CHANGELOG line: `- File > Export writes images of the whole diagram, the selected tables or a group: WebP, PNG or JPG at two scales and qualities, or SVG with text kept as text, in the Online docs or Print style; images too large to write are refused with a hint.`

## Steps

1. `git pull` on `feat/core-handoff`.
2. Add the rasterizer and the size check, and wire the image formats into the real editor's export source, as the Code section says.
3. Write `apps/web/tests/e2e/export-images.spec.ts` (real editor): each format downloads a file of its type with the scale's dimensions (EX-07.1); a scope over the limits shows the message and no download (EX-07.3); a whole-diagram export at a small zoom holds every table (EX-07.5); SVG, JSON, DBML and SQL for a selection hold only its tables, and SQL leaves out lines to tables outside it (EX-01.2).
4. Unit tests; `bun run check`; CHANGELOG line (export WebP, PNG, JPG and SVG images).
5. Commit (`feat:[#141] ...`) with Status and Handoff, push, wait for CI.

## Done when

- The EX-07.1, EX-07.3, EX-07.5 and EX-01.2 tests pass in CI; every other check passes.

## Review before ending

- Download stays disabled while an image is rendered, and a failed render shows a toast, not a stuck dialog.
