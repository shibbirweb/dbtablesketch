// Collects what the SQL statements define (IM-05) by name, the way the statements refer to each
// other, and builds the clipboard payload `import.apply` pastes: foreign keys and comments are
// resolved once every statement is read, so their order in the input does not matter.
import type {
  Column,
  ColumnType,
  Dialect,
  Enum,
  Id,
  Index,
  IndexPart,
  Layout,
  ReferentialAction,
  Relationship,
  Schema,
  SchemaSection,
  Table,
} from "@dbtablesketch/core-protocol";

import { clipboardFormat, clipboardFormatVersion, type ClipboardPayload } from "../../clipboard";
import { defaultTableWidth } from "../../defaults";
import { tableHeight } from "../../geometry";
import { nameKey } from "../../validation/validation-rule";
import type { ImportWarning, SkippedStatement } from "../importer";
import type { SqlFlavor } from "./sql-statements";
import type { QualifiedName } from "./token-reader";

/** A column type as written: the type, plus the name to look up when it is a named enum. */
export type WrittenColumnType = { type: ColumnType; enumName: QualifiedName | null };

/** An index part before its column is found: a column name (with a MySQL prefix length) or an expression. */
export type WrittenIndexPart =
  | { columnName: string; order: "asc" | "desc"; length?: number }
  | { expression: string; order: "asc" | "desc" };

export type WrittenIndex = {
  name: string | null;
  kind: Index["kind"];
  method: string | null;
  parts: WrittenIndexPart[];
  comment: string;
};

export type WrittenForeignKey = {
  line: number;
  name: string | null;
  fromColumns: string[];
  toTable: QualifiedName;
  /** Null when the statement names no columns: the referenced table's primary key. */
  toColumns: string[] | null;
  onDelete: ReferentialAction | null;
  onUpdate: ReferentialAction | null;
};

export type ImportedTable = {
  table: Table;
  /** Enum types to look up once every `CREATE TYPE` is read, by column id. */
  enumNames: Map<Id, QualifiedName>;
  foreignKeys: WrittenForeignKey[];
};

/** The space between imported tables in the import layout (IM-05.6). */
const layoutGap = 80;

export class SqlSchemaBuilder {
  readonly warnings: ImportWarning[] = [];
  readonly skipped: SkippedStatement[] = [];
  private readonly schemas = new Map<string, Schema>();
  private readonly enums = new Map<string, Enum>();
  private readonly tables = new Map<string, ImportedTable>();
  /** Views and materialized views passed over, so statements on them are skipped, not warned. */
  private readonly skippedViews = new Set<string>();
  private nextId = 1;

  constructor(readonly flavor: SqlFlavor) {}

  makeId(): Id {
    const id = `sql-import-${this.nextId}`;
    this.nextId += 1;
    return id;
  }

  warn(line: number | null, message: string): void {
    this.warnings.push({ line, message });
  }

  skip(line: number | null, statement: string): void {
    this.skipped.push({ line, statement });
  }

  /** The schema a name lives in; PostgreSQL's `public` is the diagram's own (null). */
  schemaIdFor(schemaName: string | null): Id | null {
    if (schemaName === null || (this.flavor === "postgresql" && nameKey(schemaName) === "public")) {
      return null;
    }
    const key = nameKey(schemaName);
    let schema = this.schemas.get(key);
    if (!schema) {
      schema = { id: this.makeId(), name: schemaName, comment: "" };
      this.schemas.set(key, schema);
    }
    return schema.id;
  }

  private key(name: QualifiedName): string {
    const schemaId = this.schemaIdFor(name.schema);
    return `${schemaId ?? ""}.${nameKey(name.name)}`;
  }

  addSchema(schemaName: string): void {
    this.schemaIdFor(schemaName);
  }

  addEnum(name: QualifiedName, values: string[]): void {
    const schemaId = this.schemaIdFor(name.schema);
    this.enums.set(this.key(name), {
      id: this.makeId(),
      schema_id: schemaId,
      name: name.name,
      values: values.map((value) => ({ name: value, comment: "" })),
      comment: "",
    });
  }

  /** A new empty table; a second definition of the same name replaces the first. */
  addTable(name: QualifiedName, line: number): ImportedTable {
    const key = this.key(name);
    if (this.tables.has(key)) {
      this.warn(line, `Table ${name.name} is defined again; the later definition is kept`);
    }
    const imported: ImportedTable = {
      table: {
        id: this.makeId(),
        schema_id: this.schemaIdFor(name.schema),
        name: name.name,
        alias: null,
        comment: "",
        color: null,
        group_id: null,
        columns: [],
        indexes: [],
        checks: [],
        records: null,
      },
      enumNames: new Map(),
      foreignKeys: [],
    };
    this.tables.delete(key);
    this.tables.set(key, imported);
    return imported;
  }

  /** `DROP TABLE` of a table defined earlier in the same input. */
  dropTable(name: QualifiedName): void {
    this.tables.delete(this.key(name));
  }

  findTable(name: QualifiedName): ImportedTable | undefined {
    const exact = this.tables.get(this.key(name));
    if (exact || name.schema !== null) {
      return exact;
    }
    // An unqualified name finds the only table with that name in any schema.
    const matches = [...this.tables.values()].filter(
      (imported) => nameKey(imported.table.name) === nameKey(name.name),
    );
    return matches.length === 1 ? matches[0] : undefined;
  }

  /** A view's key; unlike a table's, it never adds its schema to the diagram. */
  private viewKey(name: QualifiedName): string {
    const schemaName =
      name.schema === null || (this.flavor === "postgresql" && nameKey(name.schema) === "public")
        ? ""
        : nameKey(name.schema);
    return `${schemaName}.${nameKey(name.name)}`;
  }

  /** Lists a view or materialized view as skipped and remembers its name. */
  skipView(name: QualifiedName, line: number, statement: string): void {
    this.skippedViews.add(this.viewKey(name));
    this.skip(line, statement);
  }

  /** Whether the name is a view passed over earlier, such as a materialized view with an index. */
  isSkippedView(name: QualifiedName): boolean {
    return this.findTable(name) === undefined && this.skippedViews.has(this.viewKey(name));
  }

  /** Finds the table or warns that a statement refers to a table that is not defined. */
  requireTable(name: QualifiedName, line: number, what: string): ImportedTable | undefined {
    const imported = this.findTable(name);
    if (!imported) {
      const writtenName = name.schema ? `${name.schema}.${name.name}` : name.name;
      this.warn(
        line,
        `${what} refers to table ${writtenName}, which is not defined; it was not imported`,
      );
    }
    return imported;
  }

  /** Adds an index, or a key flag on the column for a one-column primary key or unique key. */
  addIndex(imported: ImportedTable, written: WrittenIndex, line: number): void {
    const parts: IndexPart[] = [];
    for (const part of written.parts) {
      if ("expression" in part) {
        parts.push({ expression: part.expression, order: part.order });
        continue;
      }
      const column = findColumn(imported.table, part.columnName);
      if (!column) {
        this.warn(
          line,
          `Index on ${imported.table.name} names column ${part.columnName}, which does not exist; that part was left out`,
        );
        continue;
      }
      if (part.length !== undefined) {
        parts.push({ column_id: column.id, order: part.order, length: part.length });
        continue;
      }
      parts.push({ column_id: column.id, order: part.order });
    }
    if (parts.length === 0) {
      return;
    }
    const onlyPart = parts.length === 1 ? parts[0]! : null;
    const flagColumn =
      onlyPart && "column_id" in onlyPart && written.kind !== "index"
        ? imported.table.columns.find((column) => column.id === onlyPart.column_id)
        : undefined;
    const hasPrefixLength =
      onlyPart !== null && "column_id" in onlyPart && onlyPart.length !== undefined;
    if (flagColumn && written.kind === "primary") {
      flagColumn.primary_key = true;
      flagColumn.nullable = false;
      return;
    }
    // B-tree is the default method of both dialects, so `USING btree` still makes a flag.
    // A unique key on a column prefix stays an index: the unique flag cannot hold a length.
    if (
      flagColumn &&
      written.kind === "unique" &&
      !hasPrefixLength &&
      (written.method ?? "btree") === "btree"
    ) {
      flagColumn.unique = true;
      return;
    }
    const index: Index = {
      id: this.makeId(),
      name: written.name,
      kind: written.kind,
      method: written.method,
      parts,
      comment: written.comment,
    };
    const sameIndex = imported.table.indexes.some(
      (existing) =>
        existing.kind === index.kind && JSON.stringify(existing.parts) === JSON.stringify(parts),
    );
    if (!sameIndex) {
      imported.table.indexes.push(index);
    }
    if (written.kind === "primary") {
      for (const part of parts) {
        const column =
          "column_id" in part
            ? imported.table.columns.find((candidate) => candidate.id === part.column_id)
            : undefined;
        if (column) {
          column.nullable = false;
        }
      }
    }
  }

  /** The finished import: tables placed as one block by the import layout (IM-05.6). */
  build(dialect: Dialect): ClipboardPayload {
    const tables = [...this.tables.values()];
    for (const imported of tables) {
      this.resolveEnumTypes(imported);
    }
    const relationships = this.resolveForeignKeys(tables);
    const schema: SchemaSection = {
      schemas: [...this.schemas.values()],
      enums: [...this.enums.values()],
      tables: tables.map((imported) => imported.table),
      relationships,
      groups: [],
      notes: [],
    };
    return {
      format: clipboardFormat,
      format_version: clipboardFormatVersion,
      dialect,
      schema,
      layout: importLayout(schema.tables),
    };
  }

  private resolveEnumTypes(imported: ImportedTable): void {
    for (const column of imported.table.columns) {
      const enumName = imported.enumNames.get(column.id);
      const namedEnum = enumName ? this.findEnum(enumName) : undefined;
      if (namedEnum && "name" in column.type) {
        column.type = { enum_id: namedEnum.id, array_dims: column.type.array_dims };
      }
    }
  }

  private findEnum(name: QualifiedName): Enum | undefined {
    const exact = this.enums.get(this.key(name));
    if (exact || name.schema !== null) {
      return exact;
    }
    return [...this.enums.values()].find(
      (namedEnum) => nameKey(namedEnum.name) === nameKey(name.name),
    );
  }

  private resolveForeignKeys(tables: ImportedTable[]): Relationship[] {
    const relationships: Relationship[] = [];
    const seen = new Set<string>();
    for (const imported of tables) {
      for (const foreignKey of imported.foreignKeys) {
        const relationship = this.relationshipFor(imported, foreignKey);
        if (!relationship) {
          continue;
        }
        // The same foreign key written twice (IM-07.1) is imported once.
        const key = JSON.stringify([relationship.from, relationship.to]);
        if (!seen.has(key)) {
          seen.add(key);
          relationships.push(relationship);
        }
      }
    }
    return relationships;
  }

  private relationshipFor(
    imported: ImportedTable,
    foreignKey: WrittenForeignKey,
  ): Relationship | null {
    const from = imported.table;
    const target = this.requireTable(
      foreignKey.toTable,
      foreignKey.line,
      `Foreign key on ${from.name}`,
    );
    if (!target) {
      return null;
    }
    const fromColumns = foreignKey.fromColumns.map((columnName) => findColumn(from, columnName));
    const toColumns = foreignKey.toColumns
      ? foreignKey.toColumns.map((columnName) => findColumn(target.table, columnName))
      : primaryKeyColumns(target.table);
    const missing = [
      ...foreignKey.fromColumns.filter((_, index) => !fromColumns[index]),
      ...(foreignKey.toColumns ?? []).filter((_, index) => !toColumns[index]),
    ];
    if (missing.length > 0 || toColumns.length === 0) {
      this.warn(
        foreignKey.line,
        `Foreign key from ${from.name} to ${target.table.name} names columns that do not exist (${missing.join(", ") || "no primary key"}); it was not imported`,
      );
      return null;
    }
    if (fromColumns.length !== toColumns.length) {
      this.warn(
        foreignKey.line,
        `Foreign key from ${from.name} to ${target.table.name} has ${fromColumns.length} columns on one side and ${toColumns.length} on the other; it was not imported`,
      );
      return null;
    }
    const fromColumnIds = fromColumns.map((column) => column!.id);
    return {
      id: this.makeId(),
      name: foreignKey.name,
      kind: isUniqueKey(from, fromColumnIds) ? "one_to_one" : "many_to_one",
      from: { table_id: from.id, column_ids: fromColumnIds },
      to: { table_id: target.table.id, column_ids: toColumns.map((column) => column!.id) },
      from_optional: fromColumns.some((column) => column!.nullable),
      to_optional: false,
      on_delete: foreignKey.onDelete,
      on_update: foreignKey.onUpdate,
      color: null,
      comment: "",
    };
  }
}

export function findColumn(table: Table, columnName: string): Column | undefined {
  return (
    table.columns.find((column) => column.name === columnName) ??
    table.columns.find((column) => nameKey(column.name) === nameKey(columnName))
  );
}

function primaryKeyColumns(table: Table): Column[] {
  const flagged = table.columns.filter((column) => column.primary_key);
  if (flagged.length > 0) {
    return flagged;
  }
  const primary = table.indexes.find((index) => index.kind === "primary");
  return (primary?.parts ?? []).flatMap((part) => {
    const column =
      "column_id" in part
        ? table.columns.find((candidate) => candidate.id === part.column_id)
        : undefined;
    return column ? [column] : [];
  });
}

/** Whether these columns are the table's primary key or a unique key (a one-to-one link). */
function isUniqueKey(table: Table, columnIds: Id[]): boolean {
  const wanted = [...columnIds].sort().join(",");
  if (columnIds.length === 1) {
    const column = table.columns.find((candidate) => candidate.id === columnIds[0]);
    if (
      column &&
      (column.unique || (column.primary_key && primaryKeyColumns(table).length === 1))
    ) {
      return true;
    }
  }
  return table.indexes.some(
    (index) =>
      index.kind !== "index" &&
      index.parts
        .flatMap((part) => ("column_id" in part ? [part.column_id] : []))
        .sort()
        .join(",") === wanted,
  );
}

/**
 * The import layout (IM-05.6): imported tables in input order on a near-square grid, each row as
 * tall as its tallest table. `import.apply` moves the whole block beside the existing objects.
 */
export function importLayout(tables: readonly Table[]): Layout {
  const perRow = Math.max(1, Math.ceil(Math.sqrt(tables.length)));
  const layoutTables: Layout["tables"] = {};
  let top = 0;
  for (let rowStart = 0; rowStart < tables.length; rowStart += perRow) {
    const row = tables.slice(rowStart, rowStart + perRow);
    row.forEach((table, column) => {
      layoutTables[table.id] = {
        x: column * (defaultTableWidth + layoutGap),
        y: top,
        width: defaultTableWidth,
        collapsed: false,
        locked: false,
      };
    });
    top += Math.max(...row.map((table) => tableHeight(table, false))) + layoutGap;
  }
  return { tables: layoutTables, groups: {}, notes: {}, relationships: {} };
}
