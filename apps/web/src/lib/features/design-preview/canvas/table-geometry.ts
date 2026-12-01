// Sizes of a table node on the canvas and where its column rows sit, shared by the node and the
// relationship lines so the lines meet the rows exactly.
import type { SampleTable } from "#lib/features/design-preview/sample-schema.ts";

export type Rectangle = { x: number; y: number; width: number; height: number };

export const groupPadding = 20;
export const groupHeaderHeight = 30;

/** A group's region: its tables' bounds plus padding and a header strip for its name. */
export function groupRegion(tables: SampleTable[], showsComments = false): Rectangle | undefined {
  if (tables.length === 0) {
    return undefined;
  }
  const left = Math.min(...tables.map((table) => table.x));
  const top = Math.min(...tables.map((table) => table.y));
  const right = Math.max(...tables.map((table) => table.x + table.width));
  const bottom = Math.max(...tables.map((table) => table.y + tableHeight(table, showsComments)));
  return {
    x: left - groupPadding,
    y: top - groupPadding - groupHeaderHeight,
    width: right - left + groupPadding * 2,
    height: bottom - top + groupPadding * 2 + groupHeaderHeight,
  };
}

export const tableHeaderHeight = 34;

/** The width of one character of the canvas's 12px monospace text. */
const characterWidth = 7.25;
/** The narrowest a table can be made, whatever its name. */
export const tableMinimumWidth = 120;

/** The narrowest width that still shows the table's whole name in its header. */
export function tableMinimumWidthFor(table: SampleTable): number {
  const headerPadding = 24;
  const commentIconWidth = table.comment ? 20 : 0;
  return Math.max(
    tableMinimumWidth,
    Math.ceil(headerPadding + table.name.length * characterWidth + commentIconWidth),
  );
}

/** The width that fits the name and every column's name and type on one line. */
export function tableContentWidth(table: SampleTable): number {
  const rowPadding = 24;
  const keyIconAndGap = 22;
  const gapBeforeType = 16;
  const widestRow = Math.max(
    0,
    ...table.columns.map(
      (column) =>
        rowPadding +
        keyIconAndGap +
        column.name.length * characterWidth +
        (column.comment ? 20 : 0) +
        gapBeforeType +
        (column.type.length + (column.isNullable ? 1 : 0)) * characterWidth,
    ),
  );
  return Math.ceil(Math.max(tableMinimumWidthFor(table), widestRow) / 4) * 4;
}
export const columnRowHeight = 26;

/** One line of comment text under a header or a row when comments are shown (CO-12.3). */
export const commentLineHeight = 18;

/** The header, plus the table comment's line when comments are shown. */
export function tableHeaderBlockHeight(table: SampleTable, showsComments = false): number {
  return tableHeaderHeight + (showsComments && table.comment ? commentLineHeight : 0);
}

/** A column's row, plus its comment's line when comments are shown. */
export function columnBlockHeight(
  column: SampleTable["columns"][number],
  showsComments = false,
): number {
  return columnRowHeight + (showsComments && column.comment ? commentLineHeight : 0);
}

export function tableHeight(table: SampleTable, showsComments = false): number {
  if (table.isCollapsed) {
    // A collapsed table is its header alone (feature 24).
    return tableHeaderHeight;
  }
  return (
    tableHeaderBlockHeight(table, showsComments) +
    table.columns.reduce((total, column) => total + columnBlockHeight(column, showsComments), 0)
  );
}

/** The vertical middle of a column's row (not its comment line), in canvas coordinates. */
export function columnRowMiddle(
  table: SampleTable,
  columnId: string,
  showsComments = false,
): number {
  if (table.isCollapsed) {
    // Lines to a collapsed table meet its header.
    return table.y + tableHeaderHeight / 2;
  }
  let top = table.y + tableHeaderBlockHeight(table, showsComments);
  for (const column of table.columns) {
    if (column.id === columnId) {
      return top + columnRowHeight / 2;
    }
    top += columnBlockHeight(column, showsComments);
  }
  return table.y + tableHeaderBlockHeight(table, showsComments) + columnRowHeight / 2;
}

export type Point = { x: number; y: number };
export type Side = "left" | "right";
export type LineEnd = Point & { side: Side };
/** A bend point as an offset from the automatic route's middle (RL-09.2). */
export type BendOffset = { x: number; y: number };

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

export function tableEdgeX(table: SampleTable, side: Side): number {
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

/** Whether a point lies on an axis-aligned segment (within half a unit). */
function isPointOnSegment(point: Point, start: Point, end: Point): boolean {
  return (
    point.x >= Math.min(start.x, end.x) - 0.5 &&
    point.x <= Math.max(start.x, end.x) + 0.5 &&
    point.y >= Math.min(start.y, end.y) - 0.5 &&
    point.y <= Math.max(start.y, end.y) + 0.5
  );
}

type Route = { points: Point[]; fromEnd: LineEnd; toEnd: LineEnd; bendPoint: Point };

/** The right-angle points from one table side to another, through the bend point. */
function routeThrough(
  fromTable: SampleTable,
  fromY: number,
  fromSide: Side,
  toTable: SampleTable,
  toY: number,
  toSide: Side,
  bendPoint: Point,
  isBent: boolean,
): Route {
  const fromEnd: LineEnd = { x: tableEdgeX(fromTable, fromSide), y: fromY, side: fromSide };
  const toEnd: LineEnd = { x: tableEdgeX(toTable, toSide), y: toY, side: toSide };
  // The vertical runs: through the bend point where each side allows, else just past the stub.
  const fromDirection = outwardDirection(fromSide);
  const toDirection = outwardDirection(toSide);
  const fromRunX =
    fromDirection > 0
      ? Math.max(bendPoint.x, fromEnd.x + lineStub)
      : Math.min(bendPoint.x, fromEnd.x - lineStub);
  let toRunX =
    toDirection > 0
      ? Math.max(bendPoint.x, toEnd.x + lineStub)
      : Math.min(bendPoint.x, toEnd.x - lineStub);
  const isAboveOrBelowBothRows =
    bendPoint.y < Math.min(fromY, toY) - 1 || bendPoint.y > Math.max(fromY, toY) + 1;
  if (isBent && isAboveOrBelowBothRows && Math.abs(fromRunX - toRunX) < 0.5) {
    // Go round: down (or up) at the bend point, across, and back on the target's side.
    toRunX = toEnd.x + toDirection * lineStub;
  }
  const points = simplifiedPoints([
    fromEnd,
    { x: fromRunX, y: fromY },
    { x: fromRunX, y: bendPoint.y },
    { x: toRunX, y: bendPoint.y },
    { x: toRunX, y: toY },
    toEnd,
  ]);
  return { points, fromEnd, toEnd, bendPoint: { x: fromRunX, y: bendPoint.y } };
}

/** Lower is better: crossing a table costs far more than any length or extra turn. */
function routeCost(route: Route, obstacles: Rectangle[]): number {
  let crossings = 0;
  let length = 0;
  for (let index = 1; index < route.points.length; index += 1) {
    const start = route.points[index - 1];
    const end = route.points[index];
    if (!start || !end) {
      continue;
    }
    length += Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
    crossings += obstacles.filter((obstacle) =>
      segmentCrossesRectangle(start, end, obstacle),
    ).length;
  }
  return crossings * 100_000 + length + route.points.length * 20;
}

const sides: Side[] = ["left", "right"];

/**
 * The line between a foreign key's row and the referenced row, at right angles with rounded
 * corners (RL-09.1). Without a bend it leaves the facing sides and turns once in the middle.
 * With a bend (RL-09.2) the route goes through the bend point; of the four ways to leave the two
 * tables (left or right side each), it takes the one that crosses the fewest tables in
 * `obstacles`, then the shortest. A point above or below both rows makes the line go round there.
 */
export function relationshipPath(
  fromTable: SampleTable,
  fromColumnId: string,
  toTable: SampleTable,
  toColumnId: string,
  bend?: BendOffset,
  obstacles: Rectangle[] = [],
  showsComments = false,
): RelationshipPath {
  const fromY = columnRowMiddle(fromTable, fromColumnId, showsComments);
  const toY = columnRowMiddle(toTable, toColumnId, showsComments);
  const isSelfReference = fromTable.id === toTable.id;

  // The automatic route and its middle point, which a bend is measured from.
  const isTargetToTheRight = toTable.x > fromTable.x + fromTable.width / 2;
  const automaticFromSide: Side = isSelfReference || isTargetToTheRight ? "right" : "left";
  const automaticToSide: Side = isSelfReference || !isTargetToTheRight ? "right" : "left";
  const automaticFromX = tableEdgeX(fromTable, automaticFromSide);
  const automaticToX = tableEdgeX(toTable, automaticToSide);
  const automaticMiddle = {
    x: isSelfReference ? automaticFromX + 32 : (automaticFromX + automaticToX) / 2,
    y: (fromY + toY) / 2,
  };

  let route: Route;
  if (!bend) {
    route = routeThrough(
      fromTable,
      fromY,
      automaticFromSide,
      toTable,
      toY,
      automaticToSide,
      automaticMiddle,
      false,
    );
  } else {
    const bendPoint = { x: automaticMiddle.x + bend.x, y: automaticMiddle.y + bend.y };
    const candidates = sides.flatMap((fromSide) =>
      sides.map((toSide) =>
        routeThrough(fromTable, fromY, fromSide, toTable, toY, toSide, bendPoint, true),
      ),
    );
    // Routes that really pass through the point come first; then the fewest crossings.
    const passesThroughPoint = (candidate: Route) =>
      candidate.points.some((start, index) => {
        const end = candidate.points[index + 1];
        return end !== undefined && isPointOnSegment(bendPoint, start, end);
      });
    const throughPoint = candidates.filter(passesThroughPoint);
    const pool = throughPoint.length > 0 ? throughPoint : candidates;
    route = pool.reduce((best, candidate) =>
      routeCost(candidate, obstacles) < routeCost(best, obstacles) ? candidate : best,
    );
    route = { ...route, bendPoint };
  }

  return {
    path: roundedPolyline(route.points),
    points: route.points,
    manyEnd: route.fromEnd,
    oneEnd: route.toEnd,
    middle: route.bendPoint,
  };
}

/** Crow's foot ("many") at a table edge, opening into the table. */
export function crowsFootPath(end: { x: number; y: number; side: "left" | "right" }): string {
  const outward = end.side === "right" ? 1 : -1;
  const tipX = end.x + 12 * outward;
  return `M${tipX} ${end.y} L${end.x} ${end.y - 6} M${tipX} ${end.y} L${end.x} ${end.y + 6} M${tipX} ${end.y} L${end.x} ${end.y}`;
}

/** A single bar ("one") just outside a table edge. */
export function oneMarkPath(end: { x: number; y: number; side: "left" | "right" }): string {
  const outward = end.side === "right" ? 1 : -1;
  const barX = end.x + 9 * outward;
  return `M${barX} ${end.y - 6} L${barX} ${end.y + 6}`;
}

/** Where the small circle of an optional end sits: just outside the end's mark (RL-10.2). */
export function optionalMarkCenter(end: { x: number; y: number; side: "left" | "right" }): {
  x: number;
  y: number;
} {
  return { x: end.x + 19 * (end.side === "right" ? 1 : -1), y: end.y };
}
