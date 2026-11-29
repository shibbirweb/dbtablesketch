// Operations on a mixed selection (09-core-interface.md, Bulk): delete and recolor. Every id must
// exist when the operation starts; an object already removed by an earlier delete in the same
// operation (a table's own column, a relationship of a deleted table) is skipped.
import type { Diagram, Id } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { collectObjectIds, type ObjectKindInDocument } from "../document-lookup";
import { isColor, isNonEmptyText } from "../field-checks";
import {
  deleteCheck,
  deleteColumn,
  deleteEnum,
  deleteGroup,
  deleteIndex,
  deleteNote,
  deleteRelationship,
  deleteSchema,
  deleteTable,
} from "./delete-objects";
import type { OperationContext, OperationHandlers } from "./operation-context";

function requireKnownIds(
  document: Diagram,
  ids: unknown,
): { id: Id; kind: ObjectKindInDocument }[] {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new CoreFailure("invalid_op", "ids must be a list of at least one id");
  }
  const kinds = collectObjectIds(document);
  return ids.map((id) => {
    const kind = kinds.get(id);
    if (!kind) {
      throw new CoreFailure("not_found", `Object ${String(id)} does not exist`, { id });
    }
    return { id, kind };
  });
}

const deleters: Partial<Record<ObjectKindInDocument, (context: OperationContext, id: Id) => void>> =
  {
    table: (context, id) =>
      deleteTable(
        context,
        context.document.schema.tables.find((table) => table.id === id)!,
      ),
    column: deleteColumn,
    index: deleteIndex,
    check: deleteCheck,
    relationship: deleteRelationship,
    group: (context, id) =>
      deleteGroup(
        context,
        context.document.schema.groups.find((group) => group.id === id)!,
        "keep_members",
      ),
    note: deleteNote,
    schema: deleteSchema,
    enum: deleteEnum,
  };

export const bulkOperations: OperationHandlers = {
  "objects.delete": (operation, context) => {
    const targets = requireKnownIds(context.document, operation.ids);
    for (const { id, kind } of targets) {
      const deleter = deleters[kind];
      if (!deleter) {
        throw new CoreFailure("invalid_op", `A ${kind} cannot be deleted`, { id });
      }
      if (collectObjectIds(context.document).has(id)) {
        deleter(context, id);
      }
    }
  },
  "objects.recolor": (operation, { document, recorder, change }) => {
    const targets = requireKnownIds(document, operation.ids);
    const color = operation.color;
    for (const { id, kind } of targets) {
      if (kind === "note") {
        if (!isNonEmptyText(color)) {
          throw new CoreFailure("invalid_op", "A note needs one of the note colors", { id });
        }
        recorder.setField(
          document.schema.notes.find((note) => note.id === id)!,
          "color",
          color as string,
        );
      } else if (kind === "table" || kind === "group" || kind === "relationship") {
        if (color !== null && !isColor(color)) {
          throw new CoreFailure(
            "invalid_op",
            "Tables, groups and relationships take a hex color or null",
            { id },
          );
        }
        const list =
          kind === "table"
            ? document.schema.tables
            : kind === "group"
              ? document.schema.groups
              : document.schema.relationships;
        const target = (list as { id: Id; color: string | null }[]).find(
          (object) => object.id === id,
        )!;
        recorder.setField(target, "color", color);
        if (kind === "relationship") {
          change.markSchemaChanged();
        }
      } else {
        throw new CoreFailure("invalid_op", `A ${kind} has no color`, { id });
      }
      change.touch(id);
      if (kind === "table" || kind === "group") {
        change.markSchemaChanged();
      }
    }
  },
};
