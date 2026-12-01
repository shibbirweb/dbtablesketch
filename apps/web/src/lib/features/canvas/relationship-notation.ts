// How a relationship's ends are drawn (RL-10): the diagram's `relationship_style` picks labels
// (`1`, `0..1`, `0..*`, `1..*`) or crow's foot markers. Each end tells how many rows of its own
// table go with one row at the other end, so an optional side shows at the far end: a nullable
// foreign key (`from_optional`) makes the referenced end `0..1` (a circle and a bar), and a
// parent that may have no children (`to_optional`) makes the foreign key end `0..*` (a circle
// and a crow's foot).
import type { RelationshipKind } from "@dbtablesketch/core-protocol";

import type { LineEnd } from "./relationship-route.ts";

export type EndMultiplicity = { isMany: boolean; isOptional: boolean };

export type RelationshipEnds = { from: EndMultiplicity; to: EndMultiplicity };

export function relationshipEnds(
  kind: RelationshipKind,
  isFromOptional: boolean,
  isToOptional: boolean,
): RelationshipEnds {
  return {
    from: { isMany: kind !== "one_to_one", isOptional: isToOptional },
    to: { isMany: kind === "many_to_many", isOptional: isFromOptional },
  };
}

/** The label of one end: `1`, `0..1`, `1..*` or `0..*`. */
export function endLabel(end: EndMultiplicity): string {
  const lowest = end.isOptional ? "0" : "1";
  if (end.isMany) {
    return `${lowest}..*`;
  }
  return end.isOptional ? "0..1" : "1";
}

/** How far out of the table an end's marks reach, so labels and markers clear the line's turn. */
const markReach = 12;

/** Crow's foot ("many") at a table edge, opening into the table. */
export function crowsFootPath(end: LineEnd): string {
  const direction = end.side === "right" ? 1 : -1;
  const tipX = end.x + markReach * direction;
  return `M${tipX} ${end.y} L${end.x} ${end.y - 6} M${tipX} ${end.y} L${end.x} ${end.y + 6}`;
}

/** A single bar ("one") just outside a table edge. */
export function oneMarkPath(end: LineEnd): string {
  const barX = end.x + 9 * (end.side === "right" ? 1 : -1);
  return `M${barX} ${end.y - 6} L${barX} ${end.y + 6}`;
}

/** Where the small circle of an optional end sits: just outside the end's mark. */
export function optionalMarkCenter(end: LineEnd): { x: number; y: number } {
  return { x: end.x + 19 * (end.side === "right" ? 1 : -1), y: end.y };
}

/** Where an end's label sits: above the line, just outside the table. */
export function labelPosition(end: LineEnd): { x: number; y: number; anchor: "start" | "end" } {
  const direction = end.side === "right" ? 1 : -1;
  return { x: end.x + 4 * direction, y: end.y - 5, anchor: direction > 0 ? "start" : "end" };
}
