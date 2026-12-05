// Writes a diagram as SQL DDL (EX-02.1): schemas and enum types first where the dialect has them,
// then one `CREATE TABLE` per table with its columns, primary key, unique keys, checks, indexes
// and comments, then the sample rows as `INSERT`s when asked, and the foreign keys last as
// `ALTER TABLE` statements, so tables may refer to each other in any order.
import type {
  Column,
  Diagram,
  Enum,
  Id,
  Index,
  RecordValue,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";

import { generatedIndexName, shortenedName } from "../../index-names";
import type { SqlDialect } from "./sql-dialect";

const referentialActionWords = {
  cascade: "CASCADE",
  restrict: "RESTRICT",
  set_null: "SET NULL",
  set_default: "SET DEFAULT",
  no_action: "NO ACTION",
} as const;

class SqlWriter {
  private readonly schemaNames: Map<Id, string>;
  private readonly enums: Map<Id, Enum>;
  private readonly tables: Map<Id, Table>;

  constructor(
    private readonly document: Diagram,
    private readonly sql: SqlDialect,
  ) {
    const schema = document.schema;
    this.schemaNames = new Map(schema.schemas.map((namespace) => [namespace.id, namespace.name]));
    this.enums = new Map(schema.enums.map((namedEnum) => [namedEnum.id, namedEnum]));
    this.tables = new Map(schema.tables.map((table) => [table.id, table]));
  }

  private qualifiedName(schemaId: Id | null, name: string): string {
    const schemaName = schemaId ? this.schemaNames.get(schemaId) : undefined;
    const quoted = this.sql.quoteName(name);
    return schemaName && this.sql.hasSchemas
      ? `${this.sql.quoteName(schemaName)}.${quoted}`
      : quoted;
  }

  private columnNames(table: Table, columnIds: Id[]): string {
    return columnIds
      .map((columnId) => table.columns.find((column) => column.id === columnId)?.name ?? columnId)
      .map(this.sql.quoteName)
      .join(", ");
  }

  write(includeRecords: boolean): string {
    const blocks: string[] = [
      `-- ${this.document.name}\n-- SQL for ${this.document.dialect}, exported from DBTableSketch`,
    ];
    if (this.sql.hasSchemas && this.document.schema.schemas.length > 0) {
      blocks.push(
        this.document.schema.schemas
          .map((namespace) => `CREATE SCHEMA IF NOT EXISTS ${this.sql.quoteName(namespace.name)};`)
          .join("\n"),
      );
    }
    if (this.sql.hasEnumTypes) {
      for (const namedEnum of this.document.schema.enums) {
        const values = namedEnum.values.map((value) => this.sql.quoteText(value.name)).join(", ");
        blocks.push(`CREATE TYPE ${this.enumTypeName(namedEnum)} AS ENUM (${values});`);
      }
      // An enum column with its own values gets a type of its own, named after it (CO-09.2).
      for (const table of this.document.schema.tables) {
        for (const column of table.columns) {
          if (isInlineEnum(column)) {
            const values = column.type.values.map((value) => this.sql.quoteText(value)).join(", ");
            blocks.push(
              `CREATE TYPE ${this.inlineEnumTypeName(table, column)} AS ENUM (${values});`,
            );
          }
        }
      }
    }
    for (const table of this.document.schema.tables) {
      blocks.push(this.tableStatements(table));
    }
    if (includeRecords) {
      for (const table of this.document.schema.tables) {
        const inserts = this.recordStatements(table);
        if (inserts) {
          blocks.push(inserts);
        }
      }
    }
    const foreignKeys = this.document.schema.relationships
      .map((relationship) => this.foreignKeyStatement(relationship))
      .filter((statement) => statement !== null);
    if (foreignKeys.length > 0) {
      blocks.push(foreignKeys.join("\n"));
    }
    return `${blocks.join("\n\n")}\n`;
  }

  private enumTypeName(namedEnum: Enum): string {
    return this.qualifiedName(namedEnum.schema_id, namedEnum.name);
  }

  private inlineEnumTypeName(table: Table, column: Column): string {
    return this.qualifiedName(table.schema_id, `${table.name}_${column.name}`);
  }

  private tableStatements(table: Table): string {
    const tableName = this.qualifiedName(table.schema_id, table.name);
    const lines = table.columns.map((column) => this.columnDefinition(table, column));
    const primaryKey = this.primaryKeyColumns(table);
    if (primaryKey.length > 0) {
      const keyName = table.indexes.find((index) => index.kind === "primary")?.name;
      const constraint =
        keyName && this.sql.namesPrimaryKeys ? `CONSTRAINT ${this.sql.quoteName(keyName)} ` : "";
      lines.push(`${constraint}PRIMARY KEY (${this.columnNames(table, primaryKey)})`);
    }
    for (const check of table.checks) {
      const name = check.name ? `CONSTRAINT ${this.sql.quoteName(check.name)} ` : "";
      lines.push(`${name}CHECK (${check.expression})`);
    }
    const separateIndexes: string[] = [];
    for (const index of table.indexes) {
      if (index.kind === "primary") {
        continue;
      }
      const parts = this.indexParts(table, index);
      // An index without a name gets the generated one, cut to the dialect's limit (IX-05).
      const named = {
        ...index,
        name:
          index.name ?? shortenedName(generatedIndexName(table, index), this.sql.maximumNameLength),
      };
      if (this.sql.inlineIndex) {
        lines.push(this.sql.inlineIndex(named, parts));
      } else {
        separateIndexes.push(this.sql.createIndex(named, tableName, parts));
      }
    }
    const statements = [
      `CREATE TABLE ${tableName} (\n${lines.map((line) => `  ${line}`).join(",\n")}\n)${this.sql.tableOptions(table)};`,
      ...separateIndexes,
    ];
    if (!this.sql.commentsInline) {
      if (table.comment) {
        statements.push(`COMMENT ON TABLE ${tableName} IS ${this.sql.quoteText(table.comment)};`);
      }
      for (const column of table.columns) {
        if (column.comment) {
          statements.push(
            `COMMENT ON COLUMN ${tableName}.${this.sql.quoteName(column.name)} IS ${this.sql.quoteText(column.comment)};`,
          );
        }
      }
    }
    return statements.join("\n");
  }

  /** The primary key: flagged columns, or the composite primary index. */
  private primaryKeyColumns(table: Table): Id[] {
    const flagged = table.columns.filter((column) => column.primary_key).map((column) => column.id);
    if (flagged.length > 0) {
      return flagged;
    }
    const primary = table.indexes.find((index) => index.kind === "primary");
    return (primary?.parts ?? []).flatMap((part) => ("column_id" in part ? [part.column_id] : []));
  }

  private indexParts(table: Table, index: Index): string {
    return index.parts
      .map((part) => {
        const order = part.order === "desc" ? " DESC" : "";
        if ("expression" in part) {
          return `${this.sql.expressionPart(part.expression)}${order}`;
        }
        const prefixLength =
          part.length !== undefined && this.sql.writesIndexPrefixLength ? `(${part.length})` : "";
        return `${this.columnNames(table, [part.column_id])}${prefixLength}${order}`;
      })
      .join(", ");
  }

  private columnDefinition(table: Table, column: Column): string {
    const namedEnum = "enum_id" in column.type ? this.enums.get(column.type.enum_id) : undefined;
    const hasOwnEnumType = this.sql.hasEnumTypes && isInlineEnum(column);
    const enumTypeName = namedEnum
      ? this.enumTypeName(namedEnum)
      : hasOwnEnumType
        ? this.inlineEnumTypeName(table, column)
        : undefined;
    const words = [
      this.sql.quoteName(column.name),
      this.sql.columnType(column, { namedEnum, enumTypeName }),
    ];
    const counter = column.auto_increment ? this.sql.autoIncrement(column) : null;
    if (!column.nullable) {
      words.push("NOT NULL");
    }
    // A counting column takes its values from the counter, not from a default.
    if (counter) {
      words.push(counter);
    } else if (column.default) {
      words.push(`DEFAULT ${this.sql.defaultValue(column.default)}`);
    }
    if (column.unique && !column.primary_key) {
      words.push("UNIQUE");
    }
    for (const check of column.checks) {
      const name = check.name ? `CONSTRAINT ${this.sql.quoteName(check.name)} ` : "";
      words.push(`${name}CHECK (${check.expression})`);
    }
    // A dialect without inline enums gets a check that keeps the values.
    if ("name" in column.type && column.type.values && this.sql.hasEnumTypes && !hasOwnEnumType) {
      const values = column.type.values.map((value) => this.sql.quoteText(value)).join(", ");
      words.push(`CHECK (${this.sql.quoteName(column.name)} IN (${values}))`);
    }
    if (column.comment && this.sql.commentsInline) {
      words.push(`COMMENT ${this.sql.quoteText(column.comment)}`);
    }
    return words.join(" ");
  }

  private recordValue(value: RecordValue): string {
    if (value === null) {
      return "NULL";
    }
    if (typeof value === "string") {
      return this.sql.quoteText(value);
    }
    if (typeof value === "number") {
      return String(value);
    }
    if (typeof value === "boolean") {
      return value ? "TRUE" : "FALSE";
    }
    return value.expression;
  }

  private recordStatements(table: Table): string | null {
    if (!table.records || table.records.rows.length === 0) {
      return null;
    }
    const tableName = this.qualifiedName(table.schema_id, table.name);
    const rows = table.records.rows.map(
      (row) => `  (${row.map((value) => this.recordValue(value)).join(", ")})`,
    );
    return `INSERT INTO ${tableName} (${this.columnNames(table, table.records.columns)}) VALUES\n${rows.join(",\n")};`;
  }

  private foreignKeyStatement(relationship: Relationship): string | null {
    const from = this.tables.get(relationship.from.table_id);
    const to = this.tables.get(relationship.to.table_id);
    if (!from || !to) {
      return null;
    }
    if (relationship.kind === "many_to_many") {
      return `-- ${from.name} and ${to.name} are many-to-many: that needs a join table, so no foreign key is written`;
    }
    const name = relationship.name ? `CONSTRAINT ${this.sql.quoteName(relationship.name)} ` : "";
    const onDelete = relationship.on_delete
      ? ` ON DELETE ${referentialActionWords[relationship.on_delete]}`
      : "";
    const onUpdate = relationship.on_update
      ? ` ON UPDATE ${referentialActionWords[relationship.on_update]}`
      : "";
    return (
      `ALTER TABLE ${this.qualifiedName(from.schema_id, from.name)} ADD ${name}FOREIGN KEY ` +
      `(${this.columnNames(from, relationship.from.column_ids)}) REFERENCES ` +
      `${this.qualifiedName(to.schema_id, to.name)} (${this.columnNames(to, relationship.to.column_ids)})` +
      `${onDelete}${onUpdate};`
    );
  }
}

/** An `enum` column that keeps its values on the column (MySQL style, CO-09.1). */
function isInlineEnum(
  column: Column,
): column is Column & { type: { name: string; values: string[]; array_dims: number } } {
  return (
    "name" in column.type &&
    column.type.name.toLowerCase() === "enum" &&
    column.type.values !== undefined
  );
}

export function writeSql(document: Diagram, sql: SqlDialect, includeRecords: boolean): string {
  return new SqlWriter(document, sql).write(includeRecords);
}
