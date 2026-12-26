// The editable diagram of the design preview. Every change goes through a named command with
// one undo step, the same shape as the core's `apply` requests (09-core-interface.md), so in
// Phase 1 these methods become CoreClient calls and this class goes away (D14). Provided through
// context; the canvas, the Tables panel, the Inspector and the menus all read it.
import { getContext, setContext } from "svelte";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import type { TableColorName as PaletteColorName } from "#lib/features/canvas/table-colors.ts";
import type { DiagramSettingsValues } from "#lib/features/canvas-ui/diagram-settings.ts";
import { noteMinimumSize } from "#lib/features/canvas-ui/note-styles.ts";
import { nameWithSchema } from "#lib/features/canvas-ui/name-with-schema.ts";
import { checkMessages } from "#lib/i18n/check-messages.ts";
import { identityMessages } from "#lib/i18n/identity-messages.ts";
import { schemaMessages } from "#lib/i18n/schema-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import {
  isAddedAtTop,
  missingTemplateColumns,
  templateUndoLabel,
  type ColumnTemplateName,
} from "#lib/features/tables-panel/column-templates.ts";
import {
  canBeIdentity,
  defaultIdentity,
  isSameIdentity,
  type Identity,
} from "#lib/features/tables-panel/identity-rules.ts";
import type {
  ColumnTypeChange,
  DialectSwitchReport,
} from "#lib/features/issues/dialect-change-issues.ts";

import { baseTypeName } from "./postgresql-types.ts";
import type { ImportedPreviewObjects, ReplacedPreviewObjects } from "./preview-objects.ts";
import { previewSampleFor } from "./preview-samples.ts";
import {
  canCount,
  convertedType,
  defaultInDialect,
  defaultSchemaNames,
  dialectNames,
  isNumberType,
  type PreviewDialect,
  valuesCheck,
} from "./preview-dialects.ts";

import {
  type ColumnKeyType,
  type GroupColorName,
  type ManualRoute,
  type NoteColorName,
  type NoteFontSize,
  type SampleCheck,
  type SampleSchema,
  type SampleColumn,
  type SampleEnum,
  type SampleGroup,
  type SampleNote,
  type RelationshipKind,
  type SampleRelationship,
  type SampleTable,
  type TableColorName,
  groupColorNames,
  type SampleDiagramData,
} from "./sample-schema.ts";

type DiagramSnapshot = {
  tables: SampleTable[];
  relationships: SampleRelationship[];
  groups: SampleGroup[];
  notes: SampleNote[];
  enums: SampleEnum[];
  schemas: SampleSchema[];
  dialect: PreviewDialect;
  settings: PreviewDiagramSettings;
};

/** A whole diagram kept outside the undo history: a tagged version (VH-01). */
export type PreviewDiagramCopy = DiagramSnapshot;

/** The diagram's own settings (DM-05): the Diagram settings dialog's values without autosave. */
export type PreviewDiagramSettings = Omit<DiagramSettingsValues, "autosaveSeconds">;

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
  tables = $state<SampleTable[]>([]);
  relationships = $state<SampleRelationship[]>([]);
  groups = $state<SampleGroup[]>([]);
  notes = $state<SampleNote[]>([]);
  /** PostgreSQL named enum types (feature 4); MySQL keeps values on each column instead. */
  enums = $state<SampleEnum[]>([]);
  /** Schemas outside the default one (DB-09); MySQL keeps them and shows none. */
  schemas = $state<SampleSchema[]>([]);
  dialect = $state<PreviewDialect>("postgresql");
  /** Name, description, line notation and defaults, changed in Diagram settings (DM-05.1). */
  settings = $state<PreviewDiagramSettings>({
    name: "",
    description: "",
    relationshipStyle: "crows_foot",
    defaultTableColor: "auto",
    defaultColumnType: "bigint",
    areCommentsCollapsed: false,
    codeRelationships: "separate",
  });
  /**
   * The last dialect switch's columns without an exact match (DB-14.2), listed in Issues while
   * the diagram stays in that dialect. Not part of the history: undo changes the dialect back.
   */
  dialectSwitchReport = $state.raw<DialectSwitchReport | null>(null);
  /** The last undo or redo, so the editor can say what it changed (feature 21). */
  historyEvent = $state<{ kind: "undo" | "redo"; label: string; sequence: number } | null>(null);
  /** Raised by every recorded step, undo and redo, so the preview's save status can say unsaved. */
  changeCount = $state(0);

  /** Why the schema waits though tables can be moved (the code has errors, CM-04.7), else null. */
  schemaPauseReason = $state<string | null>(null);

  /** Opens a sample diagram (feature 13): the online shop or the blog, under its name. */
  constructor(sample: SampleDiagramData, diagramName = "") {
    this.tables = sample.tables;
    this.relationships = sample.relationships;
    this.groups = sample.groups;
    this.notes = sample.notes;
    this.enums = sample.enums;
    this.schemas = sample.schemas ?? [];
    this.dialect = sample.dialect;
    // The same defaults as the sample's file (`preview-document.ts`).
    this.settings = {
      ...this.settings,
      name: diagramName,
      defaultColumnType: sample.dialect === "mysql" ? "int" : "bigint",
    };
  }
  /** The last change, for the screen reader live region (TH-04.3). */
  announcement = $state("");

  private undoStack = $state<{ label: string; snapshot: DiagramSnapshot }[]>([]);
  private redoStack = $state<{ label: string; snapshot: DiagramSnapshot }[]>([]);

  /** Columns that hold a foreign key: the many end of a relationship. */
  foreignKeyColumnIds: ReadonlySet<string> = $derived(foreignKeyColumnIdsOf(this.relationships));
  canUndo = $derived(this.undoStack.length > 0);
  canRedo = $derived(this.redoStack.length > 0);

  get isSchemaEditable(): boolean {
    return this.schemaPauseReason === null;
  }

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
    this.historyEvent = { kind: "undo", label: step.label, sequence: this.nextHistorySequence() };
    this.changeCount += 1;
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
    this.historyEvent = { kind: "redo", label: step.label, sequence: this.nextHistorySequence() };
    this.changeCount += 1;
  }

  /**
   * Arrow keys move the selection (feature 19). Presses on the same objects less than a moment
   * apart are one undo step, so holding an arrow key is undone at once.
   */
  private lastNudge: { target: string; time: number } | null = null;

  nudgeTables(tableIds: string[], deltaX: number, deltaY: number) {
    const movingTables = this.tables.filter(
      (table) => tableIds.includes(table.id) && !table.isLocked,
    );
    if (movingTables.length === 0) {
      return;
    }
    const label =
      movingTables.length === 1
        ? `Table ${movingTables[0]?.name ?? ""} moved`
        : `${movingTables.length} tables moved`;
    this.nudge(`tables:${tableIds.join(",")}`, label, () => {
      for (const table of movingTables) {
        table.x += deltaX;
        table.y += deltaY;
      }
    });
  }

  nudgeNote(noteId: string, deltaX: number, deltaY: number) {
    const note = this.notes.find((candidate) => candidate.id === noteId);
    if (!note) {
      return;
    }
    this.nudge(`note:${noteId}`, "Note moved", () => {
      note.x += deltaX;
      note.y += deltaY;
    });
  }

  private nudge(target: string, label: string, applyMove: () => void) {
    const now = Date.now();
    const isSameBurst =
      this.lastNudge !== null &&
      this.lastNudge.target === target &&
      now - this.lastNudge.time < 800;
    if (!isSameBurst) {
      this.recordStep(label);
    }
    this.lastNudge = { target, time: now };
    applyMove();
    this.announcement = label;
  }

  private nextHistorySequence(): number {
    return (this.historyEvent?.sequence ?? 0) + 1;
  }

  /** Records an undo step; a gesture such as a drag calls it once at its start. */
  recordStep(label: string) {
    this.undoStack = [...this.undoStack, { label, snapshot: this.snapshot() }].slice(-historyLimit);
    this.redoStack = [];
    this.changeCount += 1;
  }

  /** One undo step that changes the schema, refused with the reason while that waits (CM-04.7). */
  private change(label: string, applyChange: () => void) {
    if (!this.isSchemaPaused()) {
      this.arrange(label, applyChange);
    }
  }

  /** Whether the schema waits, which is told. */
  isSchemaPaused(): boolean {
    if (this.schemaPauseReason === null) {
      return false;
    }
    toast(this.schemaPauseReason);
    return true;
  }

  /** One undo step that changes no schema: places, sizes, settings, or a whole diagram. */
  private arrange(label: string, applyChange: () => void) {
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
      enums: $state.snapshot(this.enums),
      schemas: $state.snapshot(this.schemas),
      dialect: this.dialect,
      settings: $state.snapshot(this.settings),
    };
  }

  private restore(snapshot: DiagramSnapshot) {
    this.tables = snapshot.tables;
    this.relationships = snapshot.relationships;
    this.groups = snapshot.groups;
    this.notes = snapshot.notes;
    this.enums = snapshot.enums;
    this.schemas = snapshot.schemas;
    this.dialect = snapshot.dialect;
    this.settings = snapshot.settings;
  }

  // Versions (VH-01, VH-04)

  copyDiagram(): PreviewDiagramCopy {
    return this.snapshot();
  }

  /** Puts a copy back as one undo step; the copy itself stays as it is. */
  replaceDiagram(copy: PreviewDiagramCopy, label: string) {
    this.arrange(label, () => this.restore(structuredClone(copy)));
  }

  /** What the code says now, as one undo step (CM-03.5). */
  applyCode(contents: Partial<PreviewDiagramCopy>, label: string) {
    this.arrange(label, () => this.restore({ ...this.snapshot(), ...contents }));
  }

  // Diagram settings

  /** Diagram settings' Apply (DM-05.1): every field at once, one undo step. */
  applySettings(settings: PreviewDiagramSettings) {
    this.arrange(messages.diagramSettings.settingsChanged, () => {
      this.settings = { ...settings };
    });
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
    if (table && !table.isLocked) {
      table.x = Math.round(x);
      table.y = Math.round(y);
    }
  }

  /**
   * Reset all positions: every table and note moves to its place in the tidy layout and every
   * line goes back to its automatic route, as one undo step.
   */
  resetAllPositions(
    tablePositions: ReadonlyMap<string, { x: number; y: number }>,
    notePositions: ReadonlyMap<string, { x: number; y: number }>,
  ) {
    this.arrange("All positions reset", () => {
      for (const table of this.tables) {
        const position = tablePositions.get(table.id);
        if (position && !table.isLocked) {
          table.x = Math.round(position.x);
          table.y = Math.round(position.y);
        }
      }
      for (const note of this.notes) {
        const position = notePositions.get(note.id);
        if (position) {
          note.x = Math.round(position.x);
          note.y = Math.round(position.y);
        }
      }
      for (const relationship of this.relationships) {
        relationship.bend = undefined;
        relationship.route = undefined;
      }
    });
  }

  /** Resizes a table during a drag (the drag records the undo step); its height follows its columns. */
  sizeTable(tableId: string, x: number, width: number) {
    const table = this.table(tableId);
    if (table && !table.isLocked) {
      table.x = Math.round(x);
      table.width = Math.round(width);
    }
  }

  /**
   * Alt+ArrowLeft and Alt+ArrowRight (TH-04.1, D8): a table one step narrower or wider, never below
   * `minimumWidth`; presses a moment apart are one undo step, as nudges are.
   */
  stepTableWidth(tableId: string, deltaWidth: number, minimumWidth: number) {
    const table = this.table(tableId);
    if (!table || table.isLocked) {
      return;
    }
    const width = Math.max(minimumWidth, Math.round(table.width + deltaWidth));
    if (width === table.width) {
      return;
    }
    this.nudge(`width:${tableId}`, "Table resized", () => {
      table.width = width;
    });
  }

  /** Double-click a table's corner: the width that fits its name, columns and types. */
  fitTableWidth(tableId: string, width: number) {
    const table = this.table(tableId);
    if (!table || table.width === width) {
      return;
    }
    this.arrange(`Table ${table.name} width fitted`, () => {
      table.width = width;
    });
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

  /**
   * Pastes copies of tables, the relationships between them and notes (feature 16), moved by an
   * offset, as one undo step. Copies get new ids and names not yet taken (`users_copy`,
   * `users_copy_2`); they stay in their group if it still exists. Returns the new ids.
   */
  pasteCopies(
    copied: { tables: SampleTable[]; relationships: SampleRelationship[]; notes: SampleNote[] },
    offset: number,
    label: string,
  ): { tableIds: string[]; noteIds: string[] } {
    const tableIdMap: Record<string, string> = {};
    const takenNames = this.tables.map((table) => table.name);
    const newTables = copied.tables.map((table) => {
      const newTableId = newId("table");
      tableIdMap[table.id] = newTableId;
      let name = `${table.name}_copy`;
      let number = 2;
      while (takenNames.includes(name)) {
        name = `${table.name}_copy_${number}`;
        number += 1;
      }
      takenNames.push(name);
      const columnIdOf = (columnId: string) =>
        `${newTableId}.${columnId.slice(table.id.length + 1)}`;
      return {
        ...($state.snapshot(table) as SampleTable),
        id: newTableId,
        name,
        x: table.x + offset,
        y: table.y + offset,
        isLocked: undefined,
        schemaId: this.schemas.some((schema) => schema.id === table.schemaId)
          ? table.schemaId
          : undefined,
        groupId: this.groups.some((group) => group.id === table.groupId)
          ? table.groupId
          : undefined,
        columns: table.columns.map((column) => ({
          ...($state.snapshot(column) as SampleColumn),
          id: columnIdOf(column.id),
          checks: column.checks?.map((check) => ({ ...check, id: newId("check") })),
        })),
        checks: table.checks?.map((check) => ({ ...check, id: newId("check") })),
        indexes: table.indexes.map((index) => ({
          ...index,
          id: newId("index"),
          columnIds: index.columnIds.map(columnIdOf),
        })),
      };
    });
    const columnIdIn = (columnId: string, oldTableId: string, newTableId: string) =>
      `${newTableId}.${columnId.slice(oldTableId.length + 1)}`;
    const newRelationships = copied.relationships.flatMap((relationship) => {
      const fromTableId = tableIdMap[relationship.fromTableId];
      const toTableId = tableIdMap[relationship.toTableId];
      if (!fromTableId || !toTableId) {
        return [];
      }
      return [
        {
          ...($state.snapshot(relationship) as SampleRelationship),
          id: newId("relationship"),
          fromTableId,
          toTableId,
          fromColumnId: columnIdIn(
            relationship.fromColumnId,
            relationship.fromTableId,
            fromTableId,
          ),
          toColumnId: columnIdIn(relationship.toColumnId, relationship.toTableId, toTableId),
          route: undefined,
          bend: undefined,
        },
      ];
    });
    const newNotes = copied.notes.map((note) => ({
      ...($state.snapshot(note) as SampleNote),
      id: newId("note"),
      x: note.x + offset,
      y: note.y + offset,
    }));
    this.change(label, () => {
      this.tables = [...this.tables, ...newTables];
      this.relationships = [...this.relationships, ...newRelationships];
      this.notes = [...this.notes, ...newNotes];
    });
    return {
      tableIds: newTables.map((table) => table.id),
      noteIds: newNotes.map((note) => note.id),
    };
  }

  /** Moves tables to new positions as one undo step (align and distribute, feature 18). */
  placeTablesAt(positions: Record<string, { x: number; y: number }>, label: string) {
    const movingTables = this.tables.filter((table) => {
      const position = positions[table.id];
      return (
        !table.isLocked &&
        position !== undefined &&
        (position.x !== table.x || position.y !== table.y)
      );
    });
    if (movingTables.length === 0) {
      return;
    }
    this.arrange(label, () => {
      for (const table of movingTables) {
        const position = positions[table.id];
        if (position) {
          table.x = Math.round(position.x);
          table.y = Math.round(position.y);
        }
      }
    });
  }

  /** Locks or unlocks tables (feature 31), as one undo step. */
  setTablesLocked(tableIds: string[], isLocked: boolean) {
    const changingTables = this.tables.filter(
      (table) => tableIds.includes(table.id) && Boolean(table.isLocked) !== isLocked,
    );
    if (changingTables.length === 0) {
      return;
    }
    const label =
      changingTables.length === 1
        ? `Table ${changingTables[0]?.name ?? ""} ${isLocked ? "locked" : "unlocked"}`
        : `${changingTables.length} tables ${isLocked ? "locked" : "unlocked"}`;
    this.arrange(label, () => {
      for (const table of changingTables) {
        table.isLocked = isLocked || undefined;
      }
    });
  }

  /**
   * Column templates (feature 30): an id primary key, created_at and updated_at, or deleted_at,
   * in this dialect's types, as one undo step. Columns the table already has are skipped. A SQL
   * Server table that has an identity column keeps it, and the id key does not count (CO-07.4).
   */
  addColumnsFromTemplate(tableId: string, template: ColumnTemplateName): number {
    const table = this.table(tableId);
    if (!table) {
      return 0;
    }
    const newColumns: Omit<SampleColumn, "id">[] = missingTemplateColumns(
      template,
      this.dialect,
      table.columns.map((column) => column.name),
    ).map((column) => ({
      name: column.name,
      type: column.type,
      keyType: column.isPrimaryKey ? "primary" : "none",
      isNullable: column.isNullable,
      ...(column.isUnsigned ? { isUnsigned: true } : {}),
      ...(column.isAutoIncrement ? this.countingFields(table) : {}),
      ...(column.defaultFunction === null ? {} : { defaultValue: column.defaultFunction }),
    }));
    if (newColumns.length === 0) {
      return 0;
    }
    this.change(templateUndoLabel(newColumns, table.name), () => {
      const columns = newColumns.map((column) => ({
        ...column,
        // A fresh id, as the real editor gives: the table may already hold a renamed column
        // whose id was built from this name (CO-21.1).
        id: newId("column"),
      }));
      if (isAddedAtTop(template)) {
        for (const existing of table.columns) {
          if (existing.keyType === "primary") {
            existing.keyType = "none";
          }
        }
        table.columns = [...columns, ...table.columns];
      } else {
        table.columns = [...table.columns, ...columns];
      }
    });
    return newColumns.length;
  }

  /** Collapses or expands tables on the canvas (feature 24), as one undo step. */
  setTablesCollapsed(tableIds: string[], isCollapsed: boolean) {
    const changingTables = this.tables.filter(
      (table) => tableIds.includes(table.id) && Boolean(table.isCollapsed) !== isCollapsed,
    );
    if (changingTables.length === 0) {
      return;
    }
    const label =
      changingTables.length === 1
        ? `Table ${changingTables[0]?.name ?? ""} ${isCollapsed ? "collapsed" : "expanded"}`
        : `${changingTables.length} tables ${isCollapsed ? "collapsed" : "expanded"}`;
    this.arrange(label, () => {
      for (const table of changingTables) {
        table.isCollapsed = isCollapsed || undefined;
      }
    });
  }

  /** Deletes several tables and their relationships as one undo step. */
  deleteTables(tableIds: string[]) {
    const deletedTableIds = this.tables
      .filter((table) => tableIds.includes(table.id))
      .map((table) => table.id);
    if (deletedTableIds.length === 0) {
      return;
    }
    this.change(`${deletedTableIds.length} tables deleted`, () => {
      this.tables = this.tables.filter((table) => !deletedTableIds.includes(table.id));
      this.relationships = this.relationships.filter(
        (relationship) =>
          !deletedTableIds.includes(relationship.fromTableId) &&
          !deletedTableIds.includes(relationship.toTableId),
      );
    });
  }

  /**
   * Import (IM-03, IM-11.2): drops the tables Override replaced, with their lines, and the groups
   * it replaced, whose other tables stay without a group; gives the enums it overrode their new
   * values, and adds what was read, as one undo step.
   */
  applyImport(
    imported: ImportedPreviewObjects,
    { removedTableIds, removedGroupIds, overriddenEnums }: ReplacedPreviewObjects,
  ) {
    this.change("Import", () => {
      this.tables = [
        ...this.tables
          .filter((table) => !removedTableIds.includes(table.id))
          .map((table) =>
            table.groupId && removedGroupIds.includes(table.groupId)
              ? { ...table, groupId: undefined }
              : table,
          ),
        ...imported.tables,
      ];
      this.relationships = [
        ...this.relationships.filter(
          (relationship) =>
            !removedTableIds.includes(relationship.fromTableId) &&
            !removedTableIds.includes(relationship.toTableId),
        ),
        ...imported.relationships,
      ];
      this.enums = [
        ...this.enums.map(
          (existing) =>
            overriddenEnums.find((overridden) => overridden.id === existing.id) ?? existing,
        ),
        ...imported.enums,
      ];
      this.schemas = [...this.schemas, ...imported.schemas];
      this.groups = [
        ...this.groups.filter((group) => !removedGroupIds.includes(group.id)),
        ...imported.groups,
      ];
      this.notes = [...this.notes, ...imported.notes];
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
        // MySQL has no `uuid`: there it is the id template's key (owner, 2026-12-24).
        ...(this.dialect === "mysql"
          ? { type: "int", isUnsigned: true, isAutoIncrement: true }
          : this.dialect === "sqlserver"
            ? { type: "int", ...this.countingFields(table) }
            : { type: "uuid" }),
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
    const color = this.nextGroupColor();
    this.change(`${name} added`, () => {
      this.groups.push({ id: groupId, name, color });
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

  setGroupColor(groupId: string, color: GroupColorName) {
    const group = this.groups.find((candidate) => candidate.id === groupId);
    if (!group || group.color === color) {
      return;
    }
    this.change(`Group ${group.name} color changed to ${color}`, () => {
      group.color = color;
    });
  }

  /**
   * The color after the last group's, in the palette's order, skipping colors other groups use
   * while any is free, so two new groups never look the same.
   */
  private nextGroupColor(): GroupColorName {
    const lastColor = this.groups.at(-1)?.color;
    const startIndex = lastColor ? groupColorNames.indexOf(lastColor) + 1 : 0;
    const colorsInTurn = [
      ...groupColorNames.slice(startIndex),
      ...groupColorNames.slice(0, startIndex),
    ];
    const usedColors = this.groups.map((group) => group.color);
    return colorsInTurn.find((color) => !usedColors.includes(color)) ?? colorsInTurn[0] ?? "blue";
  }

  /** Moves several tables into a group, or out of any group, as one undo step. */
  setTablesGroup(tableIds: string[], groupId: string | undefined) {
    const movingTables = this.tables.filter(
      (table) => tableIds.includes(table.id) && table.groupId !== groupId,
    );
    if (movingTables.length === 0) {
      return;
    }
    const group = this.groups.find((candidate) => candidate.id === groupId);
    const label = group
      ? `${movingTables.length} tables moved to group ${group.name}`
      : `${movingTables.length} tables taken out of their groups`;
    this.change(label, () => {
      for (const table of movingTables) {
        table.groupId = groupId;
      }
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

  /** Moves a group to a place in the list of groups (the Tables list's folder order). */
  placeGroup(groupId: string, toIndex: number) {
    const fromIndex = this.groups.findIndex((group) => group.id === groupId);
    const group = this.groups[fromIndex];
    const boundedIndex = Math.max(0, Math.min(this.groups.length - 1, toIndex));
    if (!group || fromIndex === boundedIndex) {
      return;
    }
    this.change(
      `Group ${group.name} moved to place ${boundedIndex + 1} of ${this.groups.length}`,
      () => {
        const reordered = this.groups.filter((candidate) => candidate.id !== groupId);
        reordered.splice(boundedIndex, 0, group);
        this.groups = reordered;
      },
    );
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
  static readonly noteMinimumSize = noteMinimumSize;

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

  // Enums and the dialect (feature 4). MySQL keeps an `enum` or `set` column's values on the
  // column; PostgreSQL has named enum types that columns pick by name.

  /** Whether a column is an enum (or a MySQL set), with values to edit. */
  static isEnumColumn(column: SampleColumn): boolean {
    return column.enumId !== undefined || column.enumValues !== undefined;
  }

  enumOf(column: SampleColumn): SampleEnum | undefined {
    return column.enumId
      ? this.enums.find((candidate) => candidate.id === column.enumId)
      : undefined;
  }

  /** A column's values: its own (MySQL) or its enum type's (PostgreSQL). */
  enumValuesOf(column: SampleColumn): string[] | undefined {
    return this.enumOf(column)?.values ?? column.enumValues;
  }

  /** `<table>_<column>`, with a number added while another enum has the name. */
  private uniqueEnumName(baseName: string): string {
    const isTaken = (name: string) =>
      this.enums.some((candidate) => candidate.name.toLowerCase() === name.toLowerCase());
    let name = baseName;
    let number = 2;
    while (isTaken(name)) {
      name = `${baseName}_${number}`;
      number += 1;
    }
    return name;
  }

  /**
   * Changes a column's type as one undo step, clearing auto increment and unsigned when the new
   * type cannot have them (auto increment on integer types, and on SQL Server a decimal without
   * decimals; unsigned on MySQL number types), as the real editor does.
   */
  private changeColumnType(column: SampleColumn, label: string, setType: () => void) {
    this.change(label, () => {
      setType();
      if (!canCount(column.type, this.dialect)) {
        column.isAutoIncrement = undefined;
        column.identity = undefined;
      }
      if (this.dialect !== "mysql" || !isNumberType(column.type)) {
        column.isUnsigned = undefined;
      }
    });
  }

  /**
   * Sets a column's type, as one undo step. On PostgreSQL, `enum` makes a new named enum
   * (`<table>_<column>`) and an enum's name links the column to it; on MySQL, `enum` and `set`
   * give the column a list of values. Any other type drops the enum. Returns whether the column
   * is now an enum, so the values row can open.
   */
  setColumnType(tableId: string, columnId: string, typeText: string): boolean {
    const table = this.table(tableId);
    const column = this.column(tableId, columnId);
    const trimmedType = typeText.trim();
    if (!table || !column || trimmedType === "") {
      return false;
    }
    const baseName = baseTypeName(trimmedType);
    const label = `Column ${table.name}.${column.name} type changed to ${trimmedType}`;
    if (this.dialect === "postgresql") {
      const namedEnum = this.enums.find(
        (candidate) => candidate.name.toLowerCase() === trimmedType.toLowerCase(),
      );
      if (namedEnum) {
        if (column.enumId !== namedEnum.id) {
          this.changeColumnType(column, label, () => {
            column.type = namedEnum.name;
            column.enumId = namedEnum.id;
            column.enumValues = undefined;
          });
        }
        return true;
      }
      if (baseName === "enum") {
        const enumId = newId("enum");
        const name = this.uniqueEnumName(`${table.name}_${column.name}`);
        this.changeColumnType(column, `Enum ${name} added for ${table.name}.${column.name}`, () => {
          this.enums.push({ id: enumId, name, values: [...(column.enumValues ?? [])] });
          column.type = name;
          column.enumId = enumId;
          column.enumValues = undefined;
        });
        return true;
      }
    } else if (this.dialect === "mysql" && (baseName === "enum" || baseName === "set")) {
      if (column.type !== baseName || column.enumValues === undefined) {
        this.changeColumnType(column, label, () => {
          column.type = baseName;
          column.enumValues = [...(column.enumValues ?? [])];
          column.enumId = undefined;
        });
      }
      return true;
    }
    if (trimmedType !== column.type || PreviewDiagram.isEnumColumn(column)) {
      this.changeColumnType(column, label, () => {
        column.type = trimmedType;
        column.enumId = undefined;
        column.enumValues = undefined;
      });
    }
    return false;
  }

  /** Trimmed, without empty or repeated values, in order. */
  private static cleanValues(values: string[]): string[] {
    const trimmedValues = values.map((value) => value.trim()).filter((value) => value !== "");
    return trimmedValues.filter((value, index) => trimmedValues.indexOf(value) === index);
  }

  /** A MySQL `enum` or `set` column's values, as one undo step. */
  setColumnEnumValues(tableId: string, columnId: string, values: string[]) {
    const table = this.table(tableId);
    const column = this.column(tableId, columnId);
    const cleanValues = PreviewDiagram.cleanValues(values);
    if (!table || !column || JSON.stringify(cleanValues) === JSON.stringify(column.enumValues)) {
      return;
    }
    this.change(`Values of ${table.name}.${column.name} changed`, () => {
      column.enumValues = cleanValues;
    });
  }

  /** A PostgreSQL enum type's values, for every column using it, as one undo step. */
  setEnumValues(enumId: string, values: string[]) {
    const namedEnum = this.enums.find((candidate) => candidate.id === enumId);
    const cleanValues = PreviewDiagram.cleanValues(values);
    if (!namedEnum || JSON.stringify(cleanValues) === JSON.stringify(namedEnum.values)) {
      return;
    }
    this.change(`Values of enum ${namedEnum.name} changed`, () => {
      namedEnum.values = cleanValues;
    });
  }

  /** Renames a PostgreSQL enum type and every column's type text; false if the name is taken. */
  renameEnum(enumId: string, name: string): boolean {
    const namedEnum = this.enums.find((candidate) => candidate.id === enumId);
    const trimmedName = name.trim();
    if (!namedEnum || trimmedName === "" || trimmedName === namedEnum.name) {
      return true;
    }
    const isTaken = this.enums.some(
      (candidate) =>
        candidate.id !== enumId && candidate.name.toLowerCase() === trimmedName.toLowerCase(),
    );
    if (isTaken) {
      return false;
    }
    this.change(`Enum ${namedEnum.name} renamed to ${trimmedName}`, () => {
      namedEnum.name = trimmedName;
      for (const table of this.tables) {
        for (const column of table.columns) {
          if (column.enumId === enumId) {
            column.type = trimmedName;
          }
        }
      }
    });
    return true;
  }

  /**
   * Switches the dialect, as one undo step, as the core's `dialect.change` does. Types map to the
   * other dialect's nearest ones. To MySQL, each enum column takes a copy of its enum type's
   * values (the types go); to PostgreSQL, each column's values become a named enum type of its
   * own; to SQL Server, they become a check. A counting column becomes an identity column there,
   * and the other way round (CO-07.6). Every column whose type had no exact match, or that lost
   * its seed and increment, is kept for the Issues panel.
   */
  setDialect(dialect: PreviewDialect) {
    if (dialect === this.dialect) {
      return;
    }
    const fromDialect = this.dialect;
    const columnsWithoutExactMatch: ColumnTypeChange[] = [];
    this.change(`Dialect changed to ${dialectNames[dialect]}`, () => {
      for (const table of this.tables) {
        for (const column of table.columns) {
          const oldType = column.type;
          const values = this.enumValuesOf(column);
          const isSet = baseTypeName(column.type) === "set";
          let isExact: boolean;
          if (dialect === "mysql" && column.enumId) {
            column.enumValues = [...(this.enumOf(column)?.values ?? [])];
            column.type = "enum";
            column.enumId = undefined;
            isExact = true;
          } else if (dialect === "postgresql" && column.enumValues !== undefined) {
            // A set picks many values, which a PostgreSQL enum cannot.
            isExact = baseTypeName(column.type) === "enum";
            const enumId = newId("enum");
            const name = this.uniqueEnumName(`${table.name}_${column.name}`);
            this.enums.push({ id: enumId, name, values: [...column.enumValues] });
            column.type = name;
            column.enumId = enumId;
            column.enumValues = undefined;
          } else if (dialect === "sqlserver" && values !== undefined && !isSet) {
            column.type = "nvarchar(255)";
            if (values.length > 0) {
              const check = { id: newId("check"), name: null, expression: "" };
              check.expression = valuesCheck(column.name, values);
              column.checks = [...(column.checks ?? []), check];
            }
            isExact = false;
          } else {
            const converted = convertedType(column.type, dialect, fromDialect);
            column.type = converted.typeText;
            isExact = converted.isExact;
          }
          if (column.defaultValue) {
            column.defaultValue = defaultInDialect(
              column.defaultValue,
              dialect,
              fromDialect,
              column.type,
            );
          }
          if (dialect === "sqlserver") {
            column.enumId = undefined;
            column.enumValues = undefined;
          }
          const lost = this.convertCounter(column, dialect);
          if (!isExact || lost.oldText !== "") {
            columnsWithoutExactMatch.push({
              tableId: table.id,
              columnId: column.id,
              tableName: table.name,
              columnName: column.name,
              oldType: `${oldType}${lost.oldText}`,
              newType: `${column.type}${lost.newText}`,
            });
          }
        }
      }
      if (dialect !== "postgresql") {
        this.enums = [];
      }
      this.dialect = dialect;
    });
    this.dialectSwitchReport = { toDialect: dialect, columns: columnsWithoutExactMatch };
  }

  /**
   * Turns a counting column into an identity column or back (CO-07.6), and takes `unsigned` off
   * for SQL Server, which has none. Returns what the column lost, as the Issues panel's entry
   * writes it after the old and the new type; empty for nothing.
   */
  private convertCounter(
    column: SampleColumn,
    dialect: PreviewDialect,
  ): { oldText: string; newText: string } {
    const lostIdentity =
      column.identity && !isSameIdentity(column.identity, defaultIdentity) ? column.identity : null;
    const isWithSqlserver = dialect === "sqlserver" || this.dialect === "sqlserver";
    const stopsCounting =
      Boolean(column.isAutoIncrement) && isWithSqlserver && !canCount(column.type, dialect);
    const losesUnsigned = dialect === "sqlserver" && Boolean(column.isUnsigned);
    if (stopsCounting) {
      column.isAutoIncrement = undefined;
    }
    if (losesUnsigned) {
      column.isUnsigned = undefined;
    }
    column.identity =
      dialect === "sqlserver" && column.isAutoIncrement ? { ...defaultIdentity } : undefined;
    const oldCounter = lostIdentity
      ? ` identity(${lostIdentity.seed},${lostIdentity.increment})`
      : stopsCounting
        ? " auto_increment"
        : "";
    return {
      oldText: `${losesUnsigned ? " unsigned" : ""}${oldCounter}`,
      newText: lostIdentity && !stopsCounting ? " auto_increment" : "",
    };
  }

  /** The table's identity column on SQL Server, which can have only one (CO-07.4). */
  private identityColumnOf(table: SampleTable): SampleColumn | undefined {
    return table.columns.find((column) => column.identity && canBeIdentity(column.type));
  }

  /** What a new column that counts gets; nothing when a SQL Server table has its identity. */
  private countingFields(table: SampleTable): Pick<SampleColumn, "isAutoIncrement" | "identity"> {
    if (this.dialect !== "sqlserver") {
      return { isAutoIncrement: true };
    }
    return this.identityColumnOf(table)
      ? {}
      : { isAutoIncrement: true, identity: { ...defaultIdentity } };
  }

  /**
   * A column's attributes (feature 13): default value (empty removes it), auto increment (on SQL
   * Server an identity with its seed and increment, CO-07) and unsigned, as one undo step.
   * Returns false when the change was refused: a second identity column, or a schema that waits.
   */
  setColumnAttributes(
    tableId: string,
    columnId: string,
    attributes: {
      defaultValue?: string;
      isAutoIncrement?: boolean;
      identity?: Identity;
      isUnsigned?: boolean;
    },
  ): boolean {
    const table = this.table(tableId);
    const column = this.column(tableId, columnId);
    if (!table || !column) {
      return false;
    }
    const defaultValue =
      attributes.defaultValue === undefined
        ? column.defaultValue
        : attributes.defaultValue.trim() || undefined;
    const isAutoIncrement = attributes.isAutoIncrement ?? column.isAutoIncrement ?? false;
    const isUnsigned = attributes.isUnsigned ?? column.isUnsigned ?? false;
    const identity =
      this.dialect === "sqlserver" && isAutoIncrement
        ? (attributes.identity ?? column.identity ?? defaultIdentity)
        : undefined;
    const isIdentityKept =
      identity === undefined ||
      (column.identity !== undefined && isSameIdentity(identity, column.identity));
    if (
      defaultValue === column.defaultValue &&
      isAutoIncrement === Boolean(column.isAutoIncrement) &&
      isIdentityKept &&
      isUnsigned === Boolean(column.isUnsigned)
    ) {
      return true;
    }
    const existing = this.identityColumnOf(table);
    if (identity && existing && existing.id !== column.id) {
      toast.error(messages.tableEditing.notChanged, {
        description: identityMessages.tableHasOne(table.name, existing.name),
      });
      return false;
    }
    if (this.isSchemaPaused()) {
      return false;
    }
    this.change(`Attributes of ${table.name}.${column.name} changed`, () => {
      column.defaultValue = defaultValue;
      column.isAutoIncrement = isAutoIncrement || undefined;
      column.identity = identity ? { ...identity } : undefined;
      column.isUnsigned = isUnsigned || undefined;
    });
    return true;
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

  // Schemas (DB-09), refused with the core's words. The names are PostgreSQL's, compared as written.

  /** The schema a table without one is in, or null in a dialect without schemas. */
  defaultSchemaName = $derived(defaultSchemaNames[this.dialect]);

  /** The schema shown before the table's name; null in the default schema and on MySQL. */
  schemaNameOf(table: SampleTable): string | null {
    if (this.defaultSchemaName === null) {
      return null;
    }
    return this.schemas.find((schema) => schema.id === table.schemaId)?.name ?? null;
  }

  /** The table's name with its schema when it shows one: `core.users`. */
  shownNameOf(table: SampleTable): string {
    return nameWithSchema(table.name, this.schemaNameOf(table));
  }

  /** Why no schema can have this name, or null when one can. */
  private schemaNameProblem(name: string, ownId?: string): string | null {
    if (name === this.defaultSchemaName) {
      return `${name} is the default schema of ${dialectNames[this.dialect]}, so no other schema can have its name`;
    }
    return this.schemas.some((schema) => schema.id !== ownId && schema.name === name)
      ? `The diagram already has a schema named ${name}`
      : null;
  }

  setTablesSchema(tableIds: readonly string[], schemaId: string | null): null {
    const tables = this.tables.filter((table) => tableIds.includes(table.id));
    const schemaName =
      this.schemas.find((schema) => schema.id === schemaId)?.name ?? this.defaultSchemaName ?? "";
    const label = schemaMessages.labels.moved(
      tables.map((table) => table.name),
      schemaName,
    );
    this.change(label, () => {
      for (const table of tables) {
        table.schemaId = schemaId ?? undefined;
      }
    });
    return null;
  }

  /** Adds a schema and puts the tables in it; answers why it was refused, or null. */
  addSchema(tableIds: readonly string[], name: string): string | null {
    const problem = this.schemaNameProblem(name);
    if (problem === null) {
      this.change(schemaMessages.labels.added(name), () => {
        const schemaId = newId("schema");
        this.schemas = [...this.schemas, { id: schemaId, name }];
        for (const table of this.tables.filter(({ id }) => tableIds.includes(id))) {
          table.schemaId = schemaId;
        }
      });
    }
    return problem;
  }

  renameSchema(schemaId: string, name: string): string | null {
    const schema = this.schemas.find((candidate) => candidate.id === schemaId);
    const problem = this.schemaNameProblem(name, schemaId);
    if (schema && problem === null) {
      this.change(schemaMessages.labels.renamed(schema.name, name), () => {
        schema.name = name;
      });
    }
    return problem;
  }

  /** Deletes a schema; its tables move to the default one. */
  deleteSchema(schemaId: string): null {
    const schema = this.schemas.find((candidate) => candidate.id === schemaId);
    if (schema) {
      this.change(schemaMessages.labels.deleted(schema.name), () => {
        for (const table of this.tables.filter((candidate) => candidate.schemaId === schemaId)) {
          table.schemaId = undefined;
        }
        this.schemas = this.schemas.filter((candidate) => candidate.id !== schemaId);
      });
    }
    return null;
  }

  // Checks (CO-20): of a column, or of the table when no column is given

  /** The object whose checks change, with the name its undo steps say. */
  private checkOwner(tableId: string, columnId: string | undefined) {
    const table = this.table(tableId);
    const column = columnId === undefined ? undefined : this.column(tableId, columnId);
    if (!table || (columnId !== undefined && !column)) {
      return undefined;
    }
    return column
      ? { owner: column, path: `${table.name}.${column.name}` }
      : { owner: table, path: table.name };
  }

  addCheck(tableId: string, columnId: string | undefined, check: Omit<SampleCheck, "id">) {
    const found = this.checkOwner(tableId, columnId);
    if (!found) {
      return;
    }
    this.change(checkMessages.labels.added(found.path), () => {
      found.owner.checks = [...(found.owner.checks ?? []), { id: newId("check"), ...check }];
    });
  }

  updateCheck(
    tableId: string,
    columnId: string | undefined,
    checkId: string,
    change: Partial<Omit<SampleCheck, "id">>,
  ) {
    const found = this.checkOwner(tableId, columnId);
    if (!found) {
      return;
    }
    this.change(checkMessages.labels.changed(found.path), () => {
      found.owner.checks = found.owner.checks?.map((check) =>
        check.id === checkId ? { ...check, ...change } : check,
      );
    });
  }

  deleteCheck(tableId: string, columnId: string | undefined, checkId: string) {
    const found = this.checkOwner(tableId, columnId);
    if (!found) {
      return;
    }
    this.change(checkMessages.labels.deleted(found.path), () => {
      const checks = (found.owner.checks ?? []).filter((check) => check.id !== checkId);
      found.owner.checks = checks.length > 0 ? checks : undefined;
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
    if (!relationship || (!relationship.bend && !relationship.route)) {
      return;
    }
    this.arrange("Relationship line reset", () => {
      relationship.bend = undefined;
      relationship.route = undefined;
    });
  }

  /** Colors a line with a palette color, or puts back the default (null), as one undo step. */
  setRelationshipColor(relationshipId: string, color: PaletteColorName | null) {
    const relationship = this.relationships.find((candidate) => candidate.id === relationshipId);
    if (!relationship || (relationship.color ?? null) === color) {
      return;
    }
    this.change(color ? "Relationship line color changed" : "Relationship line color reset", () => {
      if (color) {
        relationship.color = color;
      } else {
        delete relationship.color;
      }
    });
  }

  /** Turns the way the selected line's dashes flow around. */
  reverseRelationshipFlow(relationshipId: string) {
    const relationship = this.relationships.find((candidate) => candidate.id === relationshipId);
    if (!relationship) {
      return;
    }
    this.arrange("Relationship line flow reversed", () => {
      relationship.isFlowReversed = !relationship.isFlowReversed;
    });
  }

  /** Shapes a line by its handles during a drag (the drag records the undo step). */
  placeRelationshipRoute(relationshipId: string, route: ManualRoute) {
    const relationship = this.relationships.find((candidate) => candidate.id === relationshipId);
    if (relationship) {
      relationship.bend = undefined;
      relationship.route = {
        ...route,
        verticalXs: route.verticalXs.map(Math.round),
        horizontalYs: route.horizontalYs.map(Math.round),
      };
    }
  }

  /** Tidy line: the route with the fewest corners that avoids tables, as one undo step. */
  tidyRelationshipLine(relationshipId: string, route: ManualRoute) {
    const relationship = this.relationships.find((candidate) => candidate.id === relationshipId);
    if (!relationship) {
      return;
    }
    this.arrange("Relationship line tidied", () => {
      this.placeRelationshipRoute(relationshipId, route);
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

/** The preview's diagram for a sample's id; an unknown id opens the online shop. */
export function providePreviewDiagram(diagramId: string, diagramName: string): PreviewDiagram {
  return setContext(contextKey, new PreviewDiagram(previewSampleFor(diagramId), diagramName));
}

export function usePreviewDiagram(): PreviewDiagram {
  return getContext<PreviewDiagram>(contextKey);
}
