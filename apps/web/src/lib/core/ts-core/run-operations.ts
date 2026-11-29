// Runs a batch of operations on the document: all or nothing (09-core-interface.md, Editing).
// When one operation fails, everything the batch changed so far is rolled back.
import type { Diagram, Id, Operation, OperationType } from "@dbtablesketch/core-protocol";

import { ChangeRecorder, type UndoStep } from "./change-recorder";
import { CoreFailure } from "./core-failure";
import { ChangeTracker, operationHandlers } from "./operations";
import type { OperationHandler } from "./operations/operation-context";

export type BatchResult = { undoSteps: UndoStep[]; change: ChangeTracker; createdIds: Id[] };

/**
 * Runs the batch. `makeId` makes ids for objects the core creates; `replayIds` (from a redo)
 * hands back the ids the first run made, in order, before `makeId` is asked for more.
 */
export function runOperations(
  document: Diagram,
  operations: readonly Operation[],
  makeId: () => Id,
  replayIds: readonly Id[] = [],
): BatchResult {
  const recorder = new ChangeRecorder();
  const change = new ChangeTracker();
  const createdIds: Id[] = [];
  const newId = () => {
    const id = replayIds[createdIds.length] ?? makeId();
    createdIds.push(id);
    return id;
  };
  let position = 0;
  try {
    for (const operation of operations) {
      const handler = operationHandlers[operation.op] as
        OperationHandler<OperationType> | undefined;
      if (!handler) {
        throw new CoreFailure(
          "unsupported",
          `This core does not support the ${operation.op} operation yet`,
          {
            op: operation.op,
          },
        );
      }
      // Handlers get their own copy, so nothing in the document shares objects with the history.
      handler(structuredClone(operation), { document, recorder, change, newId });
      position += 1;
    }
  } catch (error) {
    recorder.rollBack();
    if (error instanceof CoreFailure) {
      throw new CoreFailure(error.code, error.message, { ...error.details, op_index: position });
    }
    throw error;
  }
  return { undoSteps: recorder.steps(), change, createdIds };
}
