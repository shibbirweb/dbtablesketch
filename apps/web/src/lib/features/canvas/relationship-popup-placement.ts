// Where the relationship popup goes (RL-03.2, 11-ui-architecture.md, Interaction rules): beside
// the bend point, as near as it can be, where it stays in view and covers neither of its own two
// tables nor the line (other tables may be covered), trying further out when the near spots are
// taken. Everything here is in screen pixels inside the canvas. Rewritten from the design
// preview's placement.

export type ScreenRect = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };
type Size = { width: number; height: number };

export type PopupSide = "above" | "below" | "right" | "left";
export type PopupAlignment = "center" | "after" | "before";
export type PopupPlacement = {
  side: PopupSide;
  alignment: PopupAlignment;
  /** How far past the gap the popup moved to find clear space. */
  distance: number;
};

/** The kind bar alone, and the popup with every option (RL-03). */
export const compactPopupSize: Size = { width: 228, height: 46 };
export const expandedPopupSize: Size = { width: 352, height: 320 };
const popupGap = 16;
/** Room kept free at the top of the canvas for its toolbar. */
const topMargin = 56;
const sideMargin = 8;

const candidates: { side: PopupSide; alignment: PopupAlignment }[] = [
  { side: "above", alignment: "center" },
  { side: "below", alignment: "center" },
  { side: "above", alignment: "after" },
  { side: "below", alignment: "after" },
  { side: "above", alignment: "before" },
  { side: "below", alignment: "before" },
  { side: "right", alignment: "center" },
  { side: "left", alignment: "center" },
];
const distances = [0, 32, 64, 96, 144, 192, 256];

function overlapArea(first: ScreenRect, second: ScreenRect): number {
  const width =
    Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x);
  const height =
    Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y);
  return width > 0 && height > 0 ? width * height : 0;
}

/**
 * The popup's rectangle for a placement. The kind bar stays where it is when the popup expands:
 * above the point the options grow upward (the bar is at the bottom), elsewhere downward.
 */
export function popupRectangle(point: Point, placement: PopupPlacement, size: Size): ScreenRect {
  const { side, alignment, distance } = placement;
  const barWidth = compactPopupSize.width;
  const top =
    side === "above"
      ? point.y - popupGap - distance - size.height
      : side === "below"
        ? point.y + popupGap + distance
        : point.y - compactPopupSize.height / 2;
  const left =
    side === "right"
      ? point.x + popupGap + distance
      : side === "left"
        ? point.x - popupGap - distance - barWidth
        : alignment === "after"
          ? point.x + popupGap
          : alignment === "before"
            ? point.x - popupGap - barWidth
            : point.x - barWidth / 2;
  return { x: left, y: top, width: size.width, height: size.height };
}

function outOfView(rectangle: ScreenRect, view: Size): number {
  return (
    Math.max(0, sideMargin - rectangle.x) +
    Math.max(0, topMargin - rectangle.y) +
    Math.max(0, rectangle.x + rectangle.width - (view.width - sideMargin)) +
    Math.max(0, rectangle.y + rectangle.height - (view.height - sideMargin))
  );
}

export type PlacementInput = {
  /** The bend point on screen. */
  point: Point;
  /** The relationship's own tables on screen; the popup keeps off them. */
  endTables: ScreenRect[];
  /** Other tables on screen; covering them only breaks ties. */
  otherTables: ScreenRect[];
  /** The line's corner points on screen. */
  linePoints: Point[];
  view: Size;
  isExpanded: boolean;
};

/** The nearest spot that stays in view and off the line and the two tables (RL-03.2). */
export function choosePopupPlacement(input: PlacementInput): PopupPlacement {
  const size = input.isExpanded ? expandedPopupSize : compactPopupSize;
  // Each segment as a thin rectangle a few pixels wide, so touching the line counts.
  const lineSegments = input.linePoints.slice(1).map((end, position) => {
    const start = input.linePoints[position]!;
    return {
      x: Math.min(start.x, end.x) - 6,
      y: Math.min(start.y, end.y) - 6,
      width: Math.abs(end.x - start.x) + 12,
      height: Math.abs(end.y - start.y) + 12,
    };
  });
  const coveredArea = (rectangle: ScreenRect, others: ScreenRect[]) =>
    others.reduce((total, other) => total + overlapArea(rectangle, other), 0);
  let best: PopupPlacement = { side: "above", alignment: "center", distance: 0 };
  let bestCost = Number.POSITIVE_INFINITY;
  for (const [order, candidate] of candidates.entries()) {
    for (const distance of distances) {
      const placement = { ...candidate, distance };
      const rectangle = popupRectangle(input.point, placement, size);
      // Spots where the expanded popup fits too win, so expanding does not move it.
      const expanded = popupRectangle(input.point, placement, expandedPopupSize);
      const cost =
        outOfView(expanded, input.view) * 2 +
        outOfView(rectangle, input.view) * 1000 +
        coveredArea(rectangle, lineSegments) * 20 +
        coveredArea(rectangle, input.endTables) * 20 +
        distance * 3 +
        order * 4 +
        coveredArea(rectangle, input.otherTables) * 0.001;
      if (cost < bestCost) {
        bestCost = cost;
        best = placement;
      }
    }
  }
  return best;
}

/** Whether the popup at this placement fits in view with all its options shown. */
export function fitsExpanded(point: Point, placement: PopupPlacement, view: Size): boolean {
  return outOfView(popupRectangle(point, placement, expandedPopupSize), view) === 0;
}

/**
 * CSS position for the popup: by its top edge, or by its bottom edge above the point so the
 * options grow upward and the kind bar stays put.
 */
export function popupPosition(
  point: Point,
  placement: PopupPlacement,
  isExpanded: boolean,
  view: Size,
): { left: number; top?: number; bottom?: number; growsUpward: boolean } {
  const size = isExpanded ? expandedPopupSize : compactPopupSize;
  const rectangle = popupRectangle(point, placement, size);
  const left = Math.min(
    Math.max(sideMargin, rectangle.x),
    Math.max(sideMargin, view.width - size.width - sideMargin),
  );
  if (placement.side === "above") {
    return {
      left,
      bottom: Math.max(sideMargin, view.height - (point.y - popupGap - placement.distance)),
      growsUpward: true,
    };
  }
  return {
    left,
    top: Math.min(
      Math.max(topMargin, rectangle.y),
      Math.max(topMargin, view.height - size.height - sideMargin),
    ),
    growsUpward: false,
  };
}
