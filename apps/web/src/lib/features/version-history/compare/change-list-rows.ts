// The rows of compare mode's list (VH-08.1), made once from the changes the bar counts (VH-08.3):
// each table that differs with what changed in it below it, then enums, groups and notes under
// headings of their own. A row holds no words: those are made for the drawn rows only
// (`change-words.ts`), as an answer can hold tens of thousands of changes.
import type { ChangeMark } from "#lib/features/canvas-ui/change-marks.ts";
import { rowOffsets, visibleRows } from "#lib/features/shell/virtual-window.ts";

import type { Comparison, DifferentObject } from "./compare-marks.ts";

export type ListSection = "tables" | "enums" | "groups" | "notes";

/** The object of a row, by the ids it has in the files. */
export type ListedObject = Pick<DifferentObject, "kind" | "id" | "table_id">;

export type ObjectRow = {
  type: "object";
  key: string;
  object: ListedObject;
  /** As on the canvas; null for a table that is the same, or that only a relationship changed at. */
  mark: ChangeMark | null;
  /** Whether it is drawn below its table. */
  isInTable: boolean;
  /** Its place among the counted changes; null for a table that is not counted itself (D8). */
  changeIndex: number | null;
};

export type ChangeListRow = { type: "heading"; key: string; section: ListSection } | ObjectRow;

/** The order of what is below a table. */
const kindsInTable: readonly DifferentObject["kind"][] = [
  "column",
  "index",
  "check",
  "relationship",
];

/** The kinds that are in no table, each with its heading, in the list's order. */
const otherSections = [
  ["enums", "enum"],
  ["groups", "group"],
  ["notes", "note"],
] as const satisfies readonly (readonly [ListSection, DifferentObject["kind"]])[];

export function changeListRows(
  { document, marks, changes, drawnIdOf }: Comparison,
  isUnchangedShown: boolean,
): ChangeListRow[] {
  const { tables, relationships } = document.schema;
  const foreignKeyTableIds = new Map(relationships.map((line) => [line.id, line.from.table_id]));

  /** The table a change is listed below: a relationship's is the one with the foreign key. */
  function listedTableId(object: DifferentObject): string | undefined {
    return object.kind === "relationship"
      ? foreignKeyTableIds.get(drawnIdOf(object))
      : object.table_id;
  }

  const rowOf = (changeIndex: number, isInTable: boolean): ObjectRow => {
    const { object, mark } = changes[changeIndex]!;
    return {
      type: "object",
      key: `change-${changeIndex}`,
      object,
      mark,
      isInTable,
      changeIndex,
    };
  };

  const changeIndexOfTable = new Map<string, number>();
  const changeIndexesInTable = new Map<string, number[]>();
  const changeIndexesByKind = new Map<DifferentObject["kind"], number[]>();
  changes.forEach(({ object }, changeIndex) => {
    if (object.kind === "table") {
      changeIndexOfTable.set(drawnIdOf(object), changeIndex);
      return;
    }
    const tableId = listedTableId(object);
    if (tableId !== undefined) {
      addToList(changeIndexesInTable, tableId, changeIndex);
    } else {
      addToList(changeIndexesByKind, object.kind, changeIndex);
    }
  });

  const tableRows = tables.flatMap((table): ObjectRow[] => {
    const changeIndex = changeIndexOfTable.get(table.id);
    const innerIndexes = changeIndexesInTable.get(table.id) ?? [];
    const mark = marks.table.get(table.id) ?? null;
    if (mark === null && innerIndexes.length === 0 && !isUnchangedShown) {
      return [];
    }
    const tableRow: ObjectRow =
      changeIndex !== undefined
        ? rowOf(changeIndex, false)
        : {
            type: "object",
            key: `table-${table.id}`,
            object: { kind: "table", id: table.id },
            mark,
            isInTable: false,
            changeIndex: null,
          };
    if (innerIndexes.length === 0) {
      return [tableRow];
    }
    // Columns stand in the table's order, a removed one at its old place.
    const columnPositions = new Map(table.columns.map((column, position) => [column.id, position]));
    const orderOf = (innerIndex: number): number => {
      const { object } = changes[innerIndex]!;
      const position = object.kind === "column" ? columnPositions.get(drawnIdOf(object)) : 0;
      return kindsInTable.indexOf(object.kind) * table.columns.length + (position ?? 0);
    };
    return [
      tableRow,
      ...innerIndexes
        .map((innerIndex) => ({ innerIndex, order: orderOf(innerIndex) }))
        .sort((first, second) => first.order - second.order)
        .map(({ innerIndex }) => rowOf(innerIndex, true)),
    ];
  });

  const headingOf = (section: ListSection): ChangeListRow => ({
    type: "heading",
    key: `heading-${section}`,
    section,
  });
  const rows: ChangeListRow[] = tableRows.length > 0 ? [headingOf("tables"), ...tableRows] : [];
  for (const [section, kind] of otherSections) {
    const changeIndexes = changeIndexesByKind.get(kind);
    if (changeIndexes) {
      rows.push(headingOf(section));
      for (const changeIndex of changeIndexes) {
        rows.push(rowOf(changeIndex, false));
      }
    }
  }
  return rows;
}

function addToList<Key>(lists: Map<Key, number[]>, key: Key, changeIndex: number): void {
  const list = lists.get(key);
  if (list) {
    list.push(changeIndex);
  } else {
    lists.set(key, [changeIndex]);
  }
}

// --- The rows near the view, as in the Issues panel (PF-01.3, `issues-window.ts`) ---

/** A row's height until it is measured: one line. */
export const estimatedRowHeight = 37;
/** Up to this many rows are all drawn, so find in page reaches them. */
const rowsDrawnWhole = 80;
const overscanRows = 6;

export type ListWindow = {
  /** The rows drawn, `[start, end)`. */
  start: number;
  end: number;
  spaceAbove: number;
  spaceBelow: number;
};

/** Where each row starts; the last entry is the height of them all. */
export function listOffsets(
  rows: readonly ChangeListRow[],
  measuredHeights: ReadonlyMap<string, number>,
): number[] {
  return rowOffsets(rows, (row) => measuredHeights.get(row.key) ?? estimatedRowHeight);
}

export function listWindow(
  offsets: readonly number[],
  scrollTop: number,
  viewHeight: number,
): ListWindow {
  const rowCount = offsets.length - 1;
  if (rowCount <= rowsDrawnWhole) {
    return { start: 0, end: rowCount, spaceAbove: 0, spaceBelow: 0 };
  }
  const { start, end } = visibleRows(offsets, scrollTop, viewHeight, overscanRows);
  return {
    start,
    end,
    spaceAbove: offsets[start]!,
    spaceBelow: offsets[rowCount]! - offsets[end]!,
  };
}
