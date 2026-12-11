// The links a column is an end of, for its `...` menu's "Edit link to <table.column>" (TH-04.1):
// the keyboard way to open an existing relationship, as the design preview's column menu has it
// (`design-preview/tables-panel/column-row-editor.svelte`, `attachedLinks`).
import type { Column, Id, RelationshipRender, Table } from "@dbtablesketch/core-protocol";

import type { CoreSession } from "#lib/state/core-session.svelte.ts";

/** One relationship of a column, with the column at its other end. */
export type ColumnLink = { relationshipId: Id; otherTableId: Id; otherColumnId: Id };

/** A column's link as its menu shows it: "orders.user_id". */
export type AttachedLink = { relationshipId: Id; otherLabel: string };

/** The relationships `columnId` of `tableId` is an end of, in the diagram's order. */
export function linksOfColumn(
  relationships: readonly RelationshipRender[],
  tableId: Id,
  columnId: Id,
): ColumnLink[] {
  return relationships.flatMap((relationship) => {
    const { from, to } = relationship;
    if (from.table_id === tableId && from.column_id === columnId) {
      return [
        { relationshipId: relationship.id, otherTableId: to.table_id, otherColumnId: to.column_id },
      ];
    }
    if (to.table_id === tableId && to.column_id === columnId) {
      return [
        {
          relationshipId: relationship.id,
          otherTableId: from.table_id,
          otherColumnId: from.column_id,
        },
      ];
    }
    return [];
  });
}

/** The column's links with the other end's table and column names, read from the core. */
export async function attachedLinksOf(
  session: CoreSession,
  table: Table,
  column: Column,
): Promise<AttachedLink[]> {
  const relationships = await session.relationshipEnds().catch(() => []);
  const links = linksOfColumn(relationships, table.id, column.id);
  const otherTableIds = [...new Set(links.map((link) => link.otherTableId))];
  const otherTables = new Map<Id, Table>([[table.id, table]]);
  await Promise.all(
    otherTableIds
      .filter((otherTableId) => otherTableId !== table.id)
      .map(async (otherTableId) => {
        const detail = await session.objectDetail(otherTableId).catch(() => null);
        if (detail?.kind === "table") {
          otherTables.set(otherTableId, detail.table);
        }
      }),
  );
  return links.map((link) => {
    const otherTable = otherTables.get(link.otherTableId);
    const otherColumn = otherTable?.columns.find(
      (candidate) => candidate.id === link.otherColumnId,
    );
    return {
      relationshipId: link.relationshipId,
      otherLabel: `${otherTable?.name ?? ""}.${otherColumn?.name ?? ""}`,
    };
  });
}
