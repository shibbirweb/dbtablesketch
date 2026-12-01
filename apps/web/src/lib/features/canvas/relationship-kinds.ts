// Relationship kinds as the popup offers them (RL-02, RL-03): read from the two ends as they are
// shown, left and right. `N:1` makes the left end the many side (the foreign key), `1:N` the
// right end, and `1:1` keeps the foreign key where it is. A one-to-many is stored as many-to-one
// with the ends swapped (06-data-model.md, canonical direction), so choosing a kind may swap the
// stored ends; it is one batch, so one undo step. New links follow the drawing rule: when one
// end is a primary key, the other end holds the foreign key; otherwise the column dragged from.
import type { Id, Operation, Relationship, RelationshipKind } from "@dbtablesketch/core-protocol";

export type Cardinality = "1:1" | "1:N" | "N:1";
export const cardinalities: Cardinality[] = ["1:1", "1:N", "N:1"];

/** Which stored end is shown on the left of the popup. */
export type LeftEnd = "from" | "to";

type KindFields = Pick<Relationship, "id" | "kind">;

export function cardinalityOf(relationship: KindFields, leftEnd: LeftEnd): Cardinality {
  if (relationship.kind === "one_to_one") {
    return "1:1";
  }
  return leftEnd === "from" ? "N:1" : "1:N";
}

/** The operations that give the relationship this kind, read from the shown ends. */
export function cardinalityOperations(
  relationship: KindFields,
  choice: Cardinality,
  leftEnd: LeftEnd,
): Operation[] {
  const kind: RelationshipKind = choice === "1:1" ? "one_to_one" : "many_to_one";
  const manyEnd: LeftEnd | null =
    choice === "N:1" ? leftEnd : choice === "1:N" ? (leftEnd === "from" ? "to" : "from") : null;
  const operations: Operation[] = [];
  if (manyEnd === "to") {
    operations.push({ op: "relationship.swap", id: relationship.id });
  }
  if (relationship.kind !== kind) {
    operations.push({ op: "relationship.update", id: relationship.id, set: { kind } });
  }
  return operations;
}

/** A column at one end of a link being drawn, with what the drawing rule needs to know. */
export type LinkEnd = {
  tableId: Id;
  columnId: Id;
  isPrimaryKey: boolean;
  isNullable: boolean;
};

/**
 * The new relationship for a drag from `source` to `target` (RL-01.1), or null for the same
 * column (RL-01.2). The foreign key end is optional when its column is nullable; a parent may
 * have no children.
 */
export function newRelationshipOperation(
  source: LinkEnd,
  target: LinkEnd,
  relationshipId: Id,
): Operation | null {
  if (source.tableId === target.tableId && source.columnId === target.columnId) {
    return null;
  }
  const isSourceTheReferencedSide = source.isPrimaryKey && !target.isPrimaryKey;
  const foreignKeyEnd = isSourceTheReferencedSide ? target : source;
  const referencedEnd = isSourceTheReferencedSide ? source : target;
  return {
    op: "relationship.add",
    relationship: {
      id: relationshipId,
      kind: "many_to_one",
      from: { table_id: foreignKeyEnd.tableId, column_ids: [foreignKeyEnd.columnId] },
      to: { table_id: referencedEnd.tableId, column_ids: [referencedEnd.columnId] },
      from_optional: foreignKeyEnd.isNullable,
      to_optional: true,
    },
  };
}

/** Whether two columns are linked already, in either direction. */
export function areLinked(
  relationships: Iterable<{ from: { column_id: Id }; to: { column_id: Id } }>,
  firstColumnId: Id,
  secondColumnId: Id,
): boolean {
  for (const relationship of relationships) {
    const ends = [relationship.from.column_id, relationship.to.column_id];
    if (ends.includes(firstColumnId) && ends.includes(secondColumnId)) {
      return true;
    }
  }
  return false;
}
