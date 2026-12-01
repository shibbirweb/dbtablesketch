// Full detail of the tables the panels show (`object.get`), which may be off screen, so panels do
// not rely on render data (11-ui-architecture.md, State). A table is fetched the first time a
// panel asks for it and fetched again whenever `changed.ids` names it (a column change names its
// table too).
import type { EventPayload, Id, Table } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import type { CoreSession } from "./core-session.svelte.ts";

const contextKey = Symbol("table-details");

export class TableDetails {
  #tables = $state.raw<ReadonlyMap<Id, Table>>(new Map());
  readonly #session: CoreSession;
  /** Tables being fetched; not reactive, so asking from a template never writes state. */
  readonly #pending = new Map<Id, Promise<void>>();

  constructor(session: CoreSession) {
    this.#session = session;
  }

  /** The table's detail, or undefined until it arrives (asking starts the fetch). */
  table(tableId: Id): Table | undefined {
    const table = this.#tables.get(tableId);
    if (!table) {
      void this.#fetch(tableId);
    }
    return table;
  }

  applyChange(change: EventPayload<"changed">): void {
    const touched = new Set(change.ids);
    const tables = new Map(this.#tables);
    let hasRemoved = false;
    for (const tableId of this.#tables.keys()) {
      if (change.removed.includes(tableId)) {
        tables.delete(tableId);
        hasRemoved = true;
      } else if (touched.has(tableId)) {
        void this.#fetch(tableId, true);
      }
    }
    if (hasRemoved) {
      this.#tables = tables;
    }
  }

  /**
   * Resolves once the table's detail fetched after the last change has arrived, so a panel can
   * put focus back on a row the change moved (CO-13.2).
   */
  async whenFetched(tableId: Id): Promise<void> {
    await this.#pending.get(tableId);
  }

  /** Forgets every table, when another document opens. */
  clear(): void {
    this.#tables = new Map();
  }

  #fetch(tableId: Id, isRefresh = false): Promise<void> {
    const pending = this.#pending.get(tableId);
    if (pending && !isRefresh) {
      return pending;
    }
    const fetching = this.#session
      .objectDetail(tableId)
      .then((detail) => {
        if (detail.kind === "table") {
          this.#tables = new Map(this.#tables).set(tableId, detail.table);
        }
      })
      .catch(() => {
        // Deleted meanwhile: the next change removes it.
      })
      .finally(() => {
        if (this.#pending.get(tableId) === fetching) {
          this.#pending.delete(tableId);
        }
      });
    this.#pending.set(tableId, fetching);
    return fetching;
  }
}

export function provideTableDetails(details: TableDetails): TableDetails {
  return setContext(contextKey, details);
}

export function useTableDetails(): TableDetails {
  return getContext<TableDetails>(contextKey);
}
