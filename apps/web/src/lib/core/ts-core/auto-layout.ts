// Reset all positions (`layout.auto`, CV-05.2): the operations that move every table and note to
// the tidy layout by relationships and put every line back on its automatic route. The layout is
// the design preview's (`features/canvas-ui/auto-layout.ts`, pure, shared so both canvases lay a
// diagram out alike); this file reads the document into it and turns its answer into operations.
// Table heights are the light index's, with the session's view options (comments shown or not).
import type { Diagram, Id, Layout, Operation, SchemaSection } from "@dbtablesketch/core-protocol";

import { tidyLayout } from "#lib/features/canvas-ui/auto-layout.ts";

import { CoreFailure } from "./core-failure";
import { defaultTableWidth } from "./defaults";
import { defaultNoteSize, tableHeight, type ViewOptions } from "./geometry";

/** A request's `snap_step`: a number above 0, or null when it is null or left out. */
export function requireSnapStep(value: unknown): number | null {
  const snapStep = value ?? null;
  if (snapStep !== null && !(typeof snapStep === "number" && snapStep > 0)) {
    throw new CoreFailure("invalid_request", "snap_step must be a number above 0 or null");
  }
  return snapStep;
}

export type ObjectPosition = { id: Id; x: number; y: number };

/**
 * Where the tidy layout puts every table that is not locked (TB-14.1) and every note, rounded to
 * `snapStep` (whole units when null). Empty without tables. An import is laid out by it too
 * (CV-06.3).
 */
export function tidyPositions(
  schema: SchemaSection,
  layout: Layout,
  view: ViewOptions,
  snapStep: number | null,
): ObjectPosition[] {
  if (schema.tables.length === 0) {
    return [];
  }
  const tables = schema.tables.map((table) => {
    const tableLayout = layout.tables[table.id];
    return {
      id: table.id,
      x: tableLayout?.x ?? 0,
      y: tableLayout?.y ?? 0,
      width: tableLayout?.width ?? defaultTableWidth,
      groupId: table.group_id,
      height: tableHeight(table, tableLayout?.collapsed ?? false, view),
      isLocked: tableLayout?.locked ?? false,
    };
  });
  const notes = schema.notes.map((note) => {
    const noteLayout = layout.notes[note.id];
    return {
      id: note.id,
      x: noteLayout?.x ?? 0,
      y: noteLayout?.y ?? 0,
      width: noteLayout?.width ?? defaultNoteSize.width,
      height: noteLayout?.height ?? defaultNoteSize.height,
    };
  });
  const tidied = tidyLayout({
    tables,
    relationships: schema.relationships.map((relationship) => ({
      fromTableId: relationship.from.table_id,
      toTableId: relationship.to.table_id,
    })),
    groups: schema.groups.map((group) => ({ id: group.id })),
    notes,
    tableHeight: (table) => table.height,
    snap: (position) =>
      snapStep ? Math.round(position / snapStep) * snapStep : Math.round(position),
  });

  const moves: ObjectPosition[] = [];
  for (const table of tables) {
    const position = tidied.tablePositions.get(table.id);
    if (position && !table.isLocked) {
      moves.push({ id: table.id, x: Math.round(position.x), y: Math.round(position.y) });
    }
  }
  for (const note of notes) {
    const position = tidied.notePositions.get(note.id);
    if (position) {
      moves.push({ id: note.id, x: Math.round(position.x), y: Math.round(position.y) });
    }
  }
  return moves;
}

/**
 * Moves every table and note to its place in the tidy layout and resets every line with a bend or
 * a route, as the preview's `resetAllPositions` does. Empty for a diagram with no tables.
 */
export function autoLayoutOperations(
  document: Diagram,
  view: ViewOptions,
  snapStep: number | null,
): Operation[] {
  const { schema, layout } = document;
  if (schema.tables.length === 0) {
    return [];
  }
  const moves = tidyPositions(schema, layout, view, snapStep);
  const operations: Operation[] = moves.length > 0 ? [{ op: "layout.move", moves }] : [];
  for (const relationship of schema.relationships) {
    const relationshipLayout = layout.relationships[relationship.id];
    if (relationshipLayout?.bend || relationshipLayout?.route) {
      operations.push({ op: "layout.route", id: relationship.id, route: null });
    }
  }
  return operations;
}
