// How a relationship's ends are drawn (RL-10), shared by the design preview and the real canvas: the diagram's `relationship_style` picks labels
// (`1`, `0..1`, `0..*`, `1..*`) or crow's foot markers. Each side's optional flag shows at its
// own end, as the design preview draws it (owner decision 2026-12-01): a nullable foreign key
// (`from_optional`) makes the foreign key end `0..*` with the crow's foot circle there, and
// `to_optional` makes the referenced end `0..1` with its circle there.
import type { RelationshipKind } from "@dbtablesketch/core-protocol";

/** Where a line meets a table: the point on its edge and which side. */
export type LineEnd = { x: number; y: number; side: "left" | "right" };

export type EndMultiplicity = { isMany: boolean; isOptional: boolean };

export type RelationshipEnds = { from: EndMultiplicity; to: EndMultiplicity };

export function relationshipEnds(
  kind: RelationshipKind,
  isFromOptional: boolean,
  isToOptional: boolean,
): RelationshipEnds {
  return {
    from: { isMany: kind !== "one_to_one", isOptional: isFromOptional },
    to: { isMany: kind === "many_to_many", isOptional: isToOptional },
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

/** Crow's foot ("many") at a table edge, opening into the table, as the design preview draws it. */
export function crowsFootPath(end: LineEnd): string {
  const direction = end.side === "right" ? 1 : -1;
  const tipX = end.x + markReach * direction;
  return `M${tipX} ${end.y} L${end.x} ${end.y - 6} M${tipX} ${end.y} L${end.x} ${end.y + 6} M${tipX} ${end.y} L${end.x} ${end.y}`;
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
