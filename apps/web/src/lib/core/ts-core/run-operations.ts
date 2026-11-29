// Runs a batch of operations on the document: all or nothing (09-core-interface.md, Editing).
// When one operation fails, everything the batch changed so far is rolled back.
import type { Diagram, Operation, OperationType } from "@dbtablesketch/core-protocol";

import { ChangeRecorder, type UndoStep } from "./change-recorder";
import { CoreFailure } from "./core-failure";
import { ChangeTracker, operationHandlers } from "./operations";
import type { OperationHandler } from "./operations/operation-context";

export function runOperations(
  document: Diagram,
  operations: readonly Operation[],
): { undoSteps: UndoStep[]; change: ChangeTracker } {
  const recorder = new ChangeRecorder();
  const change = new ChangeTracker();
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
      handler(structuredClone(operation), { document, recorder, change });
      position += 1;
    }
  } catch (error) {
    recorder.rollBack();
    if (error instanceof CoreFailure) {
      throw new CoreFailure(error.code, error.message, { ...error.details, op_index: position });
    }
    throw error;
  }
  return { undoSteps: recorder.steps(), change };
}
