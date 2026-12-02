// The Tables list's rows and its virtual window (PF-01.3; 11-ui-architecture.md, Performance
// rules): the list is a flat run of rows, a group's folder header followed by its tables, then
// the tables in no group, as the design preview lists them (GR-10). Only the rows in view, and a
// few around them, are in the page; the rest are space worked out from each row's height, as
// measured once drawn or estimated until then.
import type { Id, IndexEntry } from "@dbtablesketch/core-protocol";

export type GroupRow = {
  kind: "group";
  key: string;
  group: IndexEntry;
  /** The group's tables shown in the list (the ones matching the search). */
  tableCount: number;
  /** The folder's place among the folders listed, for dragging it (GR-10.1). */
  folderIndex: number;
  isOpen: boolean;
};

export type TableRow = {
  kind: "table";
  key: string;
  table: IndexEntry;
  /** The group whose folder holds the row, or null for tables in no group. */
  groupId: Id | null;
  /** The first table of its folder (or of the tables in no group). */
  isFirstInBlock: boolean;
};

export type ListRow = GroupRow | TableRow;

/** Row heights until a row is measured: a folder header and a closed table, in pixels. */
export const estimatedRowHeights = { group: 33, table: 37 } as const;

/**
 * The rows, as the design preview lists them: each group with tables (with the search, matching
 * tables) as a folder, its tables under it unless it is closed (a search opens every folder),
 * then the tables in no group. `matchingTableIds` is null without a search.
 */
export function buildListRows(
  groups: readonly IndexEntry[],
  tables: readonly IndexEntry[],
  matchingTableIds: ReadonlySet<Id> | null,
  closedGroupIds: ReadonlySet<Id>,
): ListRow[] {
  const isSearching = matchingTableIds !== null;
  const groupIds = new Set(groups.map((group) => group.id));
  const tablesByGroup = new Map<Id, IndexEntry[]>();
  const ungroupedTables: IndexEntry[] = [];
  for (const table of tables) {
    if (matchingTableIds && !matchingTableIds.has(table.id)) {
      continue;
    }
    if (table.group_id && groupIds.has(table.group_id)) {
      const groupTables = tablesByGroup.get(table.group_id);
      if (groupTables) {
        groupTables.push(table);
      } else {
        tablesByGroup.set(table.group_id, [table]);
      }
    } else {
      ungroupedTables.push(table);
    }
  }
  const rows: ListRow[] = [];
  let folderIndex = 0;
  for (const group of groups) {
    const groupTables = tablesByGroup.get(group.id);
    if (!groupTables) {
      continue;
    }
    const isOpen = isSearching || !closedGroupIds.has(group.id);
    rows.push({
      kind: "group",
      key: `group:${group.id}`,
      group,
      tableCount: groupTables.length,
      folderIndex,
      isOpen,
    });
    folderIndex += 1;
    if (isOpen) {
      groupTables.forEach((table, position) => {
        rows.push({
          kind: "table",
          key: table.id,
          table,
          groupId: group.id,
          isFirstInBlock: position === 0,
        });
      });
    }
  }
  ungroupedTables.forEach((table, position) => {
    rows.push({
      kind: "table",
      key: table.id,
      table,
      groupId: null,
      isFirstInBlock: position === 0,
    });
  });
  return rows;
}

/**
 * Where each row starts, from the top of the list: `offsets[n]` is row n's top and the last
 * entry is the list's whole height.
 */
export function rowOffsets(rows: readonly ListRow[], heightOf: (row: ListRow) => number): number[] {
  const offsets = new Array<number>(rows.length + 1);
  offsets[0] = 0;
  for (let position = 0; position < rows.length; position++) {
    offsets[position + 1] = offsets[position]! + heightOf(rows[position]!);
  }
  return offsets;
}

/** The row at a distance from the top of the list (the last row below the end). */
export function rowAt(offsets: readonly number[], distance: number): number {
  let low = 0;
  let high = offsets.length - 2;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (offsets[middle]! <= distance) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return Math.max(0, low);
}

/**
 * The rows to draw for a scroll position: those in view and `overscan` more on each side, as
 * `[start, end)`.
 */
export function visibleRows(
  offsets: readonly number[],
  scrollTop: number,
  viewHeight: number,
  overscan: number,
): { start: number; end: number } {
  const rowCount = offsets.length - 1;
  if (rowCount <= 0) {
    return { start: 0, end: 0 };
  }
  const first = rowAt(offsets, scrollTop);
  const last = rowAt(offsets, scrollTop + Math.max(viewHeight, 1));
  return {
    start: Math.max(0, first - overscan),
    end: Math.min(rowCount, last + overscan + 1),
  };
}

/** The folder header row of a table row's group, for drawing it pinned above its tables. */
export function groupRowOf(rows: readonly ListRow[], position: number): number | null {
  const row = rows[position];
  if (!row || row.kind === "group" || row.groupId === null) {
    return null;
  }
  for (let candidate = position - 1; candidate >= 0; candidate--) {
    if (rows[candidate]!.kind === "group") {
      return candidate;
    }
  }
  return null;
}
