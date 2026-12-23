// Relationship operations. A relationship is stored from the foreign key side (`from`), and its
// ends name columns of their own tables (06-data-model.md, Relationship).
import type { Diagram, RelationshipEnd } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { buildRelationship } from "../defaults";
import { requireRelationship, requireTable, requireUnusedIds } from "../document-lookup";
import { applyFieldChanges, relationshipFieldChecks } from "../field-checks";
import { removeRelationship } from "./delete-objects";
import type { OperationHandlers } from "./operation-context";

export function requireEnd(document: Diagram, end: RelationshipEnd, side: string): void {
  const table = requireTable(document, end.table_id);
  for (const columnId of end.column_ids) {
    if (!table.columns.some((column) => column.id === columnId)) {
      throw new CoreFailure(
        "not_found",
        `Column ${columnId} of the ${side} end is not a column of table ${table.id}`,
        { id: columnId, table_id: table.id },
      );
    }
  }
}

export const relationshipOperations: OperationHandlers = {
  "relationship.add": (operation, { document, recorder, change }) => {
    const relationship = buildRelationship(operation.relationship, "relationship.add");
    requireUnusedIds(document, [relationship.id]);
    requireEnd(document, relationship.from, "from");
    requireEnd(document, relationship.to, "to");
    const relationships = document.schema.relationships;
    recorder.insertAt(relationships, relationships.length, relationship);
    change.touch(relationship.id, relationship.from.table_id, relationship.to.table_id);
    change.markSchemaChanged();
  },
  "relationship.update": (operation, { document, recorder, change }) => {
    const { relationship } = requireRelationship(document, operation.id);
    applyFieldChanges(
      relationship,
      operation.set,
      relationshipFieldChecks,
      recorder,
      "relationship.update",
    );
    change.touch(relationship.id, relationship.from.table_id, relationship.to.table_id);
    change.markSchemaChanged();
  },
  "relationship.swap": (operation, { document, recorder, change }) => {
    const { relationship } = requireRelationship(document, operation.id);
    const { from, to, from_optional: fromOptional, to_optional: toOptional } = relationship;
    recorder.setField(relationship, "from", to);
    recorder.setField(relationship, "to", from);
    recorder.setField(relationship, "from_optional", toOptional);
    recorder.setField(relationship, "to_optional", fromOptional);
    change.touch(relationship.id, from.table_id, to.table_id);
    change.markSchemaChanged();
  },
  "relationship.delete": (operation, context) => {
    const { position } = requireRelationship(context.document, operation.id);
    removeRelationship(context, position);
  },
};
