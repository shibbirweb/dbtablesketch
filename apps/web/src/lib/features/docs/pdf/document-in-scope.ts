// The part of a diagram that an export of some tables is about (EX-09.2).
import type { Diagram, Id } from "@dbtablesketch/core-protocol";

/**
 * The document with only these tables. Relationships that leave them are left out, as in every
 * export (EX-01.2), so nothing of the rest names another table.
 */
export function documentInScope(document: Diagram, tableIds: readonly Id[]): Diagram {
  const keptTableIds = new Set(tableIds);
  const { schema } = document;
  return {
    ...document,
    schema: {
      ...schema,
      tables: schema.tables.filter(({ id }) => keptTableIds.has(id)),
      relationships: schema.relationships.filter(
        ({ from, to }) => keptTableIds.has(from.table_id) && keptTableIds.has(to.table_id),
      ),
    },
  };
}
