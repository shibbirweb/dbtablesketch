// The route of a relationship line (RL-09, 11-ui-architecture.md, Interaction rules): right
// angles with rounded corners, recomputed from where the two tables are now, so a line follows a
// table live while it is dragged. No route points are stored; a line the user dragged has a bend
// point (`layout.relationships[id].bend`, an offset from the automatic route's middle) and the
// route goes through it, leaving each table from the side facing it. A line shaped by hand
// (RL-12, `layout.relationships[id].route`) is drawn through its stored runs instead, by the
// rules both canvases share (`canvas-ui/manual-route.ts`). Rewritten from the design preview's
// routing for boxes the canvas measures itself.
import type { RelationshipRoute as StoredRoute } from "@dbtablesketch/core-protocol";

import {
  manualRoutePath,
  tidiedRoute,
  type ManualRoute,
} from "#lib/features/canvas-ui/manual-route.ts";

export type Point = { x: number; y: number };
export type Side = "left" | "right";
export type LineEnd = Point & { side: Side };
export type Box = { left: number; right: number; top: number; bottom: number };
export type BendOffset = { dx: number; dy: number };

/** One end of a line: its table's box and the height of the row (or header) it attaches to. */
export type RouteEnd = { box: Box; rowY: number };

export type RelationshipRoute = {
  /** The SVG path, corners rounded. */
  path: string;
  /** The right-angle corner points, for hit tests and keeping the popup off the line. */
  points: Point[];
  /** Where the line meets the foreign key side (`from`) and the referenced side (`to`). */
  fromEnd: LineEnd;
  toEnd: LineEnd;
  /** The bend point: where the grip sits and the popup is placed beside. */
  middle: Point;
  /** The automatic route's middle, which a bend is measured from. */
  automaticMiddle: Point;
};

/** How far a line runs straight out of a table before it may turn. */
const lineStub = 20;
const cornerRadius = 10;
/** How far right of its table a self-reference turns. */
const selfReferenceReach = 32;

function edgeX(box: Box, side: Side): number {
  return side === "right" ? box.right : box.left;
}

function outward(side: Side): 1 | -1 {
  return side === "right" ? 1 : -1;
}

function isSame(first: number, second: number): boolean {
  return Math.abs(first - second) < 0.5;
}

/** Drops repeated points and points in the middle of a straight run. */
function simplifiedPoints(points: Point[]): Point[] {
  const withoutRepeats = points.filter((point, position) => {
    const previous = points[position - 1];
    return !previous || !isSame(point.x, previous.x) || !isSame(point.y, previous.y);
  });
  const simplified: Point[] = [];
  for (const point of withoutRepeats) {
    const previous = simplified.at(-1);
    const beforePrevious = simplified.at(-2);
    const isStraightRun =
      previous !== undefined &&
      beforePrevious !== undefined &&
      ((isSame(beforePrevious.x, previous.x) && isSame(previous.x, point.x)) ||
        (isSame(beforePrevious.y, previous.y) && isSame(previous.y, point.y)));
    if (isStraightRun) {
      simplified.pop();
    }
    simplified.push(point);
  }
  return simplified;
}

/** An SVG path through right-angle points, each corner rounded to fit its two segments. */
export function roundedPath(points: Point[]): string {
  const [first, ...rest] = points;
  if (!first) {
    return "";
  }
  const commands = [`M${first.x} ${first.y}`];
  for (let position = 0; position < rest.length; position++) {
    const corner = rest[position]!;
    const previous = points[position]!;
    const next = rest[position + 1];
    if (!next) {
      commands.push(`L${corner.x} ${corner.y}`);
      continue;
    }
    const incomingLength = Math.hypot(corner.x - previous.x, corner.y - previous.y);
    const outgoingLength = Math.hypot(next.x - corner.x, next.y - corner.y);
    const radius = Math.min(cornerRadius, incomingLength / 2, outgoingLength / 2);
    const incomingX = Math.sign(corner.x - previous.x);
    const incomingY = Math.sign(corner.y - previous.y);
    const outgoingX = Math.sign(next.x - corner.x);
    const outgoingY = Math.sign(next.y - corner.y);
    commands.push(
      `L${corner.x - incomingX * radius} ${corner.y - incomingY * radius}`,
      `Q${corner.x} ${corner.y} ${corner.x + outgoingX * radius} ${corner.y + outgoingY * radius}`,
    );
  }
  return commands.join(" ");
}

/** Whether an axis-aligned segment passes through a box's inside (touching an edge is fine). */
function crossesBox(start: Point, end: Point, box: Box): boolean {
  const inset = 2;
  return (
    Math.min(start.x, end.x) < box.right - inset &&
    Math.max(start.x, end.x) > box.left + inset &&
    Math.min(start.y, end.y) < box.bottom - inset &&
    Math.max(start.y, end.y) > box.top + inset
  );
}

function isOnSegment(point: Point, start: Point, end: Point): boolean {
  return (
    point.x >= Math.min(start.x, end.x) - 0.5 &&
    point.x <= Math.max(start.x, end.x) + 0.5 &&
    point.y >= Math.min(start.y, end.y) - 0.5 &&
    point.y <= Math.max(start.y, end.y) + 0.5
  );
}

type Candidate = { points: Point[]; fromEnd: LineEnd; toEnd: LineEnd; middle: Point };

/** The right-angle points from one table side to another, through the bend point. */
function routeThrough(
  from: RouteEnd,
  fromSide: Side,
  to: RouteEnd,
  toSide: Side,
  bendPoint: Point,
  isBent: boolean,
): Candidate {
  const fromEnd: LineEnd = { x: edgeX(from.box, fromSide), y: from.rowY, side: fromSide };
  const toEnd: LineEnd = { x: edgeX(to.box, toSide), y: to.rowY, side: toSide };
  // The vertical runs: through the bend point where each side allows, else just past the stub.
  const fromRunX =
    outward(fromSide) > 0
      ? Math.max(bendPoint.x, fromEnd.x + lineStub)
      : Math.min(bendPoint.x, fromEnd.x - lineStub);
  let toRunX =
    outward(toSide) > 0
      ? Math.max(bendPoint.x, toEnd.x + lineStub)
      : Math.min(bendPoint.x, toEnd.x - lineStub);
  const isAboveOrBelowBothRows =
    bendPoint.y < Math.min(from.rowY, to.rowY) - 1 ||
    bendPoint.y > Math.max(from.rowY, to.rowY) + 1;
  if (isBent && isAboveOrBelowBothRows && isSame(fromRunX, toRunX)) {
    // Go round: down (or up) at the bend point, across, and back on the target's side.
    toRunX = toEnd.x + outward(toSide) * lineStub;
  }
  const points = simplifiedPoints([
    fromEnd,
    { x: fromRunX, y: from.rowY },
    { x: fromRunX, y: bendPoint.y },
    { x: toRunX, y: bendPoint.y },
    { x: toRunX, y: to.rowY },
    toEnd,
  ]);
  return { points, fromEnd, toEnd, middle: { x: fromRunX, y: bendPoint.y } };
}

/** Lower is better: crossing a table costs more than any length or turn. */
function routeCost(candidate: Candidate, obstacles: Box[]): number {
  let crossings = 0;
  let length = 0;
  for (let position = 1; position < candidate.points.length; position++) {
    const start = candidate.points[position - 1]!;
    const end = candidate.points[position]!;
    length += Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
    crossings += obstacles.filter((obstacle) => crossesBox(start, end, obstacle)).length;
  }
  return crossings * 100_000 + length + candidate.points.length * 20;
}

const sides: Side[] = ["left", "right"];

/**
 * The line from the foreign key's row to the referenced row. Without a bend it leaves the facing
 * sides and turns once in the middle (a self-reference leaves and enters on the right). With a
 * bend, of the four ways to leave the two tables it takes one that passes through the point and
 * crosses the fewest of the two tables, then the shortest; a point above or below both rows
 * makes the line go round there.
 */
export function relationshipRoute(
  from: RouteEnd,
  to: RouteEnd,
  isSelfReference: boolean,
  bend: BendOffset | null,
  /** The tables a bent route keeps clear of; by default the line's own two tables. */
  obstacles: Box[] = [],
): RelationshipRoute {
  const fromCenter = (from.box.left + from.box.right) / 2;
  const isTargetToTheRight = to.box.left > fromCenter;
  const automaticFromSide: Side = isSelfReference || isTargetToTheRight ? "right" : "left";
  const automaticToSide: Side = isSelfReference || !isTargetToTheRight ? "right" : "left";
  const automaticFromX = edgeX(from.box, automaticFromSide);
  const automaticToX = edgeX(to.box, automaticToSide);
  const automaticMiddle = {
    x: isSelfReference ? automaticFromX + selfReferenceReach : (automaticFromX + automaticToX) / 2,
    y: (from.rowY + to.rowY) / 2,
  };

  let route: Candidate;
  if (!bend) {
    route = routeThrough(from, automaticFromSide, to, automaticToSide, automaticMiddle, false);
  } else {
    const bendPoint = { x: automaticMiddle.x + bend.dx, y: automaticMiddle.y + bend.dy };
    const candidates = sides.flatMap((fromSide) =>
      sides.map((toSide) => routeThrough(from, fromSide, to, toSide, bendPoint, true)),
    );
    const passesThroughPoint = (candidate: Candidate) =>
      candidate.points.some((start, position) => {
        const end = candidate.points[position + 1];
        return end !== undefined && isOnSegment(bendPoint, start, end);
      });
    const throughPoint = candidates.filter(passesThroughPoint);
    const pool = throughPoint.length > 0 ? throughPoint : candidates;
    const clearOf =
      obstacles.length > 0 ? obstacles : isSelfReference ? [from.box] : [from.box, to.box];
    route = pool.reduce((best, candidate) =>
      routeCost(candidate, clearOf) < routeCost(best, clearOf) ? candidate : best,
    );
    route = { ...route, middle: bendPoint };
  }
  return {
    path: roundedPath(route.points),
    points: route.points,
    fromEnd: route.fromEnd,
    toEnd: route.toEnd,
    middle: route.middle,
    automaticMiddle,
  };
}

/** A table's box as the shared route rules take it: its corner and width. */
function tableOf(box: Box) {
  return { x: box.left, y: box.top, width: box.right - box.left };
}

/** A stored hand-shaped route (snake case, as in the file) in the shared rules' shape. */
export function manualRouteOf(route: StoredRoute): ManualRoute {
  return {
    fromSide: route.from_side,
    toSide: route.to_side,
    verticalXs: route.vertical_xs,
    horizontalYs: route.horizontal_ys,
  };
}

/** A hand-shaped route in the file's shape (snake case), for the core's `layout.route`. */
export function storedRouteOf(route: ManualRoute): StoredRoute {
  return {
    from_side: route.fromSide,
    to_side: route.toSide,
    vertical_xs: [...route.verticalXs],
    horizontal_ys: [...route.horizontalYs],
  };
}

/**
 * The line shaped by hand (RL-12): through the stored vertical and horizontal runs, its first
 * and last runs on the two rows wherever the tables are now, as the design preview draws it.
 */
export function manualRelationshipRoute(
  from: RouteEnd,
  to: RouteEnd,
  isSelfReference: boolean,
  route: ManualRoute,
): RelationshipRoute {
  const line = manualRoutePath(tableOf(from.box), from.rowY, tableOf(to.box), to.rowY, route);
  return {
    path: line.path,
    points: line.points,
    fromEnd: line.manyEnd,
    toEnd: line.oneEnd,
    middle: line.middle,
    automaticMiddle: relationshipRoute(from, to, isSelfReference, null).automaticMiddle,
  };
}

/**
 * Tidy line (RL-12.5): the hand-shaped line redrawn with the fewest corners that cross no table,
 * near where it was, by the design preview's rules (`tidiedRoute`), avoiding every table box.
 */
export function tidiedRelationshipRoute(
  from: RouteEnd,
  to: RouteEnd,
  route: ManualRoute,
  tableBoxes: Box[],
): ManualRoute {
  return tidiedRoute(
    route,
    tableOf(from.box),
    from.rowY,
    tableOf(to.box),
    to.rowY,
    tableBoxes.map((box) => ({
      x: box.left,
      y: box.top,
      width: box.right - box.left,
      height: box.bottom - box.top,
    })),
    { from: from.box.bottom - from.box.top, to: to.box.bottom - to.box.top },
  );
}
