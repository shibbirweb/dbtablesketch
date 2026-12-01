// Index and check constraint operations. Index parts name columns of the index's own table;
// a check belongs to a table or to one of its columns (`parent_id`).
import type { Check, Diagram, Index, Table } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { requireTable, requireUnusedIds } from "../document-lookup";
import {
  applyFieldChanges,
  checkFieldChecks,
  indexFieldChecks,
  isCheck,
  isIndex,
  isWholeNumber,
} from "../field-checks";
import { deleteCheck, deleteIndex } from "./delete-objects";
import type { OperationHandlers } from "./operation-context";

function findIndex(
  document: Diagram,
  indexId: string,
): { table: Table; index: Index; position: number } {
  for (const table of document.schema.tables) {
    const position = table.indexes.findIndex((index) => index.id === indexId);
    if (position >= 0) {
      return { table, index: table.indexes[position]!, position };
    }
  }
  throw new CoreFailure("not_found", `Index ${indexId} does not exist`, { id: indexId });
}

function requireOwnColumns(table: Table, index: Index, where: string): void {
  for (const part of index.parts) {
    if ("column_id" in part && !table.columns.some((column) => column.id === part.column_id)) {
      throw new CoreFailure(
        "not_found",
        `${where}: column ${part.column_id} is not in table ${table.id}`,
        {
          id: part.column_id,
        },
      );
    }
  }
}

/**
 * Refuses a second primary key definition in a table (IX-02.2): a primary index when a column
 * flag or another primary index is there, or a flag when a primary index is (06-data-model.md,
 * Validation). Files opened with two keep them, and validation reports it.
 */
export function requireNoOtherPrimaryKey(
  table: Table,
  except: { indexId?: string; columnId?: string },
): void {
  const flagged = table.columns.find(
    (column) => column.primary_key && column.id !== except.columnId,
  );
  const primaryIndex = table.indexes.find(
    (index) => index.kind === "primary" && index.id !== except.indexId,
  );
  const existing = flagged
    ? `its column ${flagged.name}`
    : primaryIndex
      ? `a primary key index on ${primaryIndex.parts.length} columns`
      : null;
  if (existing) {
    throw new CoreFailure(
      "conflict",
      `Table ${table.name} already has a primary key (${existing}); a table can have only one`,
      { id: table.id, ...(flagged ? { column_id: flagged.id } : {}) },
    );
  }
}

function findCheck(
  document: Diagram,
  checkId: string,
): { owner: { id: string; checks: Check[] }; table: Table; check: Check } {
  for (const table of document.schema.tables) {
    for (const owner of [table, ...table.columns]) {
      const check = owner.checks.find((candidate) => candidate.id === checkId);
      if (check) {
        return { owner, table, check };
      }
    }
  }
  throw new CoreFailure("not_found", `Check ${checkId} does not exist`, { id: checkId });
}

export const indexOperations: OperationHandlers = {
  "index.add": (operation, { document, recorder, change }) => {
    const table = requireTable(document, operation.table_id);
    if (!isIndex(operation.index)) {
      throw new CoreFailure(
        "invalid_op",
        "index.add: the index is missing fields or has invalid ones",
      );
    }
    const index = structuredClone(operation.index);
    requireUnusedIds(document, [index.id]);
    requireOwnColumns(table, index, "index.add");
    if (index.kind === "primary") {
      requireNoOtherPrimaryKey(table, {});
    }
    recorder.insertAt(table.indexes, table.indexes.length, index);
    change.touch(index.id, table.id);
    change.markSchemaChanged();
  },
  "index.update": (operation, { document, recorder, change }) => {
    const { table, index } = findIndex(document, operation.id);
    if (operation.set?.kind === "primary" && index.kind !== "primary") {
      requireNoOtherPrimaryKey(table, { indexId: index.id });
    }
    applyFieldChanges(index, operation.set, indexFieldChecks, recorder, "index.update");
    requireOwnColumns(table, index, "index.update");
    change.touch(index.id, table.id);
    change.markSchemaChanged();
  },
  "index.delete": (operation, context) => {
    deleteIndex(context, operation.id);
  },
  "index.move": (operation, { document, recorder, change }) => {
    const { table, position } = findIndex(document, operation.id);
    if (!isWholeNumber(operation.index) || operation.index > table.indexes.length - 1) {
      throw new CoreFailure(
        "invalid_op",
        `index.move: index must be from 0 to ${table.indexes.length - 1}`,
      );
    }
    const index = recorder.removeAt(table.indexes, position);
    recorder.insertAt(table.indexes, operation.index, index);
    change.touch(index.id, table.id);
    change.markSchemaChanged();
  },
  "check.add": (operation, { document, recorder, change }) => {
    if (!isCheck(operation.check)) {
      throw new CoreFailure("invalid_op", "check.add: the check needs id, name and expression");
    }
    const check = structuredClone(operation.check);
    requireUnusedIds(document, [check.id]);
    for (const table of document.schema.tables) {
      const owner = [table, ...table.columns].find(
        (candidate) => candidate.id === operation.parent_id,
      );
      if (owner) {
        recorder.insertAt(owner.checks, owner.checks.length, check);
        change.touch(check.id, owner.id, table.id);
        change.markSchemaChanged();
        return;
      }
    }
    throw new CoreFailure("not_found", `No table or column has id ${operation.parent_id}`, {
      id: operation.parent_id,
    });
  },
  "check.update": (operation, { document, recorder, change }) => {
    const { owner, table, check } = findCheck(document, operation.id);
    applyFieldChanges(check, operation.set, checkFieldChecks, recorder, "check.update");
    change.touch(check.id, owner.id, table.id);
    change.markSchemaChanged();
  },
  "check.delete": (operation, context) => {
    deleteCheck(context, operation.id);
  },
};
