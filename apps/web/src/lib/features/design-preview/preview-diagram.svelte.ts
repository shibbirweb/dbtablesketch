// The editable diagram of the design preview. Every change goes through a named command with
// one undo step, the same shape as the core's `apply` requests (09-core-interface.md), so in
// Phase 1 these methods become CoreClient calls and this class goes away (D14). Provided through
// context; the canvas, the Tables panel, the Inspector and the menus all read it.
import { getContext, setContext } from "svelte";

import { messages } from "#lib/i18n/en.ts";

import {
  type ColumnKeyType,
  type NoteColorName,
  type NoteFontSize,
  type SampleColumn,
  type SampleGroup,
  type SampleNote,
  type RelationshipKind,
  type SampleRelationship,
  type SampleTable,
  type TableColorName,
  sampleGroups,
  sampleNotes,
  sampleRelationships,
  sampleTables,
} from "./sample-schema.ts";

type DiagramSnapshot = {
  tables: SampleTable[];
  relationships: SampleRelationship[];
  groups: SampleGroup[];
  notes: SampleNote[];
};

export type ColumnEnd = { tableId: string; columnId: string };

const contextKey = Symbol("preview-diagram");
const historyLimit = 100;
let nextIdNumber = 1;

function newId(prefix: string): string {
  nextIdNumber += 1;
  return `${prefix}-${Date.now().toString(36)}-${nextIdNumber}`;
}

function swapEnds(relationship: SampleRelationship) {
  const { fromTableId, fromColumnId, toTableId, toColumnId, fromOptional, toOptional } =
    relationship;
  relationship.fromTableId = toTableId;
  relationship.fromColumnId = toColumnId;
  relationship.toTableId = fromTableId;
  relationship.toColumnId = fromColumnId;
  relationship.fromOptional = toOptional;
  relationship.toOptional = fromOptional;
}

/** A plain set rebuilt from the relationships whenever they change; nothing mutates it. */
function foreignKeyColumnIdsOf(relationships: SampleRelationship[]): ReadonlySet<string> {
  return new Set(relationships.map((relationship) => relationship.fromColumnId));
}

export class PreviewDiagram {
  tables = $state<SampleTable[]>(sampleTables());
  relationships = $state<SampleRelationship[]>(sampleRelationships());
  groups = $state<SampleGroup[]>(sampleGroups());
  notes = $state<SampleNote[]>(sampleNotes());
  /** The last change, for the screen reader live region (TH-04.3). */
  announcement = $state("");

  private undoStack = $state<{ label: string; snapshot: DiagramSnapshot }[]>([]);
  private redoStack = $state<{ label: string; snapshot: DiagramSnapshot }[]>([]);

  /** Columns that hold a foreign key: the many end of a relationship. */
  foreignKeyColumnIds: ReadonlySet<string> = $derived(foreignKeyColumnIdsOf(this.relationships));
  canUndo = $derived(this.undoStack.length > 0);
  canRedo = $derived(this.redoStack.length > 0);

  table(tableId: string): SampleTable | undefined {
    return this.tables.find((table) => table.id === tableId);
  }

  column(tableId: string, columnId: string): SampleColumn | undefined {
    return this.table(tableId)?.columns.find((column) => column.id === columnId);
  }

  // History (SE-04): one snapshot per command, taken before it changes anything.

  undo() {
    const step = this.undoStack.at(-1);
    if (!step) {
      return;
    }
    this.undoStack = this.undoStack.slice(0, -1);
    this.redoStack = [...this.redoStack, { label: step.label, snapshot: this.snapshot() }];
    this.restore(step.snapshot);
    this.announcement = `Undone: ${step.label}`;
  }

  redo() {
    const step = this.redoStack.at(-1);
    if (!step) {
      return;
    }
    this.redoStack = this.redoStack.slice(0, -1);
    this.undoStack = [...this.undoStack, { label: step.label, snapshot: this.snapshot() }];
    this.restore(step.snapshot);
    this.announcement = `Redone: ${step.label}`;
  }

  /** Records an undo step; a gesture such as a drag calls it once at its start. */
  recordStep(label: string) {
    this.undoStack = [...this.undoStack, { label, snapshot: this.snapshot() }].slice(-historyLimit);
    this.redoStack = [];
  }

  private change(label: string, applyChange: () => void) {
    this.recordStep(label);
    applyChange();
    this.announcement = label;
  }

  private snapshot(): DiagramSnapshot {
    return {
      tables: $state.snapshot(this.tables),
      relationships: $state.snapshot(this.relationships),
      groups: $state.snapshot(this.groups),
      notes: $state.snapshot(this.notes),
    };
  }

  private restore(snapshot: DiagramSnapshot) {
    this.tables = snapshot.tables;
    this.relationships = snapshot.relationships;
    this.groups = snapshot.groups;
    this.notes = snapshot.notes;
  }

  // Tables

  addTable(x: number, y: number): string {
    const tableId = newId("table");
    let number = this.tables.length + 1;
    while (this.tables.some((table) => table.name === `table_${number}`)) {
      number += 1;
    }
    const name = `table_${number}`;
    this.change(`Table ${name} added`, () => {
      this.tables.push({
        id: tableId,
        name,
        color: "blue",
        x: Math.round(x),
        y: Math.round(y),
        width: 240,
        columns: [
          { id: newId("column"), name: "id", type: "uuid", keyType: "primary", isNullable: false },
        ],
        indexes: [],
      });
    });
    return tableId;
  }

  renameTable(tableId: string, name: string) {
    const table = this.table(tableId);
    const trimmedName = name.trim();
    if (!table || trimmedName === "" || trimmedName === table.name) {
      return;
    }
    this.change(`Table ${table.name} renamed to ${trimmedName}`, () => {
      table.name = trimmedName;
    });
  }

  setTableColor(tableId: string, color: TableColorName) {
    const table = this.table(tableId);
    if (!table || table.color === color) {
      return;
    }
    this.change(`Table ${table.name} color changed`, () => {
      table.color = color;
    });
  }

  setTableComment(tableId: string, comment: string) {
    const table = this.table(tableId);
    if (!table || (table.comment ?? "") === comment.trim()) {
      return;
    }
    this.change(`Table ${table.name} comment changed`, () => {
      table.comment = comment.trim() || undefined;
    });
  }

  /** Moves a table during a drag, without an undo step (the drag records one at its start). */
  placeTable(tableId: string, x: number, y: number) {
    const table = this.table(tableId);
    if (table) {
      table.x = Math.round(x);
      table.y = Math.round(y);
    }
  }

  deleteTable(tableId: string) {
    const table = this.table(tableId);
    if (!table) {
      return;
    }
    this.change(`Table ${table.name} deleted`, () => {
      this.tables = this.tables.filter((candidate) => candidate.id !== tableId);
      this.relationships = this.relationships.filter(
        (relationship) =>
          relationship.fromTableId !== tableId && relationship.toTableId !== tableId,
      );
    });
  }

  /** Quick fix: a `uuid` primary key column named `id` at the top of the table. */
  addPrimaryKey(tableId: string) {
    const table = this.table(tableId);
    if (!table) {
      return;
    }
    const name = table.columns.some((column) => column.name === "id") ? `${table.name}_id` : "id";
    this.change(`Primary key ${name} added to ${table.name}`, () => {
      for (const column of table.columns) {
        if (column.keyType === "primary") {
          column.keyType = "none";
        }
      }
      table.columns.unshift({
        id: newId("column"),
        name,
        type: "uuid",
        keyType: "primary",
        isNullable: false,
      });
    });
  }

  // Groups (GR-01): a group's region wraps its tables, so it follows them when they move.

  addGroup(tableIds: string[]): string {
    const groupId = newId("group");
    let number = this.groups.length + 1;
    while (this.groups.some((group) => group.name === `Group ${number}`)) {
      number += 1;
    }
    const name = `Group ${number}`;
    this.change(`${name} added`, () => {
      this.groups.push({ id: groupId, name, color: "violet" });
      for (const table of this.tables) {
        if (tableIds.includes(table.id)) {
          table.groupId = groupId;
        }
      }
    });
    return groupId;
  }

  renameGroup(groupId: string, name: string) {
    const group = this.groups.find((candidate) => candidate.id === groupId);
    const trimmedName = name.trim();
    if (!group || trimmedName === "" || trimmedName === group.name) {
      return;
    }
    this.change(`Group ${group.name} renamed to ${trimmedName}`, () => {
      group.name = trimmedName;
    });
  }

  setTableGroup(tableId: string, groupId: string | undefined) {
    const table = this.table(tableId);
    if (!table || table.groupId === groupId) {
      return;
    }
    this.change(`Table ${table.name} moved to another group`, () => {
      table.groupId = groupId;
    });
  }

  deleteGroup(groupId: string) {
    const group = this.groups.find((candidate) => candidate.id === groupId);
    if (!group) {
      return;
    }
    this.change(`Group ${group.name} removed, its tables kept`, () => {
      this.groups = this.groups.filter((candidate) => candidate.id !== groupId);
      for (const table of this.tables) {
        if (table.groupId === groupId) {
          table.groupId = undefined;
        }
      }
    });
  }

  /** Moves every table of a group during a drag (the drag records the undo step). */
  shiftGroup(groupId: string, deltaX: number, deltaY: number) {
    for (const table of this.tables) {
      if (table.groupId === groupId) {
        this.placeTable(table.id, table.x + deltaX, table.y + deltaY);
      }
    }
  }

  // Sticky notes (SN-01)

  addNote(x: number, y: number): string {
    const noteId = newId("note");
    this.change("Note added", () => {
      this.notes.push({
        id: noteId,
        text: "",
        color: "yellow",
        fontSize: "small",
        x: Math.round(x),
        y: Math.round(y),
        width: 220,
        height: 140,
      });
    });
    return noteId;
  }

  setNoteText(noteId: string, text: string) {
    const note = this.notes.find((candidate) => candidate.id === noteId);
    if (!note || note.text === text) {
      return;
    }
    this.change("Note edited", () => {
      note.text = text;
    });
  }

  placeNote(noteId: string, x: number, y: number) {
    const note = this.notes.find((candidate) => candidate.id === noteId);
    if (note) {
      note.x = Math.round(x);
      note.y = Math.round(y);
    }
  }

  /** The smallest a note can be resized to (SN-04). */
  static readonly noteMinimumSize = { width: 120, height: 72 };

  /** Resizes a note during a drag (the drag records the undo step). */
  sizeNote(noteId: string, bounds: { x: number; y: number; width: number; height: number }) {
    const note = this.notes.find((candidate) => candidate.id === noteId);
    if (!note) {
      return;
    }
    note.x = Math.round(bounds.x);
    note.y = Math.round(bounds.y);
    note.width = Math.round(Math.max(PreviewDiagram.noteMinimumSize.width, bounds.width));
    note.height = Math.round(Math.max(PreviewDiagram.noteMinimumSize.height, bounds.height));
  }

  setNoteColor(noteId: string, color: NoteColorName) {
    const note = this.notes.find((candidate) => candidate.id === noteId);
    if (!note || note.color === color) {
      return;
    }
    this.change("Note color changed", () => {
      note.color = color;
    });
  }

  setNoteFontSize(noteId: string, fontSize: NoteFontSize) {
    const note = this.notes.find((candidate) => candidate.id === noteId);
    if (!note || note.fontSize === fontSize) {
      return;
    }
    this.change("Note font size changed", () => {
      note.fontSize = fontSize;
    });
  }

  deleteNote(noteId: string) {
    this.change("Note deleted", () => {
      this.notes = this.notes.filter((note) => note.id !== noteId);
    });
  }

  // Columns (CO-01, CO-02)

  /** Adds a column after `afterColumnId`, or at the bottom; returns the new column's id. */
  addColumn(tableId: string, afterColumnId?: string): string | undefined {
    const table = this.table(tableId);
    if (!table) {
      return undefined;
    }
    const columnId = newId("column");
    let number = table.columns.length + 1;
    while (table.columns.some((column) => column.name === `column_${number}`)) {
      number += 1;
    }
    const column: SampleColumn = {
      id: columnId,
      name: `column_${number}`,
      type: "varchar(255)",
      keyType: "none",
      isNullable: false,
    };
    this.change(`Column ${column.name} added to ${table.name}`, () => {
      const afterIndex = table.columns.findIndex((candidate) => candidate.id === afterColumnId);
      table.columns.splice(afterIndex === -1 ? table.columns.length : afterIndex + 1, 0, column);
    });
    return columnId;
  }

  updateColumn(
    tableId: string,
    columnId: string,
    columnChange: Partial<Pick<SampleColumn, "name" | "type" | "isNullable" | "keyType">>,
  ) {
    const table = this.table(tableId);
    const column = this.column(tableId, columnId);
    if (!table || !column) {
      return;
    }
    const name = columnChange.name?.trim();
    const type = columnChange.type?.trim();
    if (name === "" || type === "") {
      return;
    }
    const hasChange =
      (name !== undefined && name !== column.name) ||
      (type !== undefined && type !== column.type) ||
      (columnChange.isNullable !== undefined && columnChange.isNullable !== column.isNullable) ||
      (columnChange.keyType !== undefined && columnChange.keyType !== column.keyType);
    if (!hasChange) {
      return;
    }
    this.change(`Column ${table.name}.${column.name} changed`, () => {
      if (name !== undefined) {
        column.name = name;
      }
      if (type !== undefined) {
        column.type = type;
      }
      if (columnChange.isNullable !== undefined) {
        column.isNullable = columnChange.isNullable;
      }
      if (columnChange.keyType !== undefined) {
        this.applyKeyType(table, column, columnChange.keyType);
      }
    });
  }

  /** A single-column primary key is a column flag: one per table, never nullable (CO-02.3). */
  private applyKeyType(table: SampleTable, column: SampleColumn, keyType: ColumnKeyType) {
    if (keyType === "primary") {
      for (const otherColumn of table.columns) {
        if (otherColumn.keyType === "primary") {
          otherColumn.keyType = "none";
        }
      }
      column.isNullable = false;
    }
    column.keyType = keyType;
  }

  /** Sets or clears a column's comment (CO-12); an empty comment removes it. */
  setColumnComment(tableId: string, columnId: string, comment: string) {
    const table = this.table(tableId);
    const column = this.column(tableId, columnId);
    const trimmedComment = comment.trim();
    if (!table || !column || (column.comment ?? "") === trimmedComment) {
      return;
    }
    const action =
      trimmedComment === "" ? "removed from" : column.comment ? "changed on" : "added to";
    this.change(`Comment ${action} ${table.name}.${column.name}`, () => {
      column.comment = trimmedComment || undefined;
    });
  }

  moveColumn(tableId: string, columnId: string, offset: -1 | 1) {
    const fromIndex = this.table(tableId)?.columns.findIndex((column) => column.id === columnId);
    if (fromIndex === undefined || fromIndex === -1) {
      return;
    }
    this.placeColumn(tableId, columnId, fromIndex + offset);
  }

  /**
   * Moves a column to a position in its table (CO-13), as one undo step; the canvas rows and
   * exports follow the new order. The announcement says where it landed.
   */
  placeColumn(tableId: string, columnId: string, toIndex: number) {
    const table = this.table(tableId);
    const fromIndex = table?.columns.findIndex((column) => column.id === columnId) ?? -1;
    if (
      !table ||
      fromIndex === -1 ||
      toIndex === fromIndex ||
      toIndex < 0 ||
      toIndex >= table.columns.length
    ) {
      return;
    }
    const columnName = table.columns[fromIndex]?.name ?? "";
    this.change(
      messages.columnMovedTo(columnName, table.name, toIndex + 1, table.columns.length),
      () => {
        const [column] = table.columns.splice(fromIndex, 1);
        if (column) {
          table.columns.splice(toIndex, 0, column);
        }
      },
    );
  }

  deleteColumn(tableId: string, columnId: string) {
    const table = this.table(tableId);
    const column = this.column(tableId, columnId);
    if (!table || !column) {
      return;
    }
    this.change(`Column ${table.name}.${column.name} deleted`, () => {
      table.columns = table.columns.filter((candidate) => candidate.id !== columnId);
      for (const tableIndex of table.indexes) {
        tableIndex.columnIds = tableIndex.columnIds.filter(
          (indexColumnId) => indexColumnId !== columnId,
        );
      }
      table.indexes = table.indexes.filter((tableIndex) => tableIndex.columnIds.length > 0);
      this.relationships = this.relationships.filter(
        (relationship) =>
          relationship.fromColumnId !== columnId && relationship.toColumnId !== columnId,
      );
    });
  }

  // Indexes (IX-02, IX-03)

  addIndex(tableId: string, columnIds: string[]) {
    const table = this.table(tableId);
    if (!table) {
      return;
    }
    this.change(`Index added to ${table.name}`, () => {
      table.indexes.push({ id: newId("index"), columnIds, isUnique: false });
    });
  }

  toggleIndexColumn(tableId: string, indexId: string, columnId: string) {
    const table = this.table(tableId);
    const tableIndex = table?.indexes.find((candidate) => candidate.id === indexId);
    if (!table || !tableIndex) {
      return;
    }
    this.change(`Index columns changed in ${table.name}`, () => {
      tableIndex.columnIds = tableIndex.columnIds.includes(columnId)
        ? tableIndex.columnIds.filter((indexColumnId) => indexColumnId !== columnId)
        : [...tableIndex.columnIds, columnId];
    });
  }

  setIndexUnique(tableId: string, indexId: string, isUnique: boolean) {
    const table = this.table(tableId);
    const tableIndex = table?.indexes.find((candidate) => candidate.id === indexId);
    if (!table || !tableIndex) {
      return;
    }
    this.change(`Index in ${table.name} made ${isUnique ? "unique" : "not unique"}`, () => {
      tableIndex.isUnique = isUnique;
    });
  }

  deleteIndex(tableId: string, indexId: string) {
    const table = this.table(tableId);
    if (!table) {
      return;
    }
    this.change(`Index deleted from ${table.name}`, () => {
      table.indexes = table.indexes.filter((tableIndex) => tableIndex.id !== indexId);
    });
  }

  // Relationships (RL-01)

  /**
   * Links two columns. When one end is a primary key the other end holds the foreign key (the
   * many side); otherwise the column the drag started from does. Returns false when nothing was
   * made: the same column twice, or a link that already exists.
   */
  linkColumns(source: ColumnEnd, target: ColumnEnd): boolean {
    if (source.columnId === target.columnId) {
      return false;
    }
    const sourceColumn = this.column(source.tableId, source.columnId);
    const targetColumn = this.column(target.tableId, target.columnId);
    if (!sourceColumn || !targetColumn) {
      return false;
    }
    const isSourceTheOneSide =
      sourceColumn.keyType === "primary" && targetColumn.keyType !== "primary";
    const manyEnd = isSourceTheOneSide ? target : source;
    const oneEnd = isSourceTheOneSide ? source : target;
    const alreadyLinked = this.relationships.some(
      (relationship) =>
        (relationship.fromColumnId === manyEnd.columnId &&
          relationship.toColumnId === oneEnd.columnId) ||
        (relationship.fromColumnId === oneEnd.columnId &&
          relationship.toColumnId === manyEnd.columnId),
    );
    if (alreadyLinked) {
      return false;
    }
    const manyTable = this.table(manyEnd.tableId);
    const oneTable = this.table(oneEnd.tableId);
    const manyColumn = this.column(manyEnd.tableId, manyEnd.columnId);
    const oneColumn = this.column(oneEnd.tableId, oneEnd.columnId);
    this.change(
      `Relationship added from ${manyTable?.name}.${manyColumn?.name} to ${oneTable?.name}.${oneColumn?.name}`,
      () => {
        this.relationships.push({
          id: newId("relationship"),
          kind: "many_to_one",
          fromOptional: manyColumn?.isNullable ?? false,
          toOptional: true,
          onDelete: null,
          onUpdate: null,
          fromTableId: manyEnd.tableId,
          fromColumnId: manyEnd.columnId,
          toTableId: oneEnd.tableId,
          toColumnId: oneEnd.columnId,
        });
      },
    );
    return true;
  }

  /**
   * Sets the kind (RL-02). `manyColumnId` names the column on the many side, which must hold the
   * foreign key: the ends are swapped when it is the other one. `null` makes it one-to-one.
   */
  setRelationshipCardinality(relationshipId: string, manyColumnId: string | null) {
    const relationship = this.relationships.find((candidate) => candidate.id === relationshipId);
    if (!relationship) {
      return;
    }
    const kind: RelationshipKind = manyColumnId === null ? "one_to_one" : "many_to_one";
    const needsSwap = manyColumnId !== null && manyColumnId !== relationship.fromColumnId;
    if (kind === relationship.kind && !needsSwap) {
      return;
    }
    this.change(`Relationship made ${kind === "one_to_one" ? "one-to-one" : "many-to-one"}`, () => {
      relationship.kind = kind;
      if (needsSwap) {
        swapEnds(relationship);
      }
    });
  }

  /** Swaps which end holds the foreign key; for one-to-one this is the only change (RL-03). */
  swapRelationshipEnds(relationshipId: string) {
    const relationship = this.relationships.find((candidate) => candidate.id === relationshipId);
    if (!relationship) {
      return;
    }
    this.change("Relationship ends swapped", () => swapEnds(relationship));
  }

  updateRelationship(
    relationshipId: string,
    relationshipChange: Partial<
      Pick<SampleRelationship, "fromOptional" | "toOptional" | "onDelete" | "onUpdate">
    >,
  ) {
    const relationship = this.relationships.find((candidate) => candidate.id === relationshipId);
    if (!relationship) {
      return;
    }
    this.change("Relationship changed", () => {
      Object.assign(relationship, relationshipChange);
    });
  }

  /** Moves a line's bend point during a drag (the drag records the undo step). */
  bendRelationship(relationshipId: string, bend: { x: number; y: number }) {
    const relationship = this.relationships.find((candidate) => candidate.id === relationshipId);
    if (relationship) {
      relationship.bend = { x: Math.round(bend.x), y: Math.round(bend.y) };
    }
  }

  /** Puts a line back on its automatic route. */
  resetRelationshipBend(relationshipId: string) {
    const relationship = this.relationships.find((candidate) => candidate.id === relationshipId);
    if (!relationship?.bend) {
      return;
    }
    this.change("Relationship line reset", () => {
      relationship.bend = undefined;
    });
  }

  deleteRelationship(relationshipId: string) {
    this.change("Relationship deleted", () => {
      this.relationships = this.relationships.filter(
        (relationship) => relationship.id !== relationshipId,
      );
    });
  }
}

export function providePreviewDiagram(): PreviewDiagram {
  return setContext(contextKey, new PreviewDiagram());
}

export function usePreviewDiagram(): PreviewDiagram {
  return getContext<PreviewDiagram>(contextKey);
}
