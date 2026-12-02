// Which tables are open in the Tables list (TB-10.1), remembered per diagram in browser storage,
// so a diagram reopens with the same tables expanded. Also the request to show a table in the
// list, opening its group's folder (NV-02.3, a double-click on the canvas).
import type { Id } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

const contextKey = Symbol("expanded-tables");

function storageKey(diagramId: string): string {
  return `dbtablesketch.expanded-tables.${diagramId}`;
}

export class ExpandedTables {
  #tableIds = $state.raw<ReadonlySet<Id>>(new Set());
  readonly #diagramId: string;

  constructor(diagramId: string) {
    this.#diagramId = diagramId;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey(diagramId)) ?? "[]") as unknown;
      if (Array.isArray(saved)) {
        this.#tableIds = new Set(saved.filter((tableId) => typeof tableId === "string"));
      }
    } catch {
      // Blocked or broken storage: every table starts closed.
    }
  }

  /** A table the list should open and scroll to, opening its folder; `sequence` repeats it. */
  revealRequest = $state.raw<{ tableId: Id; sequence: number } | null>(null);

  reveal(tableId: Id): void {
    this.expand(tableId);
    this.revealRequest = { tableId, sequence: (this.revealRequest?.sequence ?? 0) + 1 };
  }

  /** Closes every open table (TB-10.2, collapsing all tables). */
  collapseAll(): void {
    if (this.#tableIds.size > 0) {
      this.#save(new Set());
    }
  }

  isExpanded(tableId: Id): boolean {
    return this.#tableIds.has(tableId);
  }

  expand(tableId: Id): void {
    if (!this.#tableIds.has(tableId)) {
      this.#save(new Set(this.#tableIds).add(tableId));
    }
  }

  collapse(tableId: Id): void {
    if (this.#tableIds.has(tableId)) {
      const tableIds = new Set(this.#tableIds);
      tableIds.delete(tableId);
      this.#save(tableIds);
    }
  }

  toggle(tableId: Id): void {
    if (this.#tableIds.has(tableId)) {
      this.collapse(tableId);
    } else {
      this.expand(tableId);
    }
  }

  #save(tableIds: Set<Id>): void {
    this.#tableIds = tableIds;
    try {
      localStorage.setItem(storageKey(this.#diagramId), JSON.stringify([...tableIds]));
    } catch {
      // Storage can be blocked; the list then remembers for this visit only.
    }
  }
}

export function provideExpandedTables(expandedTables: ExpandedTables): ExpandedTables {
  return setContext(contextKey, expandedTables);
}

export function useExpandedTables(): ExpandedTables {
  return getContext<ExpandedTables>(contextKey);
}
