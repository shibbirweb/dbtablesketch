// What the canvas and its nodes share while editing (11-ui-architecture.md, Interaction rules):
// the tool, placing a new table (CV-11), the table renamed in place (CV-13), drawing progress
// (CV-16), and the callbacks nodes call. Created by the canvas and provided to its nodes.
import type { Id } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

export type CanvasTool = "select" | "pan";

export type CanvasCallbacks = {
  renameTable: (tableId: Id, tableName: string) => Promise<void>;
  /** A resize gesture ended: the new left edge and width (TB-11). */
  resizeTable: (tableId: Id, x: number, width: number) => Promise<void>;
  selectColumn: (tableId: Id, columnId: Id) => void;
};

const contextKey = Symbol("canvas-state");

export class CanvasState {
  tool = $state<CanvasTool>("select");
  /** Set while a new table follows the pointer before a click places it (CV-11). */
  isPlacingTable = $state(false);
  /** The table whose header shows the name field (CV-13). */
  renamingTableId = $state<Id | null>(null);
  /** Tables drawn so far and in all while a large view fills in (CV-16). */
  drawingProgress = $state<{ drawn: number; total: number } | null>(null);
  /** Whether the document can be edited here (not read-only, not edited in another tab). */
  isEditable = $state(true);
  readonly callbacks: CanvasCallbacks;

  constructor(callbacks: CanvasCallbacks) {
    this.callbacks = callbacks;
  }
}

export function provideCanvasState(state: CanvasState): CanvasState {
  return setContext(contextKey, state);
}

export function useCanvasState(): CanvasState {
  return getContext<CanvasState>(contextKey);
}
