// Table actions for the editor (TB-01 to TB-12, CV-12): each one is a `session.apply` with core
// operations, so it is one undo step and the UI never edits the document (D14). The canvas, the
// Tables list, the inspector, the menu bar and the shortcuts all call these. A refused change
// shows a toast and leaves the diagram as it was (11-ui-architecture.md, Errors).
import type { Id, Operation } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { newObjectId } from "#lib/core";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";

const labels = messages.tableEditing.labels;
const contextKey = Symbol("table-actions");

type Dependencies = {
  session: CoreSession;
  index: DiagramIndex;
  selection: SelectionState;
  layout: LayoutState;
  /** Whether the diagram can be edited here now (not read-only, not edited in another tab). */
  isEditable: () => boolean;
};

export class TableActions {
  /** A table whose name field in the Tables list should take focus with its text selected. */
  tableNameToFocus = $state<Id | null>(null);
  /** An announcement for screen readers after an action ("Table users added"). */
  announcement = $state("");
  readonly #dependencies: Dependencies;

  constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  get isEditable(): boolean {
    return this.#dependencies.isEditable();
  }

  /**
   * Adds a table at a diagram point (TB-01.1): a unique `table_N` name and an `id` primary key of
   * the diagram's default column type (TB-02.1). It is selected, opened in the Tables list
   * (TB-01.2) and its name field takes focus with the name selected (TB-02.2).
   */
  async addTableAt(position: { x: number; y: number }): Promise<Id | null> {
    const { index, selection, layout } = this.#dependencies;
    const tableId = newObjectId();
    const tableName = index.nextTableName();
    const isAdded = await this.#apply(labels.add, [
      {
        op: "table.add",
        table: {
          id: tableId,
          name: tableName,
          columns: [{ id: newObjectId(), name: "id", primary_key: true }],
        },
        position: { x: Math.round(position.x), y: Math.round(position.y) },
      },
    ]);
    if (!isAdded) {
      return null;
    }
    selection.select(tableId);
    selection.lastEditedTableId = tableId;
    layout.showLeftPanelTab("tables");
    this.tableNameToFocus = tableId;
    this.announcement = messages.tableEditing.added(tableName);
    return tableId;
  }

  /**
   * Renames a table (TB-03). A name another table has is refused with a message and the old
   * name stays (TB-03.2); an empty name becomes a generated unique one (TB-12.1). Returns
   * whether the name changed.
   */
  async renameTable(tableId: Id, tableName: string): Promise<boolean> {
    const { index } = this.#dependencies;
    const current = index.get(tableId);
    let wanted = tableName.trim();
    if (wanted === "") {
      wanted = index.nextTableName();
    }
    if (current?.name === wanted) {
      return false;
    }
    if (index.hasTableNamed(wanted, tableId)) {
      toast.error(messages.tableEditing.nameTaken(wanted));
      return false;
    }
    return this.#apply(
      labels.rename,
      [{ op: "table.update", id: tableId, set: { name: wanted } }],
      tableId,
    );
  }

  async setTableColor(tableId: Id, color: string | null): Promise<void> {
    await this.#apply(labels.color, [{ op: "table.update", id: tableId, set: { color } }], tableId);
  }

  async setTableComment(tableId: Id, comment: string): Promise<void> {
    await this.#apply(
      labels.comment,
      [{ op: "table.update", id: tableId, set: { comment } }],
      tableId,
    );
  }

  /**
   * Duplicates a table beside the original with every column, index, check and attribute, a
   * unique name and new ids; relationships are not copied (TB-06). The copy is selected.
   */
  async duplicateTable(tableId: Id): Promise<Id | null> {
    const { session, selection } = this.#dependencies;
    const detail = await session.objectDetail(tableId).catch(() => null);
    if (detail?.kind !== "table") {
      return null;
    }
    const table = detail.table;
    const idMap: Record<Id, Id> = {};
    for (const object of [
      ...table.columns,
      ...table.columns.flatMap((column) => column.checks),
      ...table.indexes,
      ...table.checks,
    ]) {
      idMap[object.id] = newObjectId();
    }
    const copyId = newObjectId();
    const isDuplicated = await this.#apply(labels.duplicate, [
      { op: "table.duplicate", id: tableId, new_id: copyId, id_map: idMap },
    ]);
    if (!isDuplicated) {
      return null;
    }
    selection.select(copyId);
    selection.lastEditedTableId = copyId;
    return copyId;
  }

  /**
   * Deletes tables with their columns, indexes, checks, sample data and relationships, as one
   * undo step (TB-07.1).
   */
  async deleteTables(tableIds: readonly Id[]): Promise<void> {
    const { index, selection } = this.#dependencies;
    const tables = tableIds.filter((tableId) => index.get(tableId)?.kind === "table");
    if (tables.length === 0) {
      return;
    }
    const names = tables.map((tableId) => index.get(tableId)?.name ?? "");
    const isDeleted = await this.#apply(
      labels.delete,
      tables.map((tableId): Operation => ({ op: "table.delete", id: tableId })),
    );
    if (isDeleted) {
      selection.forget(tables);
      this.announcement = messages.tableEditing.deleted(names.join(", "));
    }
  }

  /** Moves tables to absolute positions as one undo step (a drag that ended). */
  async moveTables(moves: { id: Id; x: number; y: number }[]): Promise<boolean> {
    if (moves.length === 0) {
      return true;
    }
    const rounded = moves.map((move) => ({
      id: move.id,
      x: Math.round(move.x),
      y: Math.round(move.y),
    }));
    return this.#apply(labels.move, [{ op: "layout.move", moves: rounded }], moves[0]!.id);
  }

  /** A resize that ended: the width, and the left edge when the left side moved (TB-11.1). */
  async resizeTable(tableId: Id, x: number, width: number): Promise<boolean> {
    const entry = this.#dependencies.index.get(tableId);
    const operations: Operation[] = [
      { op: "layout.resize", id: tableId, width: Math.round(width) },
    ];
    if (entry && Math.round(x) !== entry.x) {
      operations.unshift({
        op: "layout.move",
        moves: [{ id: tableId, x: Math.round(x), y: entry.y }],
      });
    }
    return this.#apply(labels.resize, operations, tableId);
  }

  /** Collapses every table to its header, or expands every one, as one undo step (CV-12.1). */
  async setAllTablesCollapsed(isCollapsed: boolean): Promise<void> {
    const tableIds = this.#dependencies.index.tables.map((entry) => entry.id);
    if (tableIds.length === 0) {
      return;
    }
    await this.#apply(isCollapsed ? labels.collapseAll : labels.expandAll, [
      { op: "layout.collapse", ids: tableIds, collapsed: isCollapsed },
    ]);
  }

  async #apply(label: string, operations: Operation[], editedTableId?: Id): Promise<boolean> {
    if (!this.isEditable) {
      return false;
    }
    try {
      await this.#dependencies.session.apply(label, operations);
      if (editedTableId) {
        this.#dependencies.selection.lastEditedTableId = editedTableId;
      }
      return true;
    } catch (error) {
      toast.error(messages.tableEditing.notChanged, { description: (error as Error).message });
      return false;
    }
  }
}

export function provideTableActions(actions: TableActions): TableActions {
  return setContext(contextKey, actions);
}

export function useTableActions(): TableActions {
  return getContext<TableActions>(contextKey);
}
