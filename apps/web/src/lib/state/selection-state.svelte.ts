// SelectionState (11-ui-architecture.md, State and Interaction rules): the only source of what is
// selected. Canvas node `selected` flags are derived from it; canvas clicks and the panels update
// it. It also keeps the selected column (CO-17), the selected relationship (RL-04; selecting it
// clears the tables, and selecting a table clears it) and the table edited last (CO-01.2).
// Each table's "selected" and "the only one selected" are also kept as a flag of its own, so a
// change wakes only the tables whose flag it changed: a lasso over 2,000 tables does not run
// every Tables list item again (PF-01.5).
import type { Id } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import { IdFlags } from "./id-flags.svelte.ts";

const contextKey = Symbol("selection-state");

export class SelectionState {
  #selectedIds = $state.raw<readonly Id[]>([]);
  #selectedFlags = new IdFlags();
  #onlySelectedFlags = new IdFlags();

  /** Selected tables (and later groups and notes), in the order they were selected. */
  get selectedIds(): readonly Id[] {
    return this.#selectedIds;
  }

  set selectedIds(ids: readonly Id[]) {
    this.#selectedIds = ids;
    this.#selectedFlags.replace(ids);
    this.#onlySelectedFlags.replace(ids.length === 1 ? ids : []);
  }

  /** The column highlighted in the Tables list and on the canvas (CO-17). */
  selectedColumnId = $state<Id | null>(null);
  /** The relationship line selected on the canvas, which opens its popup (RL-03, RL-04). */
  selectedRelationshipId = $state<Id | null>(null);
  /** The table a change was last made to, for Ctrl/Cmd+Enter with nothing selected (CO-01.2). */
  lastEditedTableId = $state<Id | null>(null);
  /** The selection the panels open: the one selected last. */
  readonly primaryId = $derived(this.selectedIds.at(-1) ?? null);
  readonly selectedIdSet = $derived(new Set(this.selectedIds));
  /** The table of the selected column, so selecting another table clears the column. */
  #columnTableId: Id | null = null;

  /** Whether this object is selected; in a reaction, it runs again only when that changes. */
  isSelected(id: Id): boolean {
    return this.#selectedFlags.isOn(id);
  }

  /** Whether this object is the only one selected, read the same way as `isSelected`. */
  isOnlySelected(id: Id): boolean {
    return this.#onlySelectedFlags.isOn(id);
  }

  /** Selects one object only (a click); null clears the selection. */
  select(id: Id | null): void {
    if (id === null) {
      this.clear();
      return;
    }
    if (this.selectedIds.length !== 1 || this.selectedIds[0] !== id) {
      this.selectedIds = [id];
    }
    this.selectedRelationshipId = null;
    this.#keepColumnOf(id);
  }

  /** Selects these objects only (the lasso, Select all, pasted copies; SE-01, SE-02, SE-03). */
  selectMany(ids: readonly Id[]): void {
    const unique = [...new Set(ids)];
    if (unique.length === 1) {
      this.select(unique[0]!);
      return;
    }
    this.selectedIds = unique;
    this.selectedRelationshipId = null;
    this.selectedColumnId = null;
  }

  /** Selects one relationship line only (RL-04). */
  selectRelationship(relationshipId: Id): void {
    if (this.selectedIds.length > 0) {
      this.selectedIds = [];
    }
    this.selectedColumnId = null;
    this.selectedRelationshipId = relationshipId;
  }

  /** Adds an object to the selection or takes it out (Shift-click). */
  toggle(id: Id): void {
    this.selectedRelationshipId = null;
    this.selectedIds = this.selectedIdSet.has(id)
      ? this.selectedIds.filter((selectedId) => selectedId !== id)
      : [...this.selectedIds, id];
  }

  clear(): void {
    if (this.selectedIds.length > 0) {
      this.selectedIds = [];
    }
    this.selectedColumnId = null;
    this.selectedRelationshipId = null;
  }

  /** Selects a column's table and highlights the column (CO-17). */
  selectColumn(tableId: Id, columnId: Id | null): void {
    this.select(tableId);
    this.selectedColumnId = columnId;
    this.#columnTableId = tableId;
  }

  /** Forgets ids the document no longer has (deleted, or taken back by undo). */
  forget(removedIds: readonly Id[]): void {
    if (removedIds.length === 0) {
      return;
    }
    const removed = new Set(removedIds);
    if (this.selectedIds.some((id) => removed.has(id))) {
      this.selectedIds = this.selectedIds.filter((id) => !removed.has(id));
    }
    if (this.selectedColumnId && removed.has(this.selectedColumnId)) {
      this.selectedColumnId = null;
    }
    if (this.selectedRelationshipId && removed.has(this.selectedRelationshipId)) {
      this.selectedRelationshipId = null;
    }
    if (this.lastEditedTableId && removed.has(this.lastEditedTableId)) {
      this.lastEditedTableId = null;
    }
  }

  #keepColumnOf(tableId: Id): void {
    if (this.#columnTableId !== tableId) {
      this.selectedColumnId = null;
    }
  }
}

export function provideSelectionState(selection: SelectionState): SelectionState {
  return setContext(contextKey, selection);
}

export function useSelectionState(): SelectionState {
  return getContext<SelectionState>(contextKey);
}
