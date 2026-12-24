// Sizes of a table node on the canvas and where its column rows sit, shared by the node and the
// relationship lines so the lines meet the rows exactly.
import {
  columnRowHeight,
  commentLineHeight,
  groupHeaderHeight,
  groupPadding,
  tableHeaderHeight,
} from "#lib/features/canvas-ui/table-geometry.ts";
import {
  tableContentWidth as sharedContentWidth,
  tableMinimumWidthFor as sharedMinimumWidthFor,
} from "#lib/features/canvas-ui/table-card/table-width.ts";
import type { SampleTable } from "#lib/features/design-preview/sample-schema.ts";
import {
  lineStub,
  outwardDirection,
  type LineEnd,
  type Point,
  type Rectangle,
  type RelationshipPath,
  roundedPolyline,
  segmentCrossesRectangle,
  type Side,
  simplifiedPoints,
  tableEdgeX,
} from "#lib/features/canvas-ui/route-geometry.ts";

export { columnRowHeight, commentLineHeight, tableHeaderHeight };
export { tableMinimumWidth } from "#lib/features/canvas-ui/table-card/table-width.ts";
export {
  crowsFootPath,
  oneMarkPath,
  optionalMarkCenter,
} from "#lib/features/canvas-ui/relationship-ends.ts";

export { groupHeaderHeight, groupPadding };
export {
  lineStub,
  outwardDirection,
  roundedPolyline,
  segmentCrossesRectangle,
  simplifiedPoints,
  tableEdgeX,
};
export type { LineEnd, Point, Rectangle, RelationshipPath, Side };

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

/**
 * A sample table's columns as the shared width rules read them, with `unsigned` after a MySQL
 * number type as the card writes it (an enum counts its type name only) and the AI, `=`
 * and CK badges.
 */
function widthTable(table: SampleTable, isMysql = false, schemaName: string | null = null) {
  return {
    name: table.name,
    schemaName,
    comment: table.comment ?? "",
    columns: table.columns.map((column) => ({
      name: column.name,
      type:
        isMysql && column.isUnsigned && column.enumValues === undefined
          ? `${column.type} unsigned`
          : column.type,
      isNullable: column.isNullable,
      comment: column.comment ?? "",
      isAutoIncrement: column.isAutoIncrement ?? false,
      hasDefault: Boolean(column.defaultValue),
      hasCheck: Boolean(column.checks?.length),
    })),
  };
}

/** The narrowest width that still shows the table's whole name in its header. */
export function tableMinimumWidthFor(table: SampleTable): number {
  return sharedMinimumWidthFor(widthTable(table));
}

/** The width that fits the name with its schema and every column's name and type on one line. */
export function tableContentWidth(
  table: SampleTable,
  isMysql = false,
  schemaName: string | null = null,
): number {
  return sharedContentWidth(widthTable(table, isMysql, schemaName));
}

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

/** A bend point as an offset from the automatic route's middle (RL-09.2). */
export type BendOffset = { x: number; y: number };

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
