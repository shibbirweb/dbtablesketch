// Editing and history requests: `apply`, `undo` and `redo` (09-core-interface.md).
import {
  operationTypes,
  type Diagram,
  type DialectChangeReport,
  type Operation,
} from "@dbtablesketch/core-protocol";

import { undoAll } from "../change-recorder";
import { CoreFailure } from "../core-failure";
import type { CoreState } from "../core-state";
import { isRecord } from "../field-checks";
import { runOperations } from "../run-operations";
import type { RequestHandlers } from "./request-handler";

function requireOperations(value: unknown): Operation[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new CoreFailure("invalid_request", "apply needs a list of at least one operation in ops");
  }
  value.forEach((operation, position) => {
    if (!isRecord(operation) || typeof operation.op !== "string") {
      throw new CoreFailure("invalid_request", `Operation ${position} has no op name`, {
        op_index: position,
      });
    }
    if (!(operationTypes as readonly string[]).includes(operation.op)) {
      throw new CoreFailure("invalid_op", `Unknown operation ${operation.op}`, {
        op: operation.op,
        op_index: position,
      });
    }
  });
  return value as Operation[];
}

/**
 * Runs the operations as one undo step and announces the change; returns whether the issues
 * changed and the report of a `dialect.change` in the batch. `apply` and the requests that edit
 * through operations (`layout.auto`) share it.
 */
export function applyAsOneStep(
  state: CoreState,
  document: Diagram,
  label: string,
  mergeKey: string | null,
  operations: Operation[],
): { issuesChanged: boolean; dialectChange: DialectChangeReport | null } {
  const { undoSteps, change, createdIds } = runOperations(document, operations, state.makeId);
  state.history.record({
    label,
    mergeKey,
    operations: structuredClone(operations),
    undoSteps,
    createdIds,
    touched: [...change.touched],
    schemaChanged: change.schemaChanged,
  });
  const issuesChanged = state.commitChange(change.touched, change.schemaChanged);
  return { issuesChanged, dialectChange: change.dialectChange };
}

export const editingRequests: RequestHandlers = {
  apply: (payload, state) => {
    const document = state.requireEditableDocument("apply");
    if (typeof payload.label !== "string") {
      throw new CoreFailure("invalid_request", "apply needs a label for the undo history");
    }
    if (payload.merge_key !== null && typeof payload.merge_key !== "string") {
      throw new CoreFailure("invalid_request", "merge_key must be a string or null");
    }
    const operations = requireOperations(payload.ops);
    const { issuesChanged, dialectChange } = applyAsOneStep(
      state,
      document,
      payload.label,
      payload.merge_key,
      operations,
    );
    return {
      revision: state.revision,
      issues_changed: issuesChanged,
      ...(dialectChange ? { dialect_change: dialectChange } : {}),
    };
  },
  undo: (_payload, state) => {
    state.requireEditableDocument("undo");
    const entry = state.history.nextUndo();
    if (!entry) {
      throw new CoreFailure("invalid_request", "Nothing to undo");
    }
    undoAll(entry.undoSteps);
    state.history.undone();
    state.commitChange(entry.touched, entry.schemaChanged);
    return { revision: state.revision };
  },
  redo: (_payload, state) => {
    const document = state.requireEditableDocument("redo");
    const entry = state.history.nextRedo();
    if (!entry) {
      throw new CoreFailure("invalid_request", "Nothing to redo");
    }
    const { undoSteps } = runOperations(document, entry.operations, state.makeId, entry.createdIds);
    state.history.redone(undoSteps);
    state.commitChange(entry.touched, entry.schemaChanged);
    return { revision: state.revision };
  },
};
