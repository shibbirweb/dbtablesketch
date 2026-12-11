// The links a column is an end of, for its `...` menu's "Edit link to <table.column>" (TH-04.1):
// the keyboard way to open an existing relationship, as the design preview's column menu has it
// (`design-preview/tables-panel/column-row-editor.svelte`, `attachedLinks`). With Show link
// details on (RL-08.2) each link is a pill under the column: its direction, the other end, the
// kind from this column's side, optional, and the on delete and on update actions.
import type {
  Column,
  Id,
  ReferentialAction,
  RelationshipKind,
  RelationshipRender,
  Table,
} from "@dbtablesketch/core-protocol";

import type { CoreSession } from "#lib/state/core-session.svelte.ts";

/** A link's kind as seen from one of its columns: "N:1" from the foreign key, "1:N" to it. */
export type LinkCardinality = "1:1" | "N:1" | "1:N" | "N:N";

/** One relationship of a column, with the column at its other end. */
export type ColumnLink = {
  relationshipId: Id;
  otherTableId: Id;
  otherColumnId: Id;
  /** Whether the line starts at this column (its foreign key side). */
  isFromThisColumn: boolean;
  kindFromThisSide: LinkCardinality;
  /** Whether this column is the link's optional foreign key. */
  isOptional: boolean;
};

/** A column's link as its menu and its link pill show it: "orders.user_id", N:1, optional. */
export type AttachedLink = {
  relationshipId: Id;
  otherLabel: string;
  isFromThisColumn: boolean;
  kindFromThisSide: LinkCardinality;
  isOptional: boolean;
  onDelete: ReferentialAction | null;
  onUpdate: ReferentialAction | null;
};

/**
 * The kind as seen from one end, the design preview's rule (`column-row-editor.svelte`): one to
 * one reads 1:1, the foreign key side N:1 and the other side 1:N. Many to many reads N:N from
 * both sides (the preview draws no such line).
 */
export function cardinalityFromSide(
  relationshipKind: RelationshipKind,
  isFromThisColumn: boolean,
): LinkCardinality {
  if (relationshipKind === "one_to_one") {
    return "1:1";
  }
  if (relationshipKind === "many_to_many") {
    return "N:N";
  }
  return isFromThisColumn ? "N:1" : "1:N";
}

/** The relationships `columnId` of `tableId` is an end of, in the diagram's order. */
export function linksOfColumn(
  relationships: readonly RelationshipRender[],
  tableId: Id,
  columnId: Id,
): ColumnLink[] {
  return relationships.flatMap((relationship) => {
    const { from, to } = relationship;
    const isFromThisColumn = from.table_id === tableId && from.column_id === columnId;
    const isToThisColumn = to.table_id === tableId && to.column_id === columnId;
    if (!isFromThisColumn && !isToThisColumn) {
      return [];
    }
    const otherEnd = isFromThisColumn ? to : from;
    return [
      {
        relationshipId: relationship.id,
        otherTableId: otherEnd.table_id,
        otherColumnId: otherEnd.column_id,
        isFromThisColumn,
        kindFromThisSide: cardinalityFromSide(relationship.relationship_kind, isFromThisColumn),
        isOptional: isFromThisColumn && relationship.from_optional,
      },
    ];
  });
}

/** How many relationships touch `tableId`, for the open table's link count (RL-08.2). */
export function linkCountOfTable(
  tableId: Id,
  relationships: readonly RelationshipRender[],
): number {
  return relationships.filter(
    (relationship) =>
      relationship.from.table_id === tableId || relationship.to.table_id === tableId,
  ).length;
}

/** The columns every line starts at (foreign keys), as the design preview marks them. */
export function foreignKeyColumnIdsOf(relationships: readonly RelationshipRender[]): Set<Id> {
  return new Set(relationships.map((relationship) => relationship.from.column_id));
}

/**
 * The column's links with the other end's table and column names and each link's on delete and
 * on update actions, read from the core.
 */
export async function attachedLinksOf(
  session: CoreSession,
  table: Table,
  column: Column,
): Promise<AttachedLink[]> {
  const relationships = await session.relationshipEnds().catch(() => []);
  const links = linksOfColumn(relationships, table.id, column.id);
  const otherTableIds = [...new Set(links.map((link) => link.otherTableId))];
  const otherTables = new Map<Id, Table>([[table.id, table]]);
  const actions = new Map<
    Id,
    { onDelete: ReferentialAction | null; onUpdate: ReferentialAction | null }
  >();
  await Promise.all([
    ...otherTableIds
      .filter((otherTableId) => otherTableId !== table.id)
      .map(async (otherTableId) => {
        const detail = await session.objectDetail(otherTableId).catch(() => null);
        if (detail?.kind === "table") {
          otherTables.set(otherTableId, detail.table);
        }
      }),
    ...links.map(async (link) => {
      const detail = await session.objectDetail(link.relationshipId).catch(() => null);
      if (detail?.kind === "relationship") {
        actions.set(link.relationshipId, {
          onDelete: detail.relationship.on_delete ?? null,
          onUpdate: detail.relationship.on_update ?? null,
        });
      }
    }),
  ]);
  return links.map((link) => {
    const otherTable = otherTables.get(link.otherTableId);
    const otherColumn = otherTable?.columns.find(
      (candidate) => candidate.id === link.otherColumnId,
    );
    return {
      relationshipId: link.relationshipId,
      otherLabel: `${otherTable?.name ?? ""}.${otherColumn?.name ?? ""}`,
      isFromThisColumn: link.isFromThisColumn,
      kindFromThisSide: link.kindFromThisSide,
      isOptional: link.isOptional,
      onDelete: actions.get(link.relationshipId)?.onDelete ?? null,
      onUpdate: actions.get(link.relationshipId)?.onUpdate ?? null,
    };
  });
}
