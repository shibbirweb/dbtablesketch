// The table open in the Tables list (TB-10.1): one at a time, as in the design preview, so
// opening a table closes the one open before. Not remembered: a diagram opens with every table
// closed. Also the request to show a table in the list, opening its group's folder (NV-02.3, a
// double-click on the canvas).
import type { Id } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

const contextKey = Symbol("expanded-tables");

export class ExpandedTables {
  #openTableId = $state<Id | null>(null);

  /** A table the list should open and scroll to, opening its folder; `sequence` repeats it. */
  revealRequest = $state.raw<{ tableId: Id; sequence: number } | null>(null);

  reveal(tableId: Id): void {
    this.expand(tableId);
    this.revealRequest = { tableId, sequence: (this.revealRequest?.sequence ?? 0) + 1 };
  }

  /** Closes the open table (TB-10.2, collapsing all tables). */
  collapseAll(): void {
    this.#openTableId = null;
  }

  isExpanded(tableId: Id): boolean {
    return this.#openTableId === tableId;
  }

  /** Opens this table and closes the one open before. */
  expand(tableId: Id): void {
    this.#openTableId = tableId;
  }

  collapse(tableId: Id): void {
    if (this.#openTableId === tableId) {
      this.#openTableId = null;
    }
  }

  toggle(tableId: Id): void {
    if (this.#openTableId === tableId) {
      this.collapse(tableId);
    } else {
      this.expand(tableId);
    }
  }
}

export function provideExpandedTables(expandedTables: ExpandedTables): ExpandedTables {
  return setContext(contextKey, expandedTables);
}

export function useExpandedTables(): ExpandedTables {
  return getContext<ExpandedTables>(contextKey);
}
