// Snap guides (CV-14.3, the design preview's): while one table is dragged, an edge or center that
// comes within a few pixels on screen of another table's lines up with it, and a dashed guide
// shows where; on an axis with no guide the position snaps to the grid. Pure, shared by both
// canvases.
export type GuideBox = { id: string; x: number; y: number; width: number; height: number };

export type AlignmentGuide = {
  orientation: "vertical" | "horizontal";
  /** The guide's x (vertical) or y (horizontal), in diagram units. */
  position: number;
  start: number;
  end: number;
};

/** How close an edge or center must come, in screen pixels (CV-14.3). */
export const guideReachPixels = 6;

type Match = { delta: number; position: number; other: GuideBox };

function closestMatch(
  movingValues: number[],
  otherValues: (other: GuideBox) => number[],
  others: Iterable<GuideBox>,
  movingId: string,
  threshold: number,
): Match | null {
  let best: Match | null = null;
  for (const other of others) {
    if (other.id === movingId) {
      continue;
    }
    for (const otherValue of otherValues(other)) {
      for (const movingValue of movingValues) {
        const delta = otherValue - movingValue;
        if (Math.abs(delta) < threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) {
          best = { delta, position: otherValue, other };
        }
      }
    }
  }
  return best;
}

/**
 * Where a dragged table lands at `x`, `y`: lined up with the nearest edge or center within
 * `threshold` diagram units (6 screen pixels at the zoom), else snapped by `snap`, and the
 * guides to draw.
 */
export function guidedPosition(
  moving: GuideBox,
  others: Iterable<GuideBox>,
  x: number,
  y: number,
  threshold: number,
  snap: (value: number) => number,
): { x: number; y: number; guides: AlignmentGuide[] } {
  const otherList = [...others];
  const bestX = closestMatch(
    [x, x + moving.width / 2, x + moving.width],
    (other) => [other.x, other.x + other.width / 2, other.x + other.width],
    otherList,
    moving.id,
    threshold,
  );
  const bestY = closestMatch(
    [y, y + moving.height / 2, y + moving.height],
    (other) => [other.y, other.y + other.height / 2, other.y + other.height],
    otherList,
    moving.id,
    threshold,
  );
  const guidedX = bestX ? x + bestX.delta : snap(x);
  const guidedY = bestY ? y + bestY.delta : snap(y);
  const guides: AlignmentGuide[] = [];
  if (bestX) {
    guides.push({
      orientation: "vertical",
      position: bestX.position,
      start: Math.min(guidedY, bestX.other.y) - 12,
      end: Math.max(guidedY + moving.height, bestX.other.y + bestX.other.height) + 12,
    });
  }
  if (bestY) {
    guides.push({
      orientation: "horizontal",
      position: bestY.position,
      start: Math.min(guidedX, bestY.other.x) - 12,
      end: Math.max(guidedX + moving.width, bestY.other.x + bestY.other.width) + 12,
    });
  }
  return { x: guidedX, y: guidedY, guides };
}
