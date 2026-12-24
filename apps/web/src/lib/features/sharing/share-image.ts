// The image a README or a pull request shows of a public diagram (SH-04.2): the whole diagram as the
// server holds it, drawn by the image export's PNG writer in the light theme at the Standard scale
// (EX-07). It is drawn in a core session of its own, so unsaved changes are never in it, and it is
// finished even when the editor is left. A large diagram is drawn in short steps, so the page
// stays quick.
import {
  diagramSvgLayers,
  type DiagramSvg,
  type DiagramSvgOptions,
} from "#lib/features/canvas-ui/image-export/diagram-svg.ts";
import { lightThemeColors } from "#lib/features/canvas-ui/image-export/image-colors.ts";
import { rasterizeSvgLayers } from "#lib/features/canvas-ui/image-export/rasterize-image.ts";
import { canvasTextMeasurer } from "#lib/features/canvas-ui/image-export/svg-text.ts";
import { startShortSession } from "#lib/features/diagrams/start-short-session.ts";
import type { CanvasLook } from "#lib/features/import-export/editor-export-source.ts";
import type { ServerStorage } from "#lib/storage/server-storage.ts";

import { shareImageScale } from "./share-image-scale.ts";
import { ShareImageSender } from "./share-image-sender.ts";

/** The longer side's limit in pixels (SH-04.2), then smaller ones for an image over 5 MiB. */
const longestSides = [4096, 2896, 2048] as const;
/** The largest image the server stores (SH-04.2). */
const maximumBytes = 5 * 1024 * 1024;
/** About how much SVG is painted in one step, in characters. */
const layerTextLength = 100_000;
/** What a diagram with nothing in it is drawn as: the empty canvas. */
const emptySize = { width: 640, height: 400 };

export function createShareImageSender(options: {
  storage: ServerStorage;
  diagramId: string;
  canvasLook: () => CanvasLook;
}): ShareImageSender {
  const { storage, diagramId, canvasLook } = options;
  return new ShareImageSender({
    isPublic: () => storage.accessOf(diagramId)?.visibility === "public",
    draw: async () => {
      const saved = await storage.readPublicDocument(diagramId);
      if (saved === null) {
        return null;
      }
      const image = await drawShareImage(saved.bytes, canvasLook());
      return image === null ? null : { revision: saved.revision, image };
    },
    upload: (revision, image) => storage.uploadShareImage(diagramId, revision, image),
    waitForIdle,
  });
}

/** The document as a PNG the server stores, or null when even a small one is over its limit. */
async function drawShareImage(bytes: ArrayBuffer, canvasLook: CanvasLook): Promise<Blob | null> {
  const { render, notation, dialect } = await readDrawing(bytes);
  const optionsAt = (scale: number): DiagramSvgOptions => ({
    style: "onlineDocs",
    background: "style",
    scale,
    notation,
    dialect,
    gridStyle: canvasLook.gridStyle,
    lineLabels: canvasLook.lineLabels,
    colors: lightThemeColors,
    measureText: canvasTextMeasurer(),
  });
  await waitForIdle();
  // Its first layer is the page alone, which says the size.
  const fullSize = diagramSvgLayers(render, optionsAt(1), 1).next().value;
  if (!fullSize) {
    return rasterizeSvgLayers([emptyCanvas()], waitForIdle);
  }
  for (const longestSide of longestSides) {
    const scale = shareImageScale(fullSize, longestSide);
    const layers = diagramSvgLayers(render, optionsAt(scale), layerTextLength);
    const image = await rasterizeSvgLayers(layers, waitForIdle);
    if (image !== null && image.size <= maximumBytes) {
      return image;
    }
  }
  return null;
}

/** What the image is drawn from; the session is closed again before anything is drawn. */
async function readDrawing(bytes: ArrayBuffer) {
  const session = await startShortSession();
  try {
    await session.open(bytes);
    const render = await session.renderScope("all");
    return { render, notation: session.relationshipStyle, dialect: session.dialect };
  } finally {
    session.close();
  }
}

/** Drawn too, so a diagram whose tables were all deleted does not keep showing them. */
function emptyCanvas(): DiagramSvg {
  const { width, height } = emptySize;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${lightThemeColors.background}"/></svg>`;
  return { svg, width, height };
}

/**
 * Resolves when the page has nothing better to do. A hidden page has nobody waiting for it, and
 * browsers slow its idle time and timers down, so there it is only the next task.
 */
function waitForIdle(): Promise<void> {
  return new Promise((resolve) => {
    if (document.visibilityState === "hidden") {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => {
        port1.close();
        resolve();
      };
      port2.postMessage(null);
    } else if ("requestIdleCallback" in globalThis) {
      requestIdleCallback(() => resolve(), { timeout: 1000 });
    } else {
      setTimeout(resolve, 20);
    }
  });
}
