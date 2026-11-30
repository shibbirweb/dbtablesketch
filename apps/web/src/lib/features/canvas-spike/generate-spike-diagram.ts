// SPIKE-01 (#305): a generated diagram of any size for the canvas measurements. Realistic shape:
// 5 to 20 columns per table, foreign keys mostly to nearby tables, some to a few hub tables
// (users, accounts) far away and some to random tables, a quarter of the tables in groups and a
// few collapsed tables. The same seed always gives the same diagram, so runs can be compared.
import type {
  Column,
  Diagram,
  Group,
  Layout,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";

/** The core's sizes (ts-core/geometry.ts), so the layout leaves room for every table. */
const coreHeaderHeight = 40;
const coreRowHeight = 28;
const tableWidth = 240;
const columnGap = 120;
const rowGap = 90;
const groupPadding = 20;
const groupHeaderHeight = 30;
/** Grid cells per group block: 4 tables across, 3 down. */
const groupBlockColumns = 4;
const groupBlockRows = 3;

export const spikeTableColors = ["#2563eb", "#0d9488", "#d97706", "#e11d48", "#7c3aed", "#16a34a"];

const hubTableNames = ["users", "accounts", "organizations", "products", "orders", "countries"];
const nameWords = [
  "invoice", "payment", "shipment", "customer", "address", "product", "category", "review",
  "coupon", "warehouse", "supplier", "employee", "department", "project", "task", "comment",
  "session", "audit", "setting", "message", "channel", "ticket", "refund", "tax", "currency",
  "region", "store", "inventory", "price", "discount", "subscription", "plan", "feature",
];
const columnWords = [
  "name", "title", "status", "email", "phone", "amount", "total", "quantity", "note", "code",
  "slug", "description", "starts_at", "ends_at", "created_at", "updated_at", "deleted_at",
  "is_active", "sort_order", "price", "currency", "country", "city", "postal_code", "token",
];
const columnTypes = [
  { name: "varchar", params: [255] },
  { name: "text", params: [] },
  { name: "int", params: [] },
  { name: "bigint", params: [] },
  { name: "decimal", params: [10, 2] },
  { name: "boolean", params: [] },
  { name: "timestamp", params: [] },
  { name: "date", params: [] },
  { name: "json", params: [] },
];

/** A small seeded random number generator (mulberry32), so diagrams repeat exactly. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A UUIDv7-shaped id from a counter (the file format expects UUIDs). */
function idFromCounter(counter: number): string {
  const hex = counter.toString(16).padStart(20, "0");
  return `0190a000-${hex.slice(0, 4)}-7${hex.slice(4, 7)}-8${hex.slice(7, 10)}-${hex.slice(10, 20)}aa`;
}

export type SpikeDiagramSummary = {
  tables: number;
  columns: number;
  relationships: number;
  groups: number;
  collapsedTables: number;
  width: number;
  height: number;
};

export function generateSpikeDiagram(
  tableCount: number,
  seed = 305,
): { diagram: Diagram; summary: SpikeDiagramSummary } {
  const random = seededRandom(seed + tableCount);
  let counter = 1;
  const nextId = () => idFromCounter(counter++);
  const pick = <Value>(values: readonly Value[]): Value =>
    values[Math.floor(random() * values.length)]!;

  const tables: Table[] = [];
  const relationships: Relationship[] = [];
  const groups: Group[] = [];
  const layout: Layout = { tables: {}, groups: {}, notes: {}, relationships: {} };

  // Grid of cells, wider than tall like a screen. Cell (column, row) holds table index.
  const gridColumns = Math.max(groupBlockColumns, Math.ceil(Math.sqrt(tableCount * 1.8)));
  const gridRows = Math.ceil(tableCount / gridColumns);

  // Columns first, so row heights are known before placing.
  const columnCounts: number[] = [];
  for (let index = 0; index < tableCount; index++) {
    columnCounts.push(5 + Math.floor(random() * 16));
  }

  // Foreign keys: for each table, which earlier-or-any table each key points at.
  const cellOf = (index: number) => ({ column: index % gridColumns, row: Math.floor(index / gridColumns) });
  const indexOf = (column: number, row: number) => row * gridColumns + column;
  const foreignKeyTargets: number[][] = [];
  for (let index = 0; index < tableCount; index++) {
    const targets: number[] = [];
    const roll = random();
    const keyCount = index < hubTableNames.length ? 0 : roll < 0.15 ? 0 : roll < 0.55 ? 1 : roll < 0.85 ? 2 : 3;
    for (let keyIndex = 0; keyIndex < keyCount; keyIndex++) {
      const kind = random();
      let target: number;
      if (kind < 0.15) {
        target = Math.floor(random() * Math.min(hubTableNames.length, tableCount));
      } else if (kind < 0.3) {
        target = Math.floor(random() * tableCount);
      } else {
        const { column, row } = cellOf(index);
        const targetColumn = Math.min(gridColumns - 1, Math.max(0, column + Math.floor(random() * 7) - 3));
        const targetRow = Math.min(gridRows - 1, Math.max(0, row + Math.floor(random() * 5) - 2));
        target = Math.min(tableCount - 1, indexOf(targetColumn, targetRow));
      }
      if (target !== index && !targets.includes(target)) {
        targets.push(target);
      }
    }
    foreignKeyTargets.push(targets);
    // Foreign key columns count toward the table's 5 to 20 columns, but never push it past 20.
    columnCounts[index] = Math.min(20, Math.max(columnCounts[index]!, targets.length + 2));
  }

  const rowHeights: number[] = Array.from({ length: gridRows }, () => 0);
  for (let index = 0; index < tableCount; index++) {
    const { row } = cellOf(index);
    rowHeights[row] = Math.max(rowHeights[row]!, coreHeaderHeight + columnCounts[index]! * coreRowHeight);
  }
  const rowTops: number[] = [];
  let top = 0;
  for (let row = 0; row < gridRows; row++) {
    rowTops.push(top);
    top += rowHeights[row]! + rowGap + (row % groupBlockRows === groupBlockRows - 1 ? groupHeaderHeight + groupPadding * 2 : 0);
  }
  const blockGapX = groupPadding * 2;
  const leftOf = (column: number) =>
    column * (tableWidth + columnGap) + Math.floor(column / groupBlockColumns) * blockGapX;

  // Tables with their primary key, ordinary columns and foreign key columns.
  const primaryKeyIds: string[] = [];
  for (let index = 0; index < tableCount; index++) {
    const tableId = nextId();
    const name = index < hubTableNames.length ? hubTableNames[index]! : `${pick(nameWords)}_${index}`;
    const primaryKey: Column = {
      id: nextId(),
      name: "id",
      type: { name: "bigint", params: [], array_dims: 0 },
      nullable: false,
      primary_key: true,
      unique: false,
      auto_increment: true,
      identity: null,
      unsigned: true,
      default: null,
      checks: [],
      comment: "",
    };
    primaryKeyIds.push(primaryKey.id);
    const columns: Column[] = [primaryKey];
    const plainColumnCount = columnCounts[index]! - 1 - foreignKeyTargets[index]!.length;
    for (let columnIndex = 0; columnIndex < plainColumnCount; columnIndex++) {
      const type = pick(columnTypes);
      columns.push({
        id: nextId(),
        name: `${pick(columnWords)}${columnIndex > 8 ? `_${columnIndex}` : ""}`,
        type: { name: type.name, params: [...type.params], array_dims: 0 },
        nullable: random() < 0.3,
        primary_key: false,
        unique: random() < 0.05,
        auto_increment: false,
        identity: null,
        unsigned: false,
        default: null,
        checks: [],
        comment: random() < 0.1 ? "Generated column comment" : "",
      });
    }
    const { column, row } = cellOf(index);
    tables.push({
      id: tableId,
      schema_id: null,
      name,
      alias: null,
      comment: random() < 0.1 ? "Generated table comment" : "",
      color: random() < 0.6 ? pick(spikeTableColors) : null,
      group_id: null,
      columns,
      indexes: [],
      checks: [],
      records: null,
    });
    layout.tables[tableId] = {
      x: leftOf(column),
      y: rowTops[row]! + groupHeaderHeight + groupPadding,
      width: tableWidth,
      collapsed: random() < 0.04,
    };
  }

  // Foreign key columns and their relationships (many to one, child to parent).
  for (let index = 0; index < tableCount; index++) {
    const table = tables[index]!;
    for (const target of foreignKeyTargets[index]!) {
      const targetTable = tables[target]!;
      const foreignKey: Column = {
        id: nextId(),
        name: `${targetTable.name}_id`,
        type: { name: "bigint", params: [], array_dims: 0 },
        nullable: random() < 0.2,
        primary_key: false,
        unique: false,
        auto_increment: false,
        identity: null,
        unsigned: true,
        default: null,
        checks: [],
        comment: "",
      };
      // After the primary key, like most schemas.
      table.columns.splice(1, 0, foreignKey);
      relationships.push({
        id: nextId(),
        name: null,
        kind: "many_to_one",
        from: { table_id: table.id, column_ids: [foreignKey.id] },
        to: { table_id: targetTable.id, column_ids: [primaryKeyIds[target]!] },
        from_optional: foreignKey.nullable,
        to_optional: false,
        on_delete: null,
        on_update: null,
        color: null,
        comment: "",
      });
    }
  }

  // A quarter of the 4 by 3 blocks become groups around their tables.
  const blockColumns = Math.ceil(gridColumns / groupBlockColumns);
  const blockRows = Math.ceil(gridRows / groupBlockRows);
  for (let blockRow = 0; blockRow < blockRows; blockRow++) {
    for (let blockColumn = 0; blockColumn < blockColumns; blockColumn++) {
      if (random() >= 0.25) {
        continue;
      }
      const members: Table[] = [];
      for (let row = blockRow * groupBlockRows; row < (blockRow + 1) * groupBlockRows; row++) {
        for (let column = blockColumn * groupBlockColumns; column < (blockColumn + 1) * groupBlockColumns; column++) {
          const index = indexOf(column, row);
          if (column < gridColumns && index < tableCount) {
            members.push(tables[index]!);
          }
        }
      }
      if (members.length === 0) {
        continue;
      }
      const group: Group = {
        id: nextId(),
        name: `${pick(nameWords)} area ${groups.length + 1}`,
        color: pick(spikeTableColors),
        comment: "",
      };
      groups.push(group);
      let left = Infinity;
      let groupTop = Infinity;
      let right = -Infinity;
      let bottom = -Infinity;
      for (const member of members) {
        member.group_id = group.id;
        const memberLayout = layout.tables[member.id]!;
        const height = memberLayout.collapsed
          ? coreHeaderHeight
          : coreHeaderHeight + member.columns.length * coreRowHeight;
        left = Math.min(left, memberLayout.x);
        groupTop = Math.min(groupTop, memberLayout.y);
        right = Math.max(right, memberLayout.x + memberLayout.width);
        bottom = Math.max(bottom, memberLayout.y + height);
      }
      layout.groups[group.id] = {
        x: left - groupPadding,
        y: groupTop - groupPadding - groupHeaderHeight,
        width: right - left + groupPadding * 2,
        height: bottom - groupTop + groupPadding * 2 + groupHeaderHeight,
        collapsed: false,
      };
    }
  }

  const now = "2026-11-30T00:00:00.000Z";
  const diagram: Diagram = {
    format: "dbtablesketch",
    format_version: 1,
    id: nextId(),
    name: `Canvas spike ${tableCount} tables`,
    description: "",
    dialect: "postgresql",
    settings: {
      default_table_color: "auto",
      default_column_type: { name: "bigint", params: [], array_dims: 0 },
      comments_collapsed: false,
      autosave_seconds: null,
      relationship_style: "labels",
    },
    schema: { schemas: [], enums: [], tables, relationships, groups, notes: [] },
    layout,
    meta: { created_at: now, updated_at: now, app_version: "0.0.0" },
  };
  return {
    diagram,
    summary: {
      tables: tables.length,
      columns: tables.reduce((total, table) => total + table.columns.length, 0),
      relationships: relationships.length,
      groups: groups.length,
      collapsedTables: Object.values(layout.tables).filter((tableLayout) => tableLayout.collapsed).length,
      width: leftOf(gridColumns),
      height: top,
    },
  };
}
