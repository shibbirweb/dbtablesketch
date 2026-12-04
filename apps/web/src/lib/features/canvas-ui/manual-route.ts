// Relationship lines shaped by hand (RL-12), shared by both canvases: a handle on every segment
// and corner of a selected line moves that part of the route, keeping right angles, and Tidy line
// finds the route with the fewest corners that still avoids tables, near where the user put the
// line. A route is stored as the x of each vertical run and the y of each horizontal run between
// them (`ManualRoute`), so the runs on the column rows follow the tables when they move.
import {
  lineStub,
  outwardDirection,
  type RelationshipPath,
  roundedPolyline,
  type LineEnd,
  type Point,
  type Rectangle,
  type RouteTable,
  segmentCrossesRectangle,
  type Side,
  simplifiedPoints,
  tableEdgeX,
} from "./route-geometry.ts";

/**
 * A right-angle route the user shaped: the sides it leaves and enters by, the x of each vertical
 * run and the y of each horizontal run between them (one fewer). The first and last runs stay
 * on the column rows, so the line follows its tables when they move.
 */
export type ManualRoute = {
  fromSide: "left" | "right";
  toSide: "left" | "right";
  verticalXs: number[];
  horizontalYs: number[];
};

/** Which run of a route a handle moves: a vertical or inner horizontal run, or an end run. */
export type RouteSegment =
  | { kind: "vertical"; index: number }
  | { kind: "horizontal"; index: number }
  | { kind: "fromEnd" }
  | { kind: "toEnd" };

export type SegmentHandle = {
  segment: RouteSegment;
  center: Point;
  /** A horizontal segment moves up and down; a vertical one left and right. */
  orientation: "horizontal" | "vertical";
  length: number;
};

/** A corner joins one vertical run and one horizontal run (or end run); dragging moves both. */
export type CornerHandle = {
  point: Point;
  verticalIndex: number;
  horizontalSegment: RouteSegment;
};

export type RouteEnds = { fromEnd: LineEnd; toEnd: LineEnd };

export function routeEnds(
  fromTable: RouteTable,
  fromY: number,
  toTable: RouteTable,
  toY: number,
  route: Pick<ManualRoute, "fromSide" | "toSide">,
): RouteEnds {
  return {
    fromEnd: { x: tableEdgeX(fromTable, route.fromSide), y: fromY, side: route.fromSide },
    toEnd: { x: tableEdgeX(toTable, route.toSide), y: toY, side: route.toSide },
  };
}

/**
 * Every point of a route, corners included, before any are merged: start, then for each
 * vertical run the corner where it starts and the corner where it ends, then the end.
 */
export function manualRoutePoints(route: ManualRoute, ends: RouteEnds): Point[] {
  const { fromEnd, toEnd } = ends;
  const points: Point[] = [{ x: fromEnd.x, y: fromEnd.y }];
  route.verticalXs.forEach((runX, index) => {
    const startY = index === 0 ? fromEnd.y : (route.horizontalYs[index - 1] ?? fromEnd.y);
    const endY =
      index === route.verticalXs.length - 1 ? toEnd.y : (route.horizontalYs[index] ?? toEnd.y);
    points.push({ x: runX, y: startY }, { x: runX, y: endY });
  });
  points.push({ x: toEnd.x, y: toEnd.y });
  return points;
}

/** Reads a right-angle polyline (leaving and entering sideways) back into a route. */
export function manualRouteFromPoints(points: Point[], fromSide: Side, toSide: Side): ManualRoute {
  const simplified = simplifiedPoints(points);
  const verticalXs: number[] = [];
  const horizontalYs: number[] = [];
  for (let index = 1; index < simplified.length; index += 1) {
    const start = simplified[index - 1];
    const end = simplified[index];
    if (!start || !end) {
      continue;
    }
    const isVertical = Math.abs(start.x - end.x) < 0.5;
    if (isVertical) {
      verticalXs.push(Math.round(start.x));
    } else if (index > 1 && index < simplified.length - 1) {
      horizontalYs.push(Math.round(start.y));
    }
  }
  if (horizontalYs.length !== Math.max(0, verticalXs.length - 1)) {
    // Not a clean alternation (a route that starts with a vertical run): keep the vertical runs
    // and put the horizontal runs halfway, which the next drag or Tidy line straightens.
    return { fromSide, toSide, verticalXs: verticalXs.slice(0, 1), horizontalYs: [] };
  }
  return { fromSide, toSide, verticalXs, horizontalYs };
}

/**
 * The drawn line of a hand-shaped route, in the same shape as the automatic route's; `fromY` and
 * `toY` are the middles of the two column rows (or headers) it attaches to.
 */
export function manualRoutePath(
  fromTable: RouteTable,
  fromY: number,
  toTable: RouteTable,
  toY: number,
  route: ManualRoute,
): RelationshipPath {
  const ends = routeEnds(fromTable, fromY, toTable, toY, route);
  const points = simplifiedPoints(manualRoutePoints(route, ends));
  // The popup and the grip sit by the middle of the middle segment.
  const middleIndex = Math.max(1, Math.floor(points.length / 2));
  const segmentStart = points[middleIndex - 1] ?? ends.fromEnd;
  const segmentEnd = points[middleIndex] ?? ends.toEnd;
  return {
    path: roundedPolyline(points),
    points,
    manyEnd: ends.fromEnd,
    oneEnd: ends.toEnd,
    middle: { x: (segmentStart.x + segmentEnd.x) / 2, y: (segmentStart.y + segmentEnd.y) / 2 },
  };
}

/** Merges runs that line up and drops zero-length jogs, after a drag ends. */
export function normalizedRoute(route: ManualRoute, ends: RouteEnds): ManualRoute {
  return manualRouteFromPoints(manualRoutePoints(route, ends), route.fromSide, route.toSide);
}

/** The handles of a route: one on each segment, one on each corner. */
export function routeHandles(
  route: ManualRoute,
  ends: RouteEnds,
): { segments: SegmentHandle[]; corners: CornerHandle[] } {
  const points = manualRoutePoints(route, ends);
  const runCount = route.verticalXs.length;
  const segments: SegmentHandle[] = [];
  const corners: CornerHandle[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    if (!start || !end) {
      continue;
    }
    const segmentNumber = index - 1;
    const isVertical = segmentNumber % 2 === 1;
    const runIndex = Math.floor(segmentNumber / 2);
    let segment: RouteSegment;
    if (isVertical) {
      segment = { kind: "vertical", index: runIndex };
    } else if (segmentNumber === 0) {
      segment = { kind: "fromEnd" };
    } else if (segmentNumber === points.length - 2) {
      segment = { kind: "toEnd" };
    } else {
      segment = { kind: "horizontal", index: runIndex - 1 };
    }
    segments.push({
      segment,
      center: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
      orientation: isVertical ? "vertical" : "horizontal",
      length: Math.abs(end.x - start.x) + Math.abs(end.y - start.y),
    });
  }
  for (let runIndex = 0; runIndex < runCount; runIndex += 1) {
    const startCorner = points[runIndex * 2 + 1];
    const endCorner = points[runIndex * 2 + 2];
    if (startCorner) {
      corners.push({
        point: startCorner,
        verticalIndex: runIndex,
        horizontalSegment:
          runIndex === 0 ? { kind: "fromEnd" } : { kind: "horizontal", index: runIndex - 1 },
      });
    }
    if (endCorner) {
      corners.push({
        point: endCorner,
        verticalIndex: runIndex,
        horizontalSegment:
          runIndex === runCount - 1 ? { kind: "toEnd" } : { kind: "horizontal", index: runIndex },
      });
    }
  }
  return { segments, corners };
}

/** A segment handle is left out when its segment is shorter than this on screen (RL-12.1). */
export const shortestHandledSegment = 36;
/** The free grip of an automatic line: a handle closer than this on screen would sit under it. */
const gripReach = 16;

/**
 * The handles a selected line shows at a zoom: a pill on each segment long enough to grab and a
 * dot on each corner. While the line is automatic its free grip (at `grip`) stays, so a handle
 * under it is left out; a hand-shaped line has no grip (`grip` null).
 */
export function visibleRouteHandles(
  route: ManualRoute,
  ends: RouteEnds,
  zoom: number,
  grip: Point | null,
): { segments: SegmentHandle[]; corners: CornerHandle[] } {
  const handles = routeHandles(route, ends);
  const isUnderGrip = (point: Point) =>
    grip !== null && Math.hypot(point.x - grip.x, point.y - grip.y) * zoom < gripReach;
  return {
    segments: handles.segments.filter(
      (handle) => handle.length * zoom >= shortestHandledSegment && !isUnderGrip(handle.center),
    ),
    corners: handles.corners.filter((corner) => !isUnderGrip(corner.point)),
  };
}

/**
 * Moves one segment of a route. A vertical run moves to `x`, an inner horizontal run to `y`; an
 * end run cannot leave its column row, so dragging it adds a step just past the table that
 * moves the line to `y` from there.
 */
export function routeWithSegmentMoved(
  route: ManualRoute,
  segment: RouteSegment,
  target: Point,
  ends: RouteEnds,
): ManualRoute {
  const verticalXs = [...route.verticalXs];
  const horizontalYs = [...route.horizontalYs];
  const fromStepX = ends.fromEnd.x + outwardDirection(ends.fromEnd.side) * lineStub;
  const toStepX = ends.toEnd.x + outwardDirection(ends.toEnd.side) * lineStub;
  if (segment.kind === "vertical") {
    verticalXs[segment.index] = target.x;
  } else if (segment.kind === "horizontal") {
    horizontalYs[segment.index] = target.y;
  } else if (verticalXs.length === 0) {
    // A straight line: step out at both ends and run across at `y`.
    return { ...route, verticalXs: [fromStepX, toStepX], horizontalYs: [target.y] };
  } else if (segment.kind === "fromEnd") {
    verticalXs.unshift(fromStepX);
    horizontalYs.unshift(target.y);
  } else {
    verticalXs.push(toStepX);
    horizontalYs.push(target.y);
  }
  return { ...route, verticalXs, horizontalYs };
}

/** Moves a corner: its vertical run to the point's x, its horizontal run to the point's y. */
export function routeWithCornerMoved(
  route: ManualRoute,
  corner: CornerHandle,
  target: Point,
  ends: RouteEnds,
): ManualRoute {
  const movedVertically = routeWithSegmentMoved(
    route,
    { kind: "vertical", index: corner.verticalIndex },
    target,
    ends,
  );
  return routeWithSegmentMoved(movedVertically, corner.horizontalSegment, target, ends);
}

/** Corners of a route after merging, not counting where it leaves and enters the tables. */
export function cornerCount(route: ManualRoute, ends: RouteEnds): number {
  return Math.max(0, simplifiedPoints(manualRoutePoints(route, ends)).length - 2);
}

function crossingCount(points: Point[], obstacles: Rectangle[]): number {
  let crossings = 0;
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    if (start && end) {
      crossings += obstacles.filter((obstacle) =>
        segmentCrossesRectangle(start, end, obstacle),
      ).length;
    }
  }
  return crossings;
}

function pathLength(points: Point[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    if (start && end) {
      length += Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
    }
  }
  return length;
}

function middleOf(points: Point[]): Point {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
}

/**
 * Tidy line: of the routes with no, one or two vertical runs (through the user's own runs, just
 * past each table, halfway, or round above or below both tables), the one that crosses the
 * fewest tables, then has the fewest corners, then stays closest to the user's line, then is
 * shortest.
 */
export function tidiedRoute(
  route: ManualRoute,
  fromTable: RouteTable,
  fromY: number,
  toTable: RouteTable,
  toY: number,
  obstacles: Rectangle[],
  tableHeights: { from: number; to: number },
): ManualRoute {
  const currentEnds = routeEnds(fromTable, fromY, toTable, toY, route);
  const currentMiddle = middleOf(manualRoutePoints(route, currentEnds));
  const top = Math.min(fromTable.y, toTable.y) - 30;
  const bottom = Math.max(fromTable.y + tableHeights.from, toTable.y + tableHeights.to) + 30;
  const sides: Side[] = ["left", "right"];
  const candidates: ManualRoute[] = [];
  for (const fromSide of sides) {
    for (const toSide of sides) {
      const ends = routeEnds(fromTable, fromY, toTable, toY, { fromSide, toSide });
      const fromStepX = ends.fromEnd.x + outwardDirection(fromSide) * lineStub;
      const toStepX = ends.toEnd.x + outwardDirection(toSide) * lineStub;
      const halfwayX = (ends.fromEnd.x + ends.toEnd.x) / 2;
      const runXs = [...new Set([...route.verticalXs, fromStepX, toStepX, halfwayX])];
      const crossingYs = [...new Set([...route.horizontalYs, top, bottom])];
      candidates.push({ fromSide, toSide, verticalXs: [], horizontalYs: [] });
      for (const runX of runXs) {
        candidates.push({ fromSide, toSide, verticalXs: [runX], horizontalYs: [] });
      }
      for (const firstX of [fromStepX, ...route.verticalXs]) {
        for (const secondX of [toStepX, ...route.verticalXs]) {
          for (const crossingY of crossingYs) {
            candidates.push({
              fromSide,
              toSide,
              verticalXs: [firstX, secondX],
              horizontalYs: [crossingY],
            });
          }
        }
      }
    }
  }
  const scored = candidates.flatMap((candidate) => {
    const ends = routeEnds(fromTable, fromY, toTable, toY, candidate);
    const points = simplifiedPoints(manualRoutePoints(candidate, ends));
    // Every segment runs straight across or down, and the line leaves and enters sideways,
    // away from each table.
    const first = points[0];
    const second = points[1];
    const last = points.at(-1);
    const beforeLast = points.at(-2);
    const isRightAngled = points.every((point, index) => {
      const previous = points[index - 1];
      return (
        !previous || Math.abs(previous.x - point.x) < 0.5 || Math.abs(previous.y - point.y) < 0.5
      );
    });
    if (
      !isRightAngled ||
      !first ||
      !second ||
      !last ||
      !beforeLast ||
      Math.abs(first.y - second.y) > 0.5 ||
      Math.abs(last.y - beforeLast.y) > 0.5 ||
      Math.sign(second.x - first.x) !== outwardDirection(candidate.fromSide) ||
      Math.sign(beforeLast.x - last.x) !== outwardDirection(candidate.toSide)
    ) {
      return [];
    }
    const middle = middleOf(points);
    const distance = Math.abs(middle.x - currentMiddle.x) + Math.abs(middle.y - currentMiddle.y);
    const cost =
      crossingCount(points, obstacles) * 1_000_000 +
      (points.length - 2) * 10_000 +
      distance * 2 +
      pathLength(points);
    return [{ candidate, ends, cost }];
  });
  const best = scored.reduce<(typeof scored)[number] | undefined>(
    (winner, entry) => (!winner || entry.cost < winner.cost ? entry : winner),
    undefined,
  );
  return best ? normalizedRoute(best.candidate, best.ends) : route;
}
