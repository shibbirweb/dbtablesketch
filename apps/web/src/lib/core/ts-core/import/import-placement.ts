// Where an import goes (CV-06): laid out by its relationships as Reset all positions lays a diagram
// out, and placed as one block beside the tables on the canvas it links to, else right of the whole
// diagram. Both happen when the import is applied, since table heights depend on the session's view
// (D12 of the import-into-diagram plan).
import type { Diagram, Id, Relationship } from "@dbtablesketch/core-protocol";

import { tidyPositions } from "../auto-layout";
import { defaultTableWidth } from "../defaults";
import {
  defaultGroupSize,
  defaultNoteSize,
  tableHeaderHeight,
  tableHeight,
  type ViewOptions,
} from "../geometry";
import type { ParsedImport } from "./importer";
import { firstImportPosition } from "./parse-import";

/** The space between an import and what it stands beside (D13). */
const importGap = 80;

type Position = { x: number; y: number };
type Box = { left: number; top: number; right: number; bottom: number };
type DiagramContent = Pick<Diagram, "schema" | "layout">;

/**
 * The import with its tables laid out by their relationships (CV-06.3). Our own files keep their
 * positions (IM-11.3).
 */
export function layOutImport(
  parsed: ParsedImport,
  view: ViewOptions,
  snapStep: number | null,
): ParsedImport {
  if (parsed.format === "dbtablesketch") {
    return parsed;
  }
  const { schema, layout } = parsed.payload;
  const tables = { ...layout.tables };
  for (const { id, x, y } of tidyPositions(schema, layout, view, snapStep)) {
    const tableLayout = tables[id];
    if (tableLayout) {
      tables[id] = { ...tableLayout, x, y };
    }
  }
  return { ...parsed, payload: { ...parsed.payload, layout: { ...layout, tables } } };
}

/**
 * The boxes of every table, group and note as the canvas draws them, by id: the sizes of
 * `indexEntryFor`, in one pass.
 */
function boxesOf({ schema, layout }: DiagramContent, view: ViewOptions): Map<Id, Box> {
  const boxes = new Map<Id, Box>();
  const addBox = (id: Id, place: Position | undefined, width: number, height: number) => {
    const { x, y } = place ?? { x: 0, y: 0 };
    boxes.set(id, { left: x, top: y, right: x + width, bottom: y + height });
  };
  for (const table of schema.tables) {
    const place = layout.tables[table.id];
    const height = tableHeight(table, place?.collapsed ?? false, view);
    addBox(table.id, place, place?.width ?? defaultTableWidth, height);
  }
  for (const { id } of schema.groups) {
    const place = layout.groups[id];
    const { width, height } = place ?? defaultGroupSize;
    addBox(id, place, width, place?.collapsed ? tableHeaderHeight : height);
  }
  for (const { id } of schema.notes) {
    const place = layout.notes[id];
    const { width, height } = place ?? defaultNoteSize;
    addBox(id, place, width, height);
  }
  return boxes;
}

/** The box around all the boxes; null without any. */
function boxAround(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) {
    return null;
  }
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    top: Math.min(...boxes.map((box) => box.top)),
    right: Math.max(...boxes.map((box) => box.right)),
    bottom: Math.max(...boxes.map((box) => box.bottom)),
  };
}

type PlacementInput = {
  document: Diagram;
  /** The import, already laid out. */
  parsed: ParsedImport;
  /** The relationships to tables on the canvas (`linksToDiagram`). */
  links: readonly Relationship[];
  /** What Override deletes. */
  leaveOut: ReadonlySet<Id>;
  view: ViewOptions;
  snapStep: number | null;
};

/**
 * Where the top left corner of the import's block goes. It moves by whole grid steps, away from
 * what it stands beside, so positions on the grid stay on it and the space is the gap or up to one
 * step more.
 */
export function importPosition(input: PlacementInput): Position {
  const { document, parsed, links, leaveOut, view, snapStep } = input;
  const block = boxAround([...boxesOf(parsed.payload, view).values()]);
  if (!block) {
    return firstImportPosition;
  }
  const step = snapStep ?? 1;
  const movedTo = (target: number, from: number, round: (steps: number) => number) =>
    from + round((target - from) / step) * step;
  const across = (target: number, round = Math.round) => movedTo(target, block.left, round);
  const down = (target: number, round = Math.round) => movedTo(target, block.top, round);

  const canvasBoxes = boxesOf(document, view);
  for (const id of leaveOut) {
    canvasBoxes.delete(id);
  }
  const boxes = [...canvasBoxes.values()];
  const diagramBox = boxAround(boxes);
  if (!diagramBox) {
    return { x: across(firstImportPosition.x), y: down(firstImportPosition.y) };
  }
  const linkedIds = new Set(links.map((link) => link.to.table_id));
  const linked = boxAround([...linkedIds].flatMap((id) => canvasBoxes.get(id) ?? []));
  if (linked) {
    const width = block.right - block.left;
    const height = block.bottom - block.top;
    const isFree = ({ x, y }: Position) =>
      boxes.every(
        (box) =>
          box.right <= x || box.left >= x + width || box.bottom <= y || box.top >= y + height,
      );
    const besideLinked: Position[] = [
      { x: across(linked.right + importGap, Math.ceil), y: down(linked.top) },
      { x: across(linked.left), y: down(linked.bottom + importGap, Math.ceil) },
      { x: across(linked.left - importGap - width, Math.floor), y: down(linked.top) },
      { x: across(linked.left), y: down(linked.top - importGap - height, Math.floor) },
    ];
    const free = besideLinked.find(isFree);
    if (free) {
      return free;
    }
  }
  return { x: across(diagramBox.right + importGap, Math.ceil), y: down(diagramBox.top) };
}
