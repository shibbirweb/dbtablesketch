// WebP, PNG and JPG images (EX-07.1): the renderer's SVG drawn into an `OffscreenCanvas` at the
// image's pixel size, then written in the chosen format by the browser.
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import type { DiagramSvg } from "./diagram-svg.ts";

export type RasterMediaType = "image/webp" | "image/png" | "image/jpeg";

const formatLabels: Record<RasterMediaType, string> = {
  "image/webp": editorMessages.exportDialog.formats.webp,
  "image/png": editorMessages.exportDialog.formats.png,
  "image/jpeg": editorMessages.exportDialog.formats.jpg,
};

/**
 * The drawn SVG as a WebP, PNG or JPG file. `quality` is 0 to 1 for WebP and JPG; a
 * `backgroundColor` is painted under the drawing (JPG has no transparency).
 */
export async function rasterizeSvg(
  drawn: DiagramSvg,
  mediaType: RasterMediaType,
  quality: number | undefined,
  backgroundColor: string | null,
): Promise<Blob> {
  // Decoded before the canvas is made, so an SVG that cannot be read costs no canvas.
  const image = await decodeSvg(drawn);
  const { canvas, context } = createCanvas(drawn);
  if (backgroundColor) {
    context.fillStyle = backgroundColor;
    context.fillRect(0, 0, drawn.width, drawn.height);
  }
  context.drawImage(image, 0, 0, drawn.width, drawn.height);
  return writeFile(canvas, mediaType, quality);
}

/**
 * How many rows of the page's color and grid are painted in one step. The grid's patterns cover every
 * pixel, which took about 280 ms in one go for an image of 2089 by 4096 pixels.
 */
const pageBandHeight = 256;

/**
 * SVGs of one size painted over each other (`diagramSvgLayers`), as a PNG. `pause` is waited for
 * before each one and the file is written in a worker, so the page stays quick while a large diagram
 * is drawn. Null for no layers.
 */
export async function rasterizeSvgLayers(
  layers: Iterable<DiagramSvg>,
  pause: () => Promise<void>,
): Promise<Blob | null> {
  let painting: ReturnType<typeof createCanvas> | null = null;
  for (const layer of layers) {
    const image = await decodeSvg(layer);
    await pause();
    const isPage = painting === null;
    painting ??= createCanvas(layer, { willReadFrequently: true });
    const { width, height } = layer;
    const bandHeight = isPage ? pageBandHeight : height;
    for (let top = 0; top < height; top += bandHeight) {
      const rows = Math.min(bandHeight, height - top);
      painting.context.drawImage(image, 0, top, width, rows, 0, top, width, rows);
      // Reading a pixel makes the browser paint this now, not everything at the end at once.
      painting.context.getImageData(0, 0, 1, 1);
      await pause();
    }
  }
  return painting === null ? null : writePngInWorker(painting.canvas.transferToImageBitmap());
}

async function decodeSvg(drawn: DiagramSvg): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([drawn.svg], { type: "image/svg+xml" }));
  try {
    const image = new Image(drawn.width, drawn.height);
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function createCanvas(
  size: { width: number; height: number },
  settings?: CanvasRenderingContext2DSettings,
): { canvas: OffscreenCanvas; context: OffscreenCanvasRenderingContext2D } {
  const canvas = new OffscreenCanvas(size.width, size.height);
  const context = canvas.getContext("2d", settings);
  if (!context) {
    throw new Error(editorMessages.exportDialog.imageTooLargeToWrite);
  }
  return { canvas, context };
}

async function writeFile(
  canvas: OffscreenCanvas,
  mediaType: RasterMediaType,
  quality: number | undefined,
): Promise<Blob> {
  const blob = await canvas.convertToBlob({ type: mediaType, quality });
  if (blob.type !== mediaType) {
    // Safari writes PNG when asked for WebP.
    throw new Error(editorMessages.exportDialog.imageFormatNotSupported(formatLabels[mediaType]));
  }
  return blob;
}

async function writePngInWorker(picture: ImageBitmap): Promise<Blob> {
  const worker = new Worker(new URL("./png-writer-worker.ts", import.meta.url), { type: "module" });
  try {
    const file = await new Promise<Blob | null>((resolve) => {
      worker.onmessage = ({ data }: MessageEvent<Blob | null>) => resolve(data);
      worker.onerror = () => resolve(null);
      worker.postMessage(picture, [picture]);
    });
    if (file === null) {
      throw new Error(editorMessages.exportDialog.imageTooLargeToWrite);
    }
    return file;
  } finally {
    worker.terminate();
  }
}
