// The minimap's sizes (CV-04), as the design preview has them, for both canvases: the diagram
// with a margin around it, and the view's frame clipped to that.

/** A box in diagram coordinates. */
export type MinimapRectangle = { x: number; y: number; width: number; height: number };

/** One table, group region or note on the minimap, with the CSS color it is drawn in. */
export type MinimapShape = MinimapRectangle & { id: string; color: string };

/** Space around the diagram on the minimap, in diagram units. */
const minimapMargin = 60;

/** What the minimap shows for an empty diagram, as the design preview does. */
const emptyDiagramBounds: MinimapRectangle = { x: 0, y: 0, width: 800, height: 600 };

/** The box around every shape, or the empty diagram's box when there is none. */
export function contentBoundsOf(shapes: readonly MinimapRectangle[]): MinimapRectangle {
  if (shapes.length === 0) {
    return emptyDiagramBounds;
  }
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const shape of shapes) {
    left = Math.min(left, shape.x);
    top = Math.min(top, shape.y);
    right = Math.max(right, shape.x + shape.width);
    bottom = Math.max(bottom, shape.y + shape.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The diagram the minimap shows: everything drawn, with a margin. */
export function minimapBoundsAround(contentBounds: MinimapRectangle): MinimapRectangle {
  return {
    x: contentBounds.x - minimapMargin,
    y: contentBounds.y - minimapMargin,
    width: contentBounds.width + minimapMargin * 2,
    height: contentBounds.height + minimapMargin * 2,
  };
}

/** The view's frame on the minimap, clipped to what the minimap shows. */
export function minimapViewFrame(
  bounds: MinimapRectangle,
  viewRectangle: MinimapRectangle,
): MinimapRectangle {
  const left = Math.max(bounds.x, viewRectangle.x);
  const top = Math.max(bounds.y, viewRectangle.y);
  const right = Math.min(bounds.x + bounds.width, viewRectangle.x + viewRectangle.width);
  const bottom = Math.min(bounds.y + bounds.height, viewRectangle.y + viewRectangle.height);
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}
