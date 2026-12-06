// A relationship line in an exported image (EX-07, EX-08), routed by the canvas's own rules
// (`canvas/relationship-route.ts`, as `canvas/flow-elements.ts` and the relationship edge feed
// them) and drawn as `relationship-line.svelte` draws it unselected and not dimmed: the route at
// 70% of the muted text color, with its ends by the diagram's notation (crow's foot or bar marks
// with a circle on an optional end, or `1` and `0..*` labels). Its line label, if one is shown,
// is drawn on its own after the tables.
import type { Id, RelationshipRender, TableRender } from "@dbtablesketch/core-protocol";

import { columnRowMiddles } from "../../canvas/canvas-geometry.ts";
import {
  manualRelationshipRoute,
  manualRouteOf,
  relationshipRoute,
  type Box,
  type RouteEnd,
} from "../../canvas/relationship-route.ts";
import {
  crowsFootPath,
  endLabel,
  labelPosition,
  oneMarkPath,
  optionalMarkCenter,
  relationshipEnds,
} from "../relationship-ends.ts";
import { tableHeaderHeight } from "../table-geometry.ts";
import type { ImageColors } from "./image-colors.ts";
import { escapeXml, estimatedTextWidth, formatNumber, textSvg } from "./svg-text.ts";
import { tableImageHeight } from "./svg-tables.ts";

/** Relationship lines are drawn at 70% (`text-muted-foreground/70`). */
const lineOpacity = 0.7;
const lineWidth = 1.5;
const endLabelFontSize = 11;
const lineLabelFontSize = 10;
const lineLabelHeight = 18;

export function tableBoxOf(table: TableRender): Box {
  return {
    left: table.x,
    right: table.x + table.w,
    top: table.y,
    bottom: table.y + tableImageHeight(table),
  };
}

/** Where a line meets its table: the column's row middle, or the header's for a hidden column. */
function routeEndOf(table: TableRender, columnId: Id): RouteEnd {
  const box = tableBoxOf(table);
  const rowPosition = table.collapsed
    ? -1
    : table.columns.findIndex((column) => column.id === columnId);
  const rowMiddle =
    rowPosition >= 0 ? columnRowMiddles(table, false)[rowPosition]! : tableHeaderHeight / 2;
  return { box, rowY: box.top + rowMiddle };
}

/** A line label (RL-10.3) centred on the line's middle, as `line-label.svelte` draws it. */
function lineLabelSvg(text: string, x: number, y: number, colors: ImageColors): string {
  const width = estimatedTextWidth(text, lineLabelFontSize, "mono") + 10;
  return [
    `<rect x="${formatNumber(x - width / 2)}" y="${formatNumber(y - lineLabelHeight / 2)}" width="${formatNumber(width)}" height="${lineLabelHeight}" rx="4" fill="${colors.card}" stroke="${colors.border}"/>`,
    textSvg(text, x, y, {
      fill: colors.mutedForeground,
      size: lineLabelFontSize,
      anchor: "middle",
    }),
  ].join("");
}

type DrawnRoute = ReturnType<typeof relationshipRoute>;

/** The line's route by the canvas's rules, or null when a table of it is not drawn. */
function routeOf(
  relationship: RelationshipRender,
  tablesById: Map<Id, TableRender>,
): DrawnRoute | null {
  const fromTable = tablesById.get(relationship.from.table_id);
  const toTable = tablesById.get(relationship.to.table_id);
  if (!fromTable || !toTable) {
    return null;
  }
  const from = routeEndOf(fromTable, relationship.from.column_id);
  const to = routeEndOf(toTable, relationship.to.column_id);
  const isSelfReference = fromTable.id === toTable.id;
  // A bent line routes round every table, as on the canvas.
  const obstacles = relationship.bend ? [...tablesById.values()].map(tableBoxOf) : [];
  return relationship.route
    ? manualRelationshipRoute(from, to, isSelfReference, manualRouteOf(relationship.route))
    : relationshipRoute(from, to, isSelfReference, relationship.bend, obstacles);
}

/** The line's label (RL-10.3) on its middle, drawn after the tables as the canvas does. */
export function relationshipLabelSvg(
  relationship: RelationshipRender,
  tablesById: Map<Id, TableRender>,
  labelText: string,
  colors: ImageColors,
): string {
  const route = routeOf(relationship, tablesById);
  if (!route) {
    return "";
  }
  return `<g data-relationship-label="${escapeXml(relationship.id)}">${lineLabelSvg(labelText, route.middle.x, route.middle.y, colors)}</g>`;
}

export function relationshipSvg(
  relationship: RelationshipRender,
  tablesById: Map<Id, TableRender>,
  notation: "labels" | "crows_foot",
  colors: ImageColors,
): string {
  const route = routeOf(relationship, tablesById);
  if (!route) {
    return "";
  }
  const ends = relationshipEnds(
    relationship.relationship_kind,
    relationship.from_optional,
    relationship.to_optional,
  );
  const lineEnds = [
    { end: route.fromEnd, multiplicity: ends.from },
    { end: route.toEnd, multiplicity: ends.to },
  ];
  const stroke = `stroke="${colors.lineMuted}" stroke-opacity="${lineOpacity}" stroke-width="${lineWidth}"`;
  const parts = [`<path d="${route.path}" fill="none" ${stroke}/>`];
  if (notation === "labels") {
    for (const { end, multiplicity } of lineEnds) {
      const position = labelPosition(end);
      parts.push(
        `<text class="mono" x="${formatNumber(position.x)}" y="${formatNumber(position.y)}" text-anchor="${position.anchor}" font-size="${endLabelFontSize}" font-weight="600" fill="${colors.lineMuted}" fill-opacity="${lineOpacity}">${endLabel(multiplicity)}</text>`,
      );
    }
  } else {
    for (const { end, multiplicity } of lineEnds) {
      const markPath = multiplicity.isMany ? crowsFootPath(end) : oneMarkPath(end);
      parts.push(`<path d="${markPath}" fill="none" ${stroke}/>`);
    }
    for (const { end, multiplicity } of lineEnds) {
      if (multiplicity.isOptional) {
        const center = optionalMarkCenter(end);
        parts.push(
          `<circle cx="${formatNumber(center.x)}" cy="${formatNumber(center.y)}" r="3.5" fill="${colors.background}" ${stroke}/>`,
        );
      }
    }
  }
  return `<g data-relationship="${escapeXml(relationship.id)}">${parts.join("")}</g>`;
}
