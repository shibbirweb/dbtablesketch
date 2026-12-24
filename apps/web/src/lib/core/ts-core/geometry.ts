// Sizes the core reports in the light index (09-core-interface.md, index.get). Table height is
// computed from its columns, never stored (06-data-model.md, Layout). The header and row heights
// are the canvas's own (34 and 26, 11-ui-architecture.md, Performance rules), so culling, fit to
// view, the lasso and the minimap see the boxes the canvas draws. With Show comments (`view.set`,
// CO-12.3) every comment adds one line of 18 under its header or row.
import type { Diagram, Id, IndexEntry, Table } from "@dbtablesketch/core-protocol";

import { defaultTableWidth } from "./defaults";
import { shownSchemaName } from "./schema-names";

export const tableHeaderHeight = 34;
export const columnRowHeight = 26;
export const commentLineHeight = 18;
export const defaultNoteSize = { width: 220, height: 140 };
export const defaultGroupSize = { width: 400, height: 300 };
const noteNameLength = 40;

/** View options from `view.set` that change drawn sizes; kept for the session, not saved. */
export type ViewOptions = { showComments: boolean };
export const defaultViewOptions: ViewOptions = { showComments: false };

export function tableHeight(
  table: Table,
  collapsed: boolean,
  view: ViewOptions = defaultViewOptions,
): number {
  if (collapsed) {
    return tableHeaderHeight;
  }
  // A table without columns is its header alone, as the design preview draws it (CV-19).
  const rows = table.columns.length * columnRowHeight;
  if (!view.showComments) {
    return tableHeaderHeight + rows;
  }
  const commentLines =
    (table.comment ? 1 : 0) + table.columns.filter((column) => column.comment).length;
  return tableHeaderHeight + rows + commentLines * commentLineHeight;
}

/**
 * A table's height with only its primary and foreign key columns, as Keys only draws it (CV-22);
 * the header alone when collapsed. Key columns come from `isForeignKeyColumn`.
 */
export function keyColumnsHeight(
  table: Table,
  collapsed: boolean,
  isForeignKeyColumn: (columnId: Id) => boolean,
  view: ViewOptions = defaultViewOptions,
): number {
  if (collapsed) {
    return tableHeaderHeight;
  }
  const keyColumns = table.columns.filter(
    (column) => column.primary_key || isForeignKeyColumn(column.id),
  );
  const commentLine = (comment: string) => (view.showComments && comment ? commentLineHeight : 0);
  return keyColumns.reduce(
    (height, column) => height + columnRowHeight + commentLine(column.comment),
    tableHeaderHeight + commentLine(table.comment),
  );
}

/** The columns of a table that a relationship's `from` side names: its foreign keys. */
function foreignKeyColumnsOf(document: Diagram, tableId: Id): ReadonlySet<Id> {
  const columnIds = new Set<Id>();
  for (const relationship of document.schema.relationships) {
    if (relationship.from.table_id === tableId) {
      for (const columnId of relationship.from.column_ids) {
        columnIds.add(columnId);
      }
    }
  }
  return columnIds;
}

/** A note's index name: the first line of its text, cut to 40 characters. */
export function noteIndexName(content: string): string {
  return (content.split("\n")[0] ?? "").slice(0, noteNameLength);
}

/**
 * The index entry of a table, group or note; null for other ids and for missing objects. Only
 * what the canvas shows passes `view`; sizes saved in the document never depend on it.
 */
export function indexEntryFor(
  document: Diagram,
  id: Id,
  view: ViewOptions = defaultViewOptions,
): IndexEntry | null {
  const table = document.schema.tables.find((candidate) => candidate.id === id);
  if (table) {
    const layout = document.layout.tables[id];
    const foreignKeyColumns = foreignKeyColumnsOf(document, id);
    return {
      id,
      kind: "table",
      name: table.name,
      schema_name: shownSchemaName(document, table.schema_id),
      x: layout?.x ?? 0,
      y: layout?.y ?? 0,
      w: layout?.width ?? defaultTableWidth,
      h: tableHeight(table, layout?.collapsed ?? false, view),
      group_id: table.group_id,
      color: table.color,
      collapsed: layout?.collapsed ?? false,
      locked: layout?.locked ?? false,
      column_count: table.columns.length,
      keys_h: keyColumnsHeight(
        table,
        layout?.collapsed ?? false,
        (columnId) => foreignKeyColumns.has(columnId),
        view,
      ),
    };
  }
  const group = document.schema.groups.find((candidate) => candidate.id === id);
  if (group) {
    const layout = document.layout.groups[id];
    return {
      id,
      kind: "group",
      name: group.name,
      schema_name: null,
      x: layout?.x ?? 0,
      y: layout?.y ?? 0,
      w: layout?.width ?? defaultGroupSize.width,
      h: layout?.collapsed ? tableHeaderHeight : (layout?.height ?? defaultGroupSize.height),
      group_id: null,
      color: group.color,
      collapsed: layout?.collapsed ?? false,
      locked: false,
      column_count: 0,
      keys_h: 0,
    };
  }
  const note = document.schema.notes.find((candidate) => candidate.id === id);
  if (note) {
    const layout = document.layout.notes[id];
    return {
      id,
      kind: "note",
      name: noteIndexName(note.content),
      schema_name: null,
      x: layout?.x ?? 0,
      y: layout?.y ?? 0,
      w: layout?.width ?? defaultNoteSize.width,
      h: layout?.height ?? defaultNoteSize.height,
      group_id: note.group_id,
      color: note.color,
      collapsed: false,
      locked: false,
      column_count: 0,
      keys_h: 0,
    };
  }
  return null;
}
