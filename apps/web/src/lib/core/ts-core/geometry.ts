// Sizes the core reports in the light index (09-core-interface.md, index.get). Table height is
// computed from its columns, never stored (06-data-model.md, Layout). The header and row heights
// are the canvas's own (34 and 26, 11-ui-architecture.md, Performance rules), so culling, fit to
// view, the lasso and the minimap see the boxes the canvas draws.
import type { Diagram, Id, IndexEntry, Table } from "@dbtablesketch/core-protocol";

import { defaultTableWidth } from "./defaults";

export const tableHeaderHeight = 34;
export const columnRowHeight = 26;
export const defaultNoteSize = { width: 220, height: 140 };
export const defaultGroupSize = { width: 400, height: 300 };
const noteNameLength = 40;

export function tableHeight(table: Table, collapsed: boolean): number {
  if (collapsed) {
    return tableHeaderHeight;
  }
  return tableHeaderHeight + Math.max(table.columns.length, 1) * columnRowHeight;
}

/** A note's index name: the first line of its text, cut to 40 characters. */
export function noteIndexName(content: string): string {
  return (content.split("\n")[0] ?? "").slice(0, noteNameLength);
}

/** The index entry of a table, group or note; null for other ids and for missing objects. */
export function indexEntryFor(document: Diagram, id: Id): IndexEntry | null {
  const table = document.schema.tables.find((candidate) => candidate.id === id);
  if (table) {
    const layout = document.layout.tables[id];
    return {
      id,
      kind: "table",
      name: table.name,
      x: layout?.x ?? 0,
      y: layout?.y ?? 0,
      w: layout?.width ?? defaultTableWidth,
      h: tableHeight(table, layout?.collapsed ?? false),
      group_id: table.group_id,
    };
  }
  const group = document.schema.groups.find((candidate) => candidate.id === id);
  if (group) {
    const layout = document.layout.groups[id];
    return {
      id,
      kind: "group",
      name: group.name,
      x: layout?.x ?? 0,
      y: layout?.y ?? 0,
      w: layout?.width ?? defaultGroupSize.width,
      h: layout?.collapsed ? tableHeaderHeight : (layout?.height ?? defaultGroupSize.height),
      group_id: null,
    };
  }
  const note = document.schema.notes.find((candidate) => candidate.id === id);
  if (note) {
    const layout = document.layout.notes[id];
    return {
      id,
      kind: "note",
      name: noteIndexName(note.content),
      x: layout?.x ?? 0,
      y: layout?.y ?? 0,
      w: layout?.width ?? defaultNoteSize.width,
      h: layout?.height ?? defaultNoteSize.height,
      group_id: note.group_id,
    };
  }
  return null;
}
