// How many tables the canvas adds in one frame when a jump brings a new part of the diagram into
// view (CM-03.6): a full table costs the page more than a frame's time on a slow computer, so they
// come a few at a time, as many as the last frame had room for.
import type { Rect } from "@dbtablesketch/core-protocol";

/** Tables in the first step, and always added at once when there are no more. */
export const firstStepSize = 2;
const largestStepSize = 150;
/** A frame shorter than this had room for more. */
const shortFrameMilliseconds = 20;
/** A frame longer than this missed the next one, so it had too many. */
const longFrameMilliseconds = 34;

/**
 * The size of the next step, from the last one's and how long its frame took. It grows by half, so
 * a step that just fitted a frame is followed by one that leaves room for the browser's cleaning up.
 */
export function nextStepSize(lastStepSize: number, frameMilliseconds: number): number {
  if (frameMilliseconds < shortFrameMilliseconds) {
    return Math.min(largestStepSize, Math.ceil(lastStepSize * 1.5));
  }
  return frameMilliseconds > longFrameMilliseconds
    ? Math.max(1, Math.floor(lastStepSize / 2))
    : lastStepSize;
}

/** Whether two rectangles have a point in common. */
export function areTouching(first: Rect, second: Rect): boolean {
  return (
    first.x <= second.x + second.w &&
    first.x + first.w >= second.x &&
    first.y <= second.y + second.h &&
    first.y + first.h >= second.y
  );
}

/** The smallest rectangle around both: what a glide from one view to the other passes. */
export function rectangleAround(first: Rect, second: Rect): Rect {
  const x = Math.min(first.x, second.x);
  const y = Math.min(first.y, second.y);
  return {
    x,
    y,
    w: Math.max(first.x + first.w, second.x + second.w) - x,
    h: Math.max(first.y + first.h, second.y + second.h) - y,
  };
}

type PlacedNode = { position: { x: number; y: number }; width?: number; height?: number };

/**
 * The nodes in the order to draw them: the ones that touch the area, nearest to the middle of the
 * view first, then the others. Those are not free either: a line across the view puts the tables at
 * both its ends on the page, wherever they are.
 */
export function drawingOrder<Element extends PlacedNode>(
  nodes: readonly Element[],
  area: Rect,
  view: Rect,
): { ordered: Element[]; countInArea: number } {
  const middleX = view.x + view.w / 2;
  const middleY = view.y + view.h / 2;
  const inArea: { node: Element; distance: number }[] = [];
  const elsewhere: Element[] = [];
  for (const node of nodes) {
    const { x, y } = node.position;
    const width = node.width ?? 0;
    const height = node.height ?? 0;
    if (areTouching({ x, y, w: width, h: height }, area)) {
      const distance = Math.hypot(x + width / 2 - middleX, y + height / 2 - middleY);
      inArea.push({ node, distance });
    } else {
      elsewhere.push(node);
    }
  }
  inArea.sort((first, second) => first.distance - second.distance);
  return {
    ordered: [...inArea.map(({ node }) => node), ...elsewhere],
    countInArea: inArea.length,
  };
}
