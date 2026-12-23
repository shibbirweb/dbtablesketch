// Reset all positions (CV-05.2), the design preview's tidy layout, shared by the preview and the
// core's `layout.auto`, so both canvases lay a diagram out the same way. Referenced tables go on
// the left and the tables that point at them to their right, in columns; within a column the
// order follows the tables each one is linked to, so lines stay short and cross less. A group
// stays together as one block with its own columns inside, and each note goes under the column
// of the table it was nearest to. Pure: positions in, positions out.
import type { Point } from "./route-geometry.ts";
import { groupHeaderHeight, groupPadding } from "./table-geometry.ts";

/** A table as the layout reads it: its place, its width and its group. */
export type LayoutTable = {
  id: string;
  x: number;
  y: number;
  width: number;
  groupId?: string | null;
};
export type LayoutRelationship = { fromTableId: string; toTableId: string };
export type LayoutGroup = { id: string };
export type LayoutNote = { id: string; x: number; y: number; width: number; height: number };

export type LayoutInput<Table extends LayoutTable> = {
  tables: Table[];
  relationships: LayoutRelationship[];
  groups: LayoutGroup[];
  notes: LayoutNote[];
  tableHeight: (table: Table) => number;
  /** Rounds a coordinate to the grid. */
  snap: (position: number) => number;
};

export type LayoutResult = {
  tablePositions: Map<string, Point>;
  notePositions: Map<string, Point>;
};

const tableGapX = 72;
const tableGapY = 36;
const blockGapX = 96;
const blockGapY = 48;
const noteGap = 24;

type Size = { width: number; height: number };

/**
 * Column numbers by relationships: a table that references nothing is in column 0, any other one
 * column after the furthest table it references. Cycles and self-references are cut.
 */
function columnsByReference(itemIds: string[], references: Map<string, Set<string>>) {
  const columns = new Map<string, number>();
  const visiting = new Set<string>();
  function columnOf(itemId: string): number {
    const known = columns.get(itemId);
    if (known !== undefined) {
      return known;
    }
    if (visiting.has(itemId)) {
      return 0;
    }
    visiting.add(itemId);
    const referenced = [...(references.get(itemId) ?? [])].filter(
      (referencedId) => referencedId !== itemId,
    );
    const column =
      referenced.length === 0 ? 0 : 1 + Math.max(...referenced.map((id) => columnOf(id)));
    visiting.delete(itemId);
    columns.set(itemId, column);
    return column;
  }
  for (const itemId of itemIds) {
    columnOf(itemId);
  }
  return columns;
}

/**
 * Orders the items of each column by the average row of the items they are linked to in the
 * column before (a sweep left to right, then one back), so linked items sit level.
 */
function orderedColumns(
  itemIds: string[],
  columns: Map<string, number>,
  links: Map<string, Set<string>>,
  startOrder: (itemId: string) => number,
): string[][] {
  const columnCount = Math.max(0, ...itemIds.map((itemId) => columns.get(itemId) ?? 0)) + 1;
  const ordered: string[][] = Array.from({ length: columnCount }, () => []);
  for (const itemId of [...itemIds].sort(
    (first, second) => startOrder(first) - startOrder(second),
  )) {
    ordered[columns.get(itemId) ?? 0]?.push(itemId);
  }
  const rows = new Map<string, number>();
  const setRows = (column: string[]) =>
    column.forEach((itemId, row) => rows.set(itemId, row / Math.max(1, column.length - 1)));
  ordered.forEach(setRows);
  const sweep = (columnIndexes: number[], neighbourOffset: number) => {
    for (const columnIndex of columnIndexes) {
      const column = ordered[columnIndex];
      if (!column) {
        continue;
      }
      const weight = (itemId: string) => {
        const neighbourRows = [...(links.get(itemId) ?? [])]
          .filter((linkedId) => columns.get(linkedId) === columnIndex + neighbourOffset)
          .map((linkedId) => rows.get(linkedId) ?? 0);
        return neighbourRows.length === 0
          ? (rows.get(itemId) ?? 0)
          : neighbourRows.reduce((sum, row) => sum + row, 0) / neighbourRows.length;
      };
      const weights = new Map(column.map((itemId) => [itemId, weight(itemId)]));
      column.sort((first, second) => (weights.get(first) ?? 0) - (weights.get(second) ?? 0));
      // Sorting a column changes its own rows only, so a sweep over many columns stays linear.
      setRows(column);
    }
  };
  const indexes = ordered.map((_column, index) => index);
  sweep(indexes.slice(1), -1);
  sweep(indexes.slice(0, -1).reverse(), 1);
  return ordered;
}

/** Places sized items in columns, each column's items stacked and centered on the tallest. */
function placeColumns(
  ordered: string[][],
  sizes: Map<string, Size>,
  gapX: number,
  gapY: number,
): Map<string, Point> {
  const columnHeights = ordered.map((column) =>
    column.reduce(
      (total, itemId, index) => total + (sizes.get(itemId)?.height ?? 0) + (index > 0 ? gapY : 0),
      0,
    ),
  );
  const tallest = Math.max(0, ...columnHeights);
  const positions = new Map<string, Point>();
  let x = 0;
  ordered.forEach((column, columnIndex) => {
    const columnWidth = Math.max(0, ...column.map((itemId) => sizes.get(itemId)?.width ?? 0));
    let y = (tallest - (columnHeights[columnIndex] ?? 0)) / 2;
    for (const itemId of column) {
      positions.set(itemId, { x, y });
      y += (sizes.get(itemId)?.height ?? 0) + gapY;
    }
    if (column.length > 0) {
      x += columnWidth + gapX;
    }
  });
  return positions;
}

function addLink(links: Map<string, Set<string>>, from: string, to: string) {
  if (from === to) {
    return;
  }
  links.set(from, (links.get(from) ?? new Set()).add(to));
}

export function tidyLayout<Table extends LayoutTable>(input: LayoutInput<Table>): LayoutResult {
  const { tables, relationships, groups, tableHeight, snap } = input;
  if (tables.length === 0) {
    return { tablePositions: new Map(), notePositions: new Map() };
  }
  const groupIds = new Set(groups.map((group) => group.id));
  const tablesById = new Map(tables.map((table) => [table.id, table]));
  /** A block is a group, or a table in no group. */
  const blockOf = (table: Table) =>
    table.groupId && groupIds.has(table.groupId) ? `group:${table.groupId}` : `table:${table.id}`;
  const startOrder = (tableId: string) => {
    const table = tablesById.get(tableId);
    return table ? table.y * 10_000 + table.x : 0;
  };

  // Inside each block: columns of its tables by their relationships to each other.
  const blockTables = new Map<string, Table[]>();
  for (const table of tables) {
    const blockId = blockOf(table);
    blockTables.set(blockId, [...(blockTables.get(blockId) ?? []), table]);
  }
  const insidePositions = new Map<string, Point>();
  const blockSizes = new Map<string, Size>();
  for (const [blockId, members] of blockTables) {
    const memberIds = new Set(members.map((table) => table.id));
    const references = new Map<string, Set<string>>();
    const links = new Map<string, Set<string>>();
    for (const relationship of relationships) {
      if (memberIds.has(relationship.fromTableId) && memberIds.has(relationship.toTableId)) {
        addLink(references, relationship.fromTableId, relationship.toTableId);
        addLink(links, relationship.fromTableId, relationship.toTableId);
        addLink(links, relationship.toTableId, relationship.fromTableId);
      }
    }
    const ids = members.map((table) => table.id);
    const ordered = orderedColumns(ids, columnsByReference(ids, references), links, startOrder);
    const sizes = new Map(
      members.map((table) => [table.id, { width: table.width, height: tableHeight(table) }]),
    );
    const positions = placeColumns(ordered, sizes, tableGapX, tableGapY);
    const isGroup = blockId.startsWith("group:");
    const offsetX = isGroup ? groupPadding : 0;
    const offsetY = isGroup ? groupPadding + groupHeaderHeight : 0;
    let right = 0;
    let bottom = 0;
    for (const table of members) {
      const position = positions.get(table.id) ?? { x: 0, y: 0 };
      insidePositions.set(table.id, { x: position.x + offsetX, y: position.y + offsetY });
      right = Math.max(right, position.x + table.width);
      bottom = Math.max(bottom, position.y + tableHeight(table));
    }
    blockSizes.set(blockId, {
      width: right + offsetX * 2,
      height: bottom + offsetY + (isGroup ? groupPadding : 0),
    });
  }

  // The blocks: columns by the relationships between their tables.
  const blockIds = [...blockTables.keys()];
  const blockReferences = new Map<string, Set<string>>();
  const blockLinks = new Map<string, Set<string>>();
  for (const relationship of relationships) {
    const fromTable = tablesById.get(relationship.fromTableId);
    const toTable = tablesById.get(relationship.toTableId);
    if (fromTable && toTable) {
      addLink(blockReferences, blockOf(fromTable), blockOf(toTable));
      addLink(blockLinks, blockOf(fromTable), blockOf(toTable));
      addLink(blockLinks, blockOf(toTable), blockOf(fromTable));
    }
  }
  const blockStartOrder = (blockId: string) =>
    Math.min(...(blockTables.get(blockId) ?? []).map((table) => startOrder(table.id)));
  const orderedBlocks = orderedColumns(
    blockIds,
    columnsByReference(blockIds, blockReferences),
    blockLinks,
    blockStartOrder,
  );
  const blockPositions = placeColumns(orderedBlocks, blockSizes, blockGapX, blockGapY);

  // The layout starts where the diagram's top-left table was, on the grid.
  const originX = Math.min(...tables.map((table) => table.x));
  const originY = Math.min(...tables.map((table) => table.y));
  const tablePositions = new Map<string, Point>();
  for (const table of tables) {
    const block = blockPositions.get(blockOf(table)) ?? { x: 0, y: 0 };
    const inside = insidePositions.get(table.id) ?? { x: 0, y: 0 };
    tablePositions.set(table.id, {
      x: snap(originX + block.x + inside.x),
      y: snap(originY + block.y + inside.y),
    });
  }

  // Notes: under the column of blocks holding the table each note was nearest to, at that
  // table's x, one below the other.
  const nearestTable = (note: LayoutNote) => {
    const noteCenter = { x: note.x + note.width / 2, y: note.y + note.height / 2 };
    const distance = (table: Table) =>
      Math.hypot(
        table.x + table.width / 2 - noteCenter.x,
        table.y + tableHeight(table) / 2 - noteCenter.y,
      );
    return tables.reduce<Table | undefined>(
      (nearest, table) => (!nearest || distance(table) < distance(nearest) ? table : nearest),
      undefined,
    );
  };
  const columnBottoms = orderedBlocks.map((column) =>
    Math.max(
      0,
      ...column.map(
        (blockId) => (blockPositions.get(blockId)?.y ?? 0) + (blockSizes.get(blockId)?.height ?? 0),
      ),
    ),
  );
  const notePositions = new Map<string, Point>();
  for (const note of input.notes) {
    const table = nearestTable(note);
    const blockId = table ? blockOf(table) : undefined;
    const columnIndex = Math.max(
      0,
      orderedBlocks.findIndex((column) => (blockId ? column.includes(blockId) : false)),
    );
    const noteY = (columnBottoms[columnIndex] ?? 0) + blockGapY;
    columnBottoms[columnIndex] = noteY + note.height + noteGap - blockGapY;
    notePositions.set(note.id, {
      x: snap(table ? (tablePositions.get(table.id)?.x ?? originX) : originX),
      y: snap(originY + noteY),
    });
  }
  return { tablePositions, notePositions };
}
