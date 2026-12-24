// Collects what the SQL statements define (IM-05) by name, the way the statements refer to each
// other, and builds the clipboard payload `import.apply` pastes: foreign keys and comments are
// resolved once every statement is read, so their order in the input does not matter.
import type {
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
import { schemaNameKey } from "../../schema-names";
import { nameKey } from "../../validation/validation-rule";
import { findColumn, missingTableMessage, relationshipBetween } from "../foreign-key-columns";
import type { ImportedForeignKey, ImportWarning, SkippedStatement } from "../importer";
import { isDefaultSchema, type SqlFlavor } from "./sql-statements";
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

/** A type the script makes itself: the type behind it, and whether it takes null. */
export type ScriptType = { type: ColumnType; nullable: boolean };

/** The space between imported tables in the import layout (IM-05.6). */
const layoutGap = 80;

export class SqlSchemaBuilder {
  readonly warnings: ImportWarning[] = [];
  readonly skipped: SkippedStatement[] = [];
  /** Foreign keys to tables the input does not have, found once it is built (IM-13). */
  readonly outsideForeignKeys: ImportedForeignKey[] = [];
  private readonly schemas = new Map<string, Schema>();
  private readonly enums = new Map<string, Enum>();
  private readonly tables = new Map<string, ImportedTable>();
  /** Views and materialized views passed over, so statements on them are skipped, not warned. */
  private readonly skippedViews = new Set<string>();
  /** SQL Server's `CREATE TYPE ... FROM`, by name. */
  private readonly scriptTypes = new Map<string, ScriptType>();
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

  /** The schema a name lives in; the flavor's default schema is the diagram's own (null). */
  schemaIdFor(schemaName: string | null): Id | null {
    if (schemaName === null || isDefaultSchema(this.flavor, schemaName)) {
      return null;
    }
    const key = schemaNameKey(this.flavor, schemaName);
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

  /** An enum's key has its name as it is: `"Mood"` and `mood` are two types in PostgreSQL. */
  private enumKey(name: QualifiedName): string {
    return `${this.schemaIdFor(name.schema) ?? ""}.${name.name}`;
  }

  addSchema(schemaName: string): void {
    this.schemaIdFor(schemaName);
  }

  /** Sets the comment of a schema; the flavor's default schema has none in a diagram. */
  setSchemaComment(schemaName: string, comment: string): void {
    const schemaId = this.schemaIdFor(schemaName);
    const schema = [...this.schemas.values()].find((candidate) => candidate.id === schemaId);
    if (schema) {
      schema.comment = comment;
    }
  }

  addScriptType(name: QualifiedName, scriptType: ScriptType): void {
    this.scriptTypes.set(this.lookupKey(name), scriptType);
  }

  findScriptType(name: QualifiedName): ScriptType | undefined {
    return this.scriptTypes.get(this.lookupKey(name));
  }

  addEnum(name: QualifiedName, values: string[]): void {
    const schemaId = this.schemaIdFor(name.schema);
    this.enums.set(this.enumKey(name), {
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

  /** The key of a view or a script's type; unlike a table's, it never adds its schema. */
  private lookupKey(name: QualifiedName): string {
    const schemaName =
      name.schema === null || isDefaultSchema(this.flavor, name.schema)
        ? ""
        : schemaNameKey(this.flavor, name.schema);
    return `${schemaName}.${nameKey(name.name)}`;
  }

  /** Lists a view or materialized view as skipped and remembers its name. */
  skipView(name: QualifiedName, line: number, statement: string): void {
    this.skippedViews.add(this.lookupKey(name));
    this.skip(line, statement);
  }

  /** Whether the name is a view passed over earlier, such as a materialized view with an index. */
  isSkippedView(name: QualifiedName): boolean {
    return this.findTable(name) === undefined && this.skippedViews.has(this.lookupKey(name));
  }

  /** Finds the table or warns that a statement refers to a table that is not defined. */
  requireTable(name: QualifiedName, line: number, what: string): ImportedTable | undefined {
    const imported = this.findTable(name);
    if (!imported) {
      this.warn(line, missingTableMessage(what, name.schema, name.name));
    }
    return imported;
  }

  /** Adds an index, or a key flag on the column for a one-column primary key or unique key. */
  addIndex(imported: ImportedTable, written: WrittenIndex, line: number): void {
    this.placeIndex(imported, written, line, true);
  }

  /**
   * Adds an index that keeps its name: a unique one on a single column stays an index, and only one
   * with the same name is the same. Rails' indexes are read so.
   */
  addIndexAsWritten(imported: ImportedTable, written: WrittenIndex, line: number): void {
    this.placeIndex(imported, written, line, false);
  }

  private placeIndex(
    imported: ImportedTable,
    written: WrittenIndex,
    line: number,
    takesFlags: boolean,
  ): void {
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
      takesFlags && onlyPart && "column_id" in onlyPart && written.kind !== "index"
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
        existing.kind === index.kind &&
        (takesFlags || existing.name === index.name) &&
        JSON.stringify(existing.parts) === JSON.stringify(parts),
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

  findEnum(name: QualifiedName): Enum | undefined {
    const exact = this.enums.get(this.enumKey(name));
    if (exact || name.schema !== null) {
      return exact;
    }
    return [...this.enums.values()].find((namedEnum) => namedEnum.name === name.name);
  }

  private resolveForeignKeys(tables: ImportedTable[]): Relationship[] {
    const relationships: Relationship[] = [];
    const seen = new Set<string>();
    const tableNames = new Set(tables.map((imported) => nameKey(imported.table.name)));
    for (const imported of tables) {
      for (const foreignKey of imported.foreignKeys) {
        const relationship = this.relationshipFor(imported, foreignKey, tableNames);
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

  /**
   * The relationship to a table of the input. A foreign key to a table the input does not have
   * goes to `outsideForeignKeys`; an unqualified name that several tables of the input have is a
   * warning, since the canvas cannot settle it.
   */
  private relationshipFor(
    imported: ImportedTable,
    foreignKey: WrittenForeignKey,
    tableNames: ReadonlySet<string>,
  ): Relationship | null {
    const from = imported.table;
    const { toTable, line } = foreignKey;
    const fromColumns = foreignKey.fromColumns.map((columnName) => findColumn(from, columnName));
    const resolved: ImportedForeignKey = {
      line,
      name: foreignKey.name,
      from_table_id: from.id,
      from_column_ids: fromColumns.flatMap((column) => (column ? [column.id] : [])),
      missing_from_columns: foreignKey.fromColumns.filter((_, index) => !fromColumns[index]),
      to_schema: toTable.schema,
      to_table: toTable.name,
      to_columns: foreignKey.toColumns,
      on_delete: foreignKey.onDelete,
      on_update: foreignKey.onUpdate,
    };
    // A schema that only a foreign key names is part of the import too.
    this.schemaIdFor(toTable.schema);
    const isNameInInput = tableNames.has(nameKey(toTable.name));
    const target = isNameInInput ? this.findTable(toTable) : undefined;
    if (!target) {
      if (isNameInInput && toTable.schema === null) {
        this.warn(line, missingTableMessage(`Foreign key on ${from.name}`, null, toTable.name));
      } else {
        this.outsideForeignKeys.push(resolved);
      }
      return null;
    }
    const found = relationshipBetween(from, target.table, resolved);
    if ("problem" in found) {
      this.warn(line, found.problem);
      return null;
    }
    return { id: this.makeId(), ...found.relationship };
  }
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
