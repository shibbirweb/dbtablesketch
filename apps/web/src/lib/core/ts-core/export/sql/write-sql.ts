// Writes a diagram as SQL DDL (EX-02.1): `BEGIN;` when asked to wrap it in a transaction, then
// the DROP statements for the tables and enum types when asked, so the script runs again on the
// same database; schemas and enum types where the dialect has them, then one `CREATE TABLE` per
// table with its columns, primary key, unique keys, checks, indexes and comments, then the sample
// rows as `INSERT`s when asked, the foreign keys as `ALTER TABLE` statements, so tables may refer
// to each other in any order, and `COMMIT;` last when wrapping. Schemas are never dropped. SQLite
// (DB-10.5) has its keys, foreign keys and checks inside `CREATE TABLE` and its comments as `--`
// lines; the writer asks the dialect's fields, never its name.
import type {
  Check,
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
import { primaryKeyColumnIds } from "../primary-key";
import type { SqlColumnContext, SqlDialect } from "./sql-dialect";

/** The export dialog's SQL options (09-core-interface.md, Export). */
export type SqlWriteOptions = {
  includeRecords: boolean;
  includeDropStatements: boolean;
  includeComments: boolean;
  wrapInTransaction: boolean;
};

/** The SQL words of a referential action. */
export const referentialActionWords = {
  cascade: "CASCADE",
  restrict: "RESTRICT",
  set_null: "SET NULL",
  set_default: "SET DEFAULT",
  no_action: "NO ACTION",
} as const;

/** One line of a `CREATE TABLE`, with the comment that goes above it as `--` lines. */
type DefinitionLine = { text: string; comment: string };

/** A statement with its `;`, or one `--` line. */
export type TableStatement = { text: string; isComment: boolean };

/** Writes a diagram's SQL, whole or by the statement (the Laravel migrations take them one by one). */
export class SqlWriter {
  private readonly schemaNames: Map<Id, string>;
  private readonly enums: Map<Id, Enum>;
  readonly tables: Map<Id, Table>;
  /** The names of the `CREATE INDEX` statements where index names are global, by index. */
  private readonly globalIndexNames: Map<Index, string>;

  constructor(
    private readonly document: Diagram,
    readonly sql: SqlDialect,
  ) {
    const schema = document.schema;
    this.schemaNames = new Map(schema.schemas.map((namespace) => [namespace.id, namespace.name]));
    this.enums = new Map(schema.enums.map((namedEnum) => [namedEnum.id, namedEnum]));
    this.tables = new Map(schema.tables.map((table) => [table.id, table]));
    this.globalIndexNames = sql.indexNamesAreGlobal ? this.numberedIndexNames() : new Map();
  }

  /**
   * A name for each separate index, in document order: one that a table or an earlier index has, in
   * any letter case, gets `_2`, `_3` and so on.
   */
  private numberedIndexNames(): Map<Index, string> {
    const tables = this.document.schema.tables;
    const takenNames = new Set(tables.map((table) => table.name.toLowerCase()));
    const names = new Map<Index, string>();
    for (const table of tables) {
      for (const index of table.indexes) {
        if (index.kind === "primary" || this.isUniqueKeyInTable(index)) {
          continue;
        }
        const wantedName = this.writtenIndexName(table, index);
        let name = wantedName;
        for (let number = 2; takenNames.has(name.toLowerCase()); number++) {
          name = `${wantedName}_${number}`;
        }
        takenNames.add(name.toLowerCase());
        names.set(index, name);
      }
    }
    return names;
  }

  /** The name an index has in the script, numbered where names are global and it is taken. */
  indexName(table: Table, index: Index): string {
    return this.globalIndexNames.get(index) ?? this.writtenIndexName(table, index);
  }

  /** An index without a name gets the generated one, cut to the dialect's limit (IX-05). */
  private writtenIndexName(table: Table, index: Index): string {
    return (
      index.name ?? shortenedName(generatedIndexName(table, index), this.sql.maximumNameLength)
    );
  }

  isUniqueKeyInTable(index: Index): boolean {
    return this.sql.uniqueKeysInTable && index.kind === "unique" && !hasExpressionPart(index);
  }

  /** The name of a schema, where the dialect has schemas. */
  schemaName(schemaId: Id | null): string | undefined {
    return schemaId && this.sql.hasSchemas ? this.schemaNames.get(schemaId) : undefined;
  }

  private qualifiedName(schemaId: Id | null, name: string): string {
    const schemaName = this.schemaName(schemaId);
    const quoted = this.sql.quoteName(name);
    return schemaName ? `${this.sql.quoteName(schemaName)}.${quoted}` : quoted;
  }

  tableName(table: Table): string {
    return this.qualifiedName(table.schema_id, table.name);
  }

  private columnNames(table: Table, columnIds: Id[]): string {
    return columnIds
      .map((columnId) => table.columns.find((column) => column.id === columnId)?.name ?? columnId)
      .map(this.sql.quoteName)
      .join(", ");
  }

  write(options: SqlWriteOptions): string {
    const blocks: string[] = [
      `-- ${this.document.name}\n-- SQL for ${this.document.dialect}, exported from DBTableSketch`,
    ];
    const dropStatements = options.includeDropStatements ? this.dropStatements() : null;
    const inserts = options.includeRecords
      ? this.document.schema.tables
          .map((table) => this.recordStatements(table))
          .filter((statement) => statement !== null)
      : [];
    const foreignKeySwitch =
      dropStatements !== null || inserts.length > 0 ? this.sql.foreignKeySwitch : null;
    if (foreignKeySwitch) {
      blocks.push(foreignKeySwitch.off);
    }
    if (options.wrapInTransaction) {
      blocks.push("BEGIN;");
    }
    if (dropStatements !== null) {
      blocks.push(dropStatements);
    }
    const schemas = this.schemaStatements();
    if (schemas.length > 0) {
      blocks.push(schemas.join("\n"));
    }
    blocks.push(...this.enumTypeStatements());
    for (const table of this.document.schema.tables) {
      blocks.push(this.tableStatements(table));
    }
    blocks.push(...inserts);
    const foreignKeys = this.document.schema.relationships
      .map((relationship) => this.foreignKeyStatement(relationship))
      .filter((statement) => statement !== null);
    if (foreignKeys.length > 0) {
      blocks.push(foreignKeys.join("\n"));
    }
    if (options.wrapInTransaction) {
      blocks.push("COMMIT;");
    }
    if (foreignKeySwitch) {
      blocks.push(foreignKeySwitch.on);
    }
    return `${blocks.join("\n\n")}\n`;
  }

  schemaStatements(): string[] {
    return this.sql.hasSchemas
      ? this.document.schema.schemas.map(
          (namespace) => `CREATE SCHEMA IF NOT EXISTS ${this.sql.quoteName(namespace.name)};`,
        )
      : [];
  }

  /** The types of the named enums, then those of the enum columns with their own values (CO-09.2). */
  private enumTypes(): { name: string; values: string[] }[] {
    if (!this.sql.hasEnumTypes) {
      return [];
    }
    return [
      ...this.document.schema.enums.map((namedEnum) => ({
        name: this.enumTypeName(namedEnum),
        values: namedEnum.values.map((value) => value.name),
      })),
      ...this.document.schema.tables.flatMap((table) =>
        table.columns.filter(isInlineEnum).map((column) => ({
          name: this.inlineEnumTypeName(table, column),
          values: column.type.values,
        })),
      ),
    ];
  }

  enumTypeStatements(): string[] {
    return this.enumTypes().map(({ name, values }) => {
      const writtenValues = values.map((value) => this.sql.quoteText(value)).join(", ");
      return `CREATE TYPE ${name} AS ENUM (${writtenValues});`;
    });
  }

  dropTypeStatements(): string[] {
    return this.enumTypes()
      .map(({ name }) => this.sql.dropType(name))
      .filter((statement) => statement !== null);
  }

  /** The tables in reverse document order, then every enum type the script creates. */
  private dropStatements(): string | null {
    const tables = this.document.schema.tables;
    const statements: string[] = [];
    if (tables.length > 0) {
      const tableNames = [...tables].reverse().map((table) => this.tableName(table));
      statements.push(this.sql.dropTables(tableNames));
    }
    statements.push(...this.dropTypeStatements());
    return statements.length > 0 ? statements.join("\n") : null;
  }

  private enumTypeName(namedEnum: Enum): string {
    return this.qualifiedName(namedEnum.schema_id, namedEnum.name);
  }

  private inlineEnumTypeName(table: Table, column: Column): string {
    return this.qualifiedName(table.schema_id, `${table.name}_${column.name}`);
  }

  private tableStatements(table: Table): string {
    return this.tableStatementList(table)
      .map(({ text }) => text)
      .join("\n");
  }

  /** The `CREATE TABLE` with what goes around it: comments and the indexes outside of it. */
  tableStatementList(table: Table): TableStatement[] {
    const tableName = this.tableName(table);
    const primaryKey = primaryKeyColumnIds(table);
    const keyColumn =
      primaryKey.length === 1
        ? table.columns.find((column) => column.id === primaryKey[0])
        : undefined;
    const keyInColumn = keyColumn ? this.sql.keyInColumn(keyColumn) : null;
    const lines: DefinitionLine[] = table.columns.map((column) => ({
      text: this.columnDefinition(table, column, column === keyColumn ? keyInColumn : null),
      comment: column.comment,
    }));
    const addLine = (text: string, comment = "") => lines.push({ text, comment });
    if (primaryKey.length > 0 && keyInColumn === null) {
      const keyName = table.indexes.find((index) => index.kind === "primary")?.name;
      const constraint =
        keyName && this.sql.namesPrimaryKeys ? `CONSTRAINT ${this.sql.quoteName(keyName)} ` : "";
      addLine(`${constraint}PRIMARY KEY (${this.columnNames(table, primaryKey)})`);
    }
    const checksOutsideColumns = table.columns.flatMap((column) =>
      this.writesOwnChecks(column) ? [] : column.checks,
    );
    for (const check of [...checksOutsideColumns, ...table.checks]) {
      addLine(this.checkClause(check));
    }
    const statement = (text: string): TableStatement => ({ text, isComment: false });
    const commentLine = (text: string): TableStatement => ({ text, isComment: true });
    const separateIndexes: TableStatement[] = [];
    const leftOutIndexes: TableStatement[] = [];
    for (const index of table.indexes) {
      if (index.kind === "primary") {
        continue;
      }
      const parts = this.indexParts(table, index);
      if (this.isUniqueKeyInTable(index)) {
        addLine(`${this.constraintName(index.name)}UNIQUE (${parts})`, index.comment);
        continue;
      }
      const named = { ...index, name: this.indexName(table, index) };
      if (this.isLeftOut(index)) {
        leftOutIndexes.push(commentLine(`-- ${this.leftOutIndexText(table, index)}`));
      } else if (this.sql.inlineIndex) {
        addLine(this.sql.inlineIndex(named, parts));
      } else {
        separateIndexes.push(
          ...this.commentLinesOf(index.comment).map(commentLine),
          statement(this.sql.createIndex(named, tableName, parts)),
        );
      }
    }
    if (this.sql.foreignKeysInTable) {
      for (const relationship of this.document.schema.relationships) {
        const clause =
          relationship.from.table_id === table.id ? this.foreignKeyClause(relationship) : null;
        if (clause !== null) {
          addLine(clause);
        }
      }
    }
    const definitions = lines.flatMap(({ text, comment }, position) => [
      ...this.commentLinesOf(comment).map((commentLine) => `  ${commentLine}`),
      `  ${text}${position < lines.length - 1 ? "," : ""}`,
    ]);
    const statements = [
      ...this.commentLinesOf(table.comment).map(commentLine),
      statement(
        `CREATE TABLE ${tableName} (\n${definitions.join("\n")}\n)${this.sql.tableOptions(table)};`,
      ),
      ...separateIndexes,
      ...leftOutIndexes,
    ];
    if (!this.sql.commentsInline && !this.sql.commentLines) {
      if (table.comment) {
        statements.push(
          statement(`COMMENT ON TABLE ${tableName} IS ${this.sql.quoteText(table.comment)};`),
        );
      }
      for (const column of table.columns) {
        if (column.comment) {
          statements.push(
            statement(
              `COMMENT ON COLUMN ${tableName}.${this.sql.quoteName(column.name)} IS ${this.sql.quoteText(column.comment)};`,
            ),
          );
        }
      }
    }
    return statements;
  }

  /** Whether the dialect cannot have the index at all (MariaDB, on an expression). */
  isLeftOut(index: Index): boolean {
    return !this.sql.hasExpressionIndexes && hasExpressionPart(index);
  }

  /** Why an index is not written, on one line. */
  leftOutIndexText(table: Table, index: Index): string {
    return `Index ${this.indexName(table, index)} on ${table.name} is on an expression, which MariaDB does not index, so it is not written`.replace(
      /[\r\n]+/g,
      " ",
    );
  }

  /** A statement that adds an index with this name to a table that exists. */
  addIndexStatement(table: Table, index: Index, name: string): string {
    const named = { ...index, name };
    const parts = this.indexParts(table, index);
    return this.sql.inlineIndex
      ? `ALTER TABLE ${this.tableName(table)} ADD ${this.sql.inlineIndex(named, parts)};`
      : this.sql.createIndex(named, this.tableName(table), parts);
  }

  /** A comment as `--` lines, one per line of its text; none where comments are written as SQL. */
  private commentLinesOf(comment: string): string[] {
    if (!this.sql.commentLines || comment === "") {
      return [];
    }
    return comment.split(/\r\n|\r|\n/).map((line) => (line === "" ? "--" : `-- ${line}`));
  }

  /** What stands between the parentheses of an index. */
  indexParts(table: Table, index: Index): string {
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

  /** `CONSTRAINT <name> ` for a named constraint, nothing for an unnamed one. */
  private constraintName(name: string | null): string {
    return name ? `CONSTRAINT ${this.sql.quoteName(name)} ` : "";
  }

  checkClause(check: Check): string {
    return `${this.constraintName(check.name)}CHECK (${check.expression})`;
  }

  /** The check that lets the column hold only these values. */
  private valuesCheck(column: Column, values: string[]): string {
    const writtenValues = values.map((value) => this.sql.quoteText(value)).join(", ");
    return `CHECK (${this.sql.quoteName(column.name)} IN (${writtenValues}))`;
  }

  /**
   * The values an enum column chooses one of, its own or its named enum's; none for an array, whose
   * text holds several of them.
   */
  private enumValues(column: Column): string[] {
    if (column.type.array_dims > 0) {
      return [];
    }
    if ("enum_id" in column.type) {
      return this.enums.get(column.type.enum_id)?.values.map((value) => value.name) ?? [];
    }
    return isInlineEnum(column) ? column.type.values : [];
  }

  /** The checks that keep a column to its values, where its type does not. */
  valuesChecks(column: Column): string[] {
    // A dialect without inline enums gets a check that keeps the values.
    const ownValues =
      "name" in column.type && this.sql.hasEnumTypes && !isInlineEnum(column)
        ? column.type.values
        : undefined;
    const enumValues = this.sql.valuesBecomeChecks ? this.enumValues(column) : [];
    return [
      ...(ownValues ? [this.valuesCheck(column, ownValues)] : []),
      ...(enumValues.length > 0 ? [this.valuesCheck(column, enumValues)] : []),
    ];
  }

  /** The enum of a column and the name of its enum type, where it has them. */
  columnContext(table: Table, column: Column): SqlColumnContext {
    const namedEnum = "enum_id" in column.type ? this.enums.get(column.type.enum_id) : undefined;
    if (namedEnum) {
      return { namedEnum, enumTypeName: this.enumTypeName(namedEnum) };
    }
    const hasOwnEnumType = this.sql.hasEnumTypes && isInlineEnum(column);
    return {
      namedEnum,
      enumTypeName: hasOwnEnumType ? this.inlineEnumTypeName(table, column) : undefined,
    };
  }

  /** Whether the column's definition holds its checks; if not, they become table lines. */
  private writesOwnChecks(column: Column): boolean {
    return (
      !this.sql.takesOneUnnamedColumnCheck ||
      (column.checks.length === 1 && !column.checks[0]?.name)
    );
  }

  /** The column's line; `keyInColumn` stands for everything but its name and checks. */
  private columnDefinition(table: Table, column: Column, keyInColumn: string | null): string {
    if (keyInColumn !== null) {
      const checks = column.checks.map((check) => this.checkClause(check));
      return [this.sql.quoteName(column.name), keyInColumn, ...checks].join(" ");
    }
    const words = [
      this.sql.quoteName(column.name),
      this.sql.columnType(column, this.columnContext(table, column)),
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
    const checks = this.writesOwnChecks(column)
      ? column.checks.map((check) => this.checkClause(check))
      : [];
    if (!this.sql.takesOneUnnamedColumnCheck) {
      words.push(...checks);
    }
    words.push(...this.valuesChecks(column));
    if (column.comment && this.sql.commentsInline) {
      words.push(`COMMENT ${this.sql.quoteText(column.comment)}`);
    }
    if (this.sql.takesOneUnnamedColumnCheck) {
      words.push(...checks);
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

  /** `[CONSTRAINT n ]FOREIGN KEY (...) REFERENCES ...`, or null when no key can be written. */
  foreignKeyClause(relationship: Relationship): string | null {
    const from = this.tables.get(relationship.from.table_id);
    const to = this.tables.get(relationship.to.table_id);
    if (!from || !to || relationship.kind === "many_to_many") {
      return null;
    }
    const onDelete = relationship.on_delete
      ? ` ON DELETE ${referentialActionWords[relationship.on_delete]}`
      : "";
    const onUpdate = relationship.on_update
      ? ` ON UPDATE ${referentialActionWords[relationship.on_update]}`
      : "";
    return (
      `${this.constraintName(relationship.name)}FOREIGN KEY ` +
      `(${this.columnNames(from, relationship.from.column_ids)}) REFERENCES ` +
      `${this.qualifiedName(to.schema_id, to.name)} (${this.columnNames(to, relationship.to.column_ids)})` +
      `${onDelete}${onUpdate}`
    );
  }

  /** What follows the tables for a relationship: its `ALTER TABLE`, or why it has none. */
  private foreignKeyStatement(relationship: Relationship): string | null {
    const from = this.tables.get(relationship.from.table_id);
    const to = this.tables.get(relationship.to.table_id);
    if (!from || !to) {
      return null;
    }
    if (relationship.kind === "many_to_many") {
      return `-- ${manyToManyText(from, to)}`;
    }
    if (this.sql.foreignKeysInTable) {
      return null;
    }
    return `ALTER TABLE ${this.tableName(from)} ADD ${this.foreignKeyClause(relationship)};`;
  }
}

/** Why a many-to-many relationship has no foreign key. */
export function manyToManyText(from: Table, to: Table): string {
  return `${from.name} and ${to.name} are many-to-many: that needs a join table, so no foreign key is written`;
}

function hasExpressionPart(index: Index): boolean {
  return index.parts.some((part) => "expression" in part);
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

/**
 * A copy of the diagram with every table and column comment left out, and the index comments where
 * they would be `--` lines too.
 */
function withoutComments(document: Diagram, sql: SqlDialect): Diagram {
  const copy = structuredClone(document);
  for (const table of copy.schema.tables) {
    table.comment = "";
    for (const column of table.columns) {
      column.comment = "";
    }
    if (sql.commentLines) {
      for (const index of table.indexes) {
        index.comment = "";
      }
    }
  }
  return copy;
}

export function writeSql(document: Diagram, sql: SqlDialect, options: SqlWriteOptions): string {
  const written = options.includeComments ? document : withoutComments(document, sql);
  return new SqlWriter(written, sql).write(options);
}
