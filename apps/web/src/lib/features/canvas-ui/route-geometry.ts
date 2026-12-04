// The geometry of right-angle relationship lines, shared by both canvases' routes (the design
// preview's automatic and hand-shaped lines, and the real canvas's hand-shaped lines, RL-12):
// points, table sides, simplifying a polyline, rounding its corners and testing it against a
// table's rectangle.

export type Rectangle = { x: number; y: number; width: number; height: number };

/** A table as a line's route reads it: its top left corner and its width, in canvas units. */
export type RouteTable = { x: number; y: number; width: number };

export type Point = { x: number; y: number };
export type Side = "left" | "right";
export type LineEnd = Point & { side: Side };

export type RelationshipPath = {
  path: string;
  /** Where the line meets the many side (the foreign key) and the one side. */
  manyEnd: LineEnd;
  oneEnd: LineEnd;
  /** The bend point: where the grip sits, and the point the route goes through. */
  middle: Point;
  /** The right-angle corner points of the route, for keeping popups off the line. */
  points: Point[];
};

/** How far a line runs straight out of a table before it may turn. */
export const lineStub = 20;
const cornerRadius = 10;

export function tableEdgeX(table: RouteTable, side: Side): number {
  return side === "right" ? table.x + table.width : table.x;
}

export function outwardDirection(side: Side): 1 | -1 {
  return side === "right" ? 1 : -1;
}

/** Drops repeated points and points in the middle of a straight run (or of a back-and-forth). */
export function simplifiedPoints(points: Point[]): Point[] {
  const withoutRepeats = points.filter(
    (point, index) =>
      index === 0 ||
      Math.abs(point.x - (points[index - 1]?.x ?? 0)) > 0.5 ||
      Math.abs(point.y - (points[index - 1]?.y ?? 0)) > 0.5,
  );
  const simplified: Point[] = [];
  for (const point of withoutRepeats) {
    const previous = simplified.at(-1);
    const beforePrevious = simplified.at(-2);
    const isStraightRun =
      previous &&
      beforePrevious &&
      ((Math.abs(beforePrevious.x - previous.x) < 0.5 && Math.abs(previous.x - point.x) < 0.5) ||
        (Math.abs(beforePrevious.y - previous.y) < 0.5 && Math.abs(previous.y - point.y) < 0.5));
    if (isStraightRun) {
      simplified.pop();
    }
    simplified.push(point);
  }
  return simplified;
}

/** An SVG path through right-angle points, each corner rounded to fit its two segments. */
export function roundedPolyline(points: Point[]): string {
  const [first, ...rest] = points;
  if (!first) {
    return "";
  }
  const commands = [`M${first.x} ${first.y}`];
  for (let index = 0; index < rest.length; index += 1) {
    const corner = rest[index];
    const previous = points[index];
    const next = rest[index + 1];
    if (!corner || !previous) {
      continue;
    }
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

/** Whether an axis-aligned segment passes through a rectangle's inside (touching an edge is fine). */
export function segmentCrossesRectangle(start: Point, end: Point, rectangle: Rectangle): boolean {
  const inset = 2;
  const left = rectangle.x + inset;
  const right = rectangle.x + rectangle.width - inset;
  const top = rectangle.y + inset;
  const bottom = rectangle.y + rectangle.height - inset;
  const segmentLeft = Math.min(start.x, end.x);
  const segmentRight = Math.max(start.x, end.x);
  const segmentTop = Math.min(start.y, end.y);
  const segmentBottom = Math.max(start.y, end.y);
  return segmentLeft < right && segmentRight > left && segmentTop < bottom && segmentBottom > top;
}
