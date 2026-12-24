// Index actions for the editor (IX-01 to IX-04): each one is a `session.apply` with core
// operations, so it is one undo step and the UI never edits the document (D14). One-column keys
// come from a column's key type (CO-02.3, ColumnActions); the Tables list's index section edits
// the rest: composite indexes, primary keys and unique keys, and indexes with a method. Add index
// (Ctrl/Cmd+') opens a draft row in the selected table, or the one edited last (IX-04).
import type { Id, Index, Table } from "@dbtablesketch/core-protocol";

import type { IndexKind } from "#lib/features/tables-panel/index-section.ts";
import { getContext, setContext } from "svelte";

import { newObjectId } from "#lib/core";
import { indexColumnIds, indexMoveTarget } from "#lib/features/tables-panel/index-section.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";

import { applyEdit, isSchemaEditable } from "./apply-edit.ts";
import type { SchemaPause } from "./schema-pause.ts";

const labels = messages.indexEditing.labels;
/** How an index's type reads in its undo label, in the design preview's words. */
const indexKindNames: Record<IndexKind, string> = {
  primary: "a primary key",
  unique: "unique",
  index: "not unique",
};
const contextKey = Symbol("index-actions");

type Dependencies = {
  session: CoreSession;
  index: DiagramIndex;
  selection: SelectionState;
  isEditable: () => boolean;
  /** Why the schema cannot change now though the diagram can (CM-04.7). */
  schemaPause?: SchemaPause;
};

export class IndexActions {
  /** The table whose Add index row is open, waiting for its columns and type (IX-02.1). */
  draftTableId = $state<Id | null>(null);
  readonly #dependencies: Dependencies;

  constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  /** Whether the schema can be changed here now. */
  get isEditable(): boolean {
    return isSchemaEditable(this.#dependencies);
  }

  #apply(label: string, operations: Parameters<typeof applyEdit>[2], tableId: Id) {
    return applyEdit(this.#dependencies, label, operations, tableId);
  }

  /** The table Ctrl/Cmd+' adds to: the selected table, else the one edited last (IX-04.1). */
  targetTableId(): Id | null {
    const { index, selection } = this.#dependencies;
    const selected = selection.primaryId;
    if (selected && index.get(selected)?.kind === "table") {
      return selected;
    }
    const lastEdited = selection.lastEditedTableId;
    return lastEdited && index.get(lastEdited)?.kind === "table" ? lastEdited : null;
  }

  /** Opens the Add index row in a table (IX-02.1). */
  openDraft(tableId: Id): void {
    this.draftTableId = tableId;
  }

  /** Ctrl/Cmd+': the Add index row in the selected or last edited table (IX-04.1). */
  openDraftInTargetTable(): void {
    const tableId = this.targetTableId();
    if (tableId) {
      this.#dependencies.selection.select(tableId);
      this.openDraft(tableId);
    }
  }

  closeDraft(): void {
    this.draftTableId = null;
  }

  /** Adds an index on the columns, in order, with the type; the name is generated on export. */
  async addIndex(table: Table, kind: IndexKind, columnIds: Id[]): Promise<boolean> {
    if (columnIds.length === 0) {
      return false;
    }
    const isAdded = await this.#apply(
      labels.add(table.name),
      [
        {
          op: "index.add",
          table_id: table.id,
          index: {
            id: newObjectId(),
            name: null,
            kind,
            method: null,
            parts: columnIds.map((columnId) => ({ column_id: columnId, order: "asc" as const })),
            comment: "",
          },
        },
      ],
      table.id,
    );
    if (isAdded) {
      this.closeDraft();
      this.#dependencies.session.announcer.say(messages.indexEditing.added(table.name));
    }
    return isAdded;
  }

  /** Primary key, Unique or Index; a second primary key is refused by the core (IX-02.2). */
  async setKind(table: Table, index: Index, kind: IndexKind): Promise<void> {
    if (kind !== index.kind) {
      await this.#apply(
        labels.kind(table.name, indexKindNames[kind]),
        [{ op: "index.update", id: index.id, set: { kind } }],
        table.id,
      );
    }
  }

  async setColumns(table: Table, index: Index, columnIds: Id[]): Promise<void> {
    if (columnIds.length === 0 || columnIds.join() === indexColumnIds(index).join()) {
      return;
    }
    await this.#apply(
      labels.columns(table.name),
      [
        {
          op: "index.update",
          id: index.id,
          set: {
            parts: columnIds.map((columnId) => ({ column_id: columnId, order: "asc" as const })),
          },
        },
      ],
      table.id,
    );
  }

  /** A name of its own, or the generated one when empty (IX-05). */
  async rename(table: Table, index: Index, indexName: string): Promise<void> {
    const wanted = indexName.trim() === "" ? null : indexName.trim();
    if (wanted !== index.name) {
      await this.#apply(
        labels.rename(table.name),
        [{ op: "index.update", id: index.id, set: { name: wanted } }],
        table.id,
      );
    }
  }

  /** Moves a listed index to a new place in the section, one undo step (IX-03.1). */
  async moveIndex(table: Table, index: Index, listedTarget: number): Promise<boolean> {
    const target = indexMoveTarget(table, listedTarget);
    if (table.indexes[target]?.id === index.id) {
      return false;
    }
    return this.#apply(
      labels.move(table.name),
      [{ op: "index.move", id: index.id, index: target }],
      table.id,
    );
  }

  async deleteIndex(table: Table, index: Index): Promise<void> {
    const isDeleted = await this.#apply(
      labels.delete(table.name),
      [{ op: "index.delete", id: index.id }],
      table.id,
    );
    if (isDeleted) {
      this.#dependencies.session.announcer.say(messages.indexEditing.deleted(table.name));
    }
  }
}

export function provideIndexActions(actions: IndexActions): IndexActions {
  return setContext(contextKey, actions);
}

export function useIndexActions(): IndexActions {
  return getContext<IndexActions>(contextKey);
}
