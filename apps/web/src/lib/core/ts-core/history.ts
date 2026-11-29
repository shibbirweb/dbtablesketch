// The undo and redo stacks (09-core-interface.md, History). One entry per `apply` batch, or per
// run of batches with the same `merge_key`. Undo runs the recorded undo steps; redo replays the
// operations, which records fresh undo steps for the next undo.
import type { EventPayload, Id, Operation } from "@dbtablesketch/core-protocol";

import type { UndoStep } from "./change-recorder";

export type HistoryEntry = {
  label: string;
  mergeKey: string | null;
  operations: Operation[];
  undoSteps: UndoStep[];
  /** Ids the core made while applying the entry (pasted copies), handed back on redo. */
  createdIds: Id[];
  touched: Id[];
  schemaChanged: boolean;
};

const largestUndoDepth = 500;

export class History {
  private undoEntries: HistoryEntry[] = [];
  private redoEntries: HistoryEntry[] = [];

  /** Adds an applied batch; it merges into the last entry when both carry the same merge key. */
  record(entry: HistoryEntry): void {
    const last = this.undoEntries.at(-1);
    this.redoEntries = [];
    if (last && entry.mergeKey !== null && last.mergeKey === entry.mergeKey) {
      last.operations.push(...entry.operations);
      last.undoSteps.push(...entry.undoSteps);
      last.createdIds.push(...entry.createdIds);
      last.touched = [...new Set([...last.touched, ...entry.touched])];
      last.schemaChanged ||= entry.schemaChanged;
      return;
    }
    this.undoEntries.push(entry);
    if (this.undoEntries.length > largestUndoDepth) {
      this.undoEntries.shift();
    }
  }

  /** Takes the entry to undo; the caller runs its undo steps, then calls `undone`. */
  nextUndo(): HistoryEntry | undefined {
    return this.undoEntries.at(-1);
  }

  undone(): void {
    const entry = this.undoEntries.pop();
    if (entry) {
      this.redoEntries.push(entry);
    }
  }

  nextRedo(): HistoryEntry | undefined {
    return this.redoEntries.at(-1);
  }

  /** The redo replayed the operations; its fresh undo steps replace the old ones. */
  redone(undoSteps: UndoStep[]): void {
    const entry = this.redoEntries.pop();
    if (entry) {
      // A redone entry never merges with the next batch: the user stepped through history.
      this.undoEntries.push({ ...entry, undoSteps, mergeKey: null });
    }
  }

  clear(): void {
    this.undoEntries = [];
    this.redoEntries = [];
  }

  status(): EventPayload<"history"> {
    const nextUndo = this.undoEntries.at(-1);
    const nextRedo = this.redoEntries.at(-1);
    return {
      can_undo: nextUndo !== undefined,
      can_redo: nextRedo !== undefined,
      undo_label: nextUndo?.label ?? null,
      redo_label: nextRedo?.label ?? null,
    };
  }
}
