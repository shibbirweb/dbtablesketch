// What every operation handler gets: the document, the recorder it changes the document through
// and the tracker it reports touched ids to (for the `changed` event).
import type {
  Diagram,
  DialectChangeReport,
  Id,
  Operation,
  OperationType,
} from "@dbtablesketch/core-protocol";

import type { ChangeRecorder } from "../change-recorder";

export class ChangeTracker {
  readonly touched = new Set<Id>();
  schemaChanged = false;
  /** The report of the batch's `dialect.change`, for the `apply` result (DB-14.2). */
  dialectChange: DialectChangeReport | null = null;

  touch(...ids: Id[]): void {
    for (const id of ids) {
      this.touched.add(id);
    }
  }

  markSchemaChanged(): void {
    this.schemaChanged = true;
  }
}

export type OperationContext = {
  document: Diagram;
  recorder: ChangeRecorder;
  change: ChangeTracker;
  /**
   * Ids for objects the core creates itself (pasted copies). A redo gets the same ids again, so
   * later history entries that name those objects still find them.
   */
  newId: () => Id;
};

export type OperationOf<Type extends OperationType> = Extract<Operation, { op: Type }>;

export type OperationHandler<Type extends OperationType> = (
  operation: OperationOf<Type>,
  context: OperationContext,
) => void;

/** One handler per operation; an operation without one is `unsupported` by this core. */
export type OperationHandlers = { [Type in OperationType]?: OperationHandler<Type> };
