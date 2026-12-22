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
  const url = URL.createObjectURL(new Blob([drawn.svg], { type: "image/svg+xml" }));
  try {
    const image = new Image(drawn.width, drawn.height);
    image.src = url;
    await image.decode();
    const canvas = new OffscreenCanvas(drawn.width, drawn.height);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error(editorMessages.exportDialog.imageTooLargeToWrite);
    }
    if (backgroundColor) {
      context.fillStyle = backgroundColor;
      context.fillRect(0, 0, drawn.width, drawn.height);
    }
    context.drawImage(image, 0, 0, drawn.width, drawn.height);
    const blob = await canvas.convertToBlob({ type: mediaType, quality });
    if (blob.type !== mediaType) {
      // Safari writes PNG when asked for WebP.
      throw new Error(editorMessages.exportDialog.imageFormatNotSupported(formatLabels[mediaType]));
    }
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
