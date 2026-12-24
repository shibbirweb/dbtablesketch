// Writes a diagram as SQL DDL (EX-02.1): `BEGIN;` when asked to wrap it in a transaction, then
// the DROP statements for the tables and enum types when asked, so the script runs again on the
// same database; schemas and enum types where the dialect has them, then one `CREATE TABLE` per
// table with its columns, primary key, unique keys, checks, indexes and comments, then the sample
// rows as `INSERT`s when asked, the foreign keys as `ALTER TABLE` statements, so tables may refer
// to each other in any order, and `COMMIT;` last when wrapping. Schemas are never dropped. SQLite
// (DB-10.5) has its keys, foreign keys and checks inside `CREATE TABLE` and its comments as `--`
// lines, and SQL Server (DB-15.7) its script in batches; the writer asks the dialect's fields, never
// its name. What the database refuses is left out, with a `--` line above the table.
import type {
  Check,
  Column,
  Diagram,
  Enum,
  Id,
  Index,
  RecordValue,
  ReferentialAction,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";

import { generatedIndexName, shortenedName } from "../../index-names";
import { isDefaultSchemaName, schemaNameKey } from "../../schema-names";
import { orderedPrimaryIndex, primaryKeyColumnIds } from "../primary-key";
import { documentWithoutRefused, isRefusedTable, refusedTexts } from "../refused-by-database";
import {
  hasExpressionPart,
  type DescribedPlace,
  type SqlColumnContext,
  type SqlDialect,
} from "./sql-dialect";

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

/** The words of an action as the dialect takes them. */
export function writtenActionWords(action: ReferentialAction, sql: SqlDialect): string {
  return referentialActionWords[action === "restrict" && !sql.hasRestrict ? "no_action" : action];
}

/** A key or an index with a comment. */
type DescribedKey = { part: DescribedPlace["part"]; comment: string };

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
    /** The document with what the database refuses, which `document` is without. */
    private readonly wholeDocument: Diagram = document,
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
    const { batches, transaction } = this.sql;
    if (batches) {
      blocks.push(batches.start);
    }
    const foreignKeySwitch =
      dropStatements !== null || inserts.length > 0 ? this.sql.foreignKeySwitch : null;
    if (foreignKeySwitch) {
      blocks.push(foreignKeySwitch.off);
    }
    if (options.wrapInTransaction) {
      blocks.push(transaction.begin);
    }
    if (dropStatements !== null) {
      blocks.push(batches ? `${dropStatements}\n${batches.end}` : dropStatements);
    }
    const schemas = this.schemaStatements(options.includeDropStatements);
    if (schemas.length > 0) {
      blocks.push(schemas.join("\n"));
    }
    blocks.push(...this.enumTypeStatements());
    for (const table of this.document.schema.tables) {
      const statements = isRefusedTable(table, this.sql) ? [] : [this.tableStatements(table)];
      blocks.push([...this.refusedLines(table), ...statements].join("\n"));
    }
    blocks.push(...inserts);
    const foreignKeys = this.document.schema.relationships
      .map((relationship) => this.foreignKeyStatement(relationship))
      .filter((statement) => statement !== null);
    if (foreignKeys.length > 0) {
      blocks.push(foreignKeys.join("\n"));
    }
    if (options.wrapInTransaction) {
      blocks.push(transaction.commit);
    }
    if (foreignKeySwitch) {
      blocks.push(foreignKeySwitch.on);
    }
    if (batches) {
      blocks.push(batches.end);
    }
    return `${blocks.join("\n\n")}\n`;
  }

  /**
   * The schemas, made only where they are missing when `isRepeatable`. A diagram from another
   * dialect can name the default schema, which is always there, or one schema twice in two cases.
   */
  private schemaStatements(isRepeatable: boolean): string[] {
    if (!this.sql.hasSchemas) {
      return [];
    }
    const { dialect, schema } = this.document;
    const madeKeys = new Set<string>();
    return schema.schemas
      .filter(({ name }) => {
        const key = schemaNameKey(dialect, name);
        const isMissing = !isDefaultSchemaName(dialect, name) && !madeKeys.has(key);
        madeKeys.add(key);
        return isMissing;
      })
      .map((namespace) => this.sql.createSchema(namespace, isRepeatable));
  }

  /** What the table has otherwise than the diagram, as `--` lines. */
  private refusedLines(table: Table): string[] {
    const wholeTable = this.wholeDocument.schema.tables.find(({ id }) => id === table.id);
    return wholeTable
      ? refusedTexts(wholeTable, this.wholeDocument, this.sql).map(
          (text) => `-- ${onOneLine(text)}`,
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

  /** `[CONSTRAINT n ]PRIMARY KEY (...)` of a table that has a key. */
  primaryKeyClause(table: Table): string {
    const keyName = table.indexes.find((index) => index.kind === "primary")?.name ?? null;
    const orderedIndex = orderedPrimaryIndex(table, this.sql);
    const keyParts = orderedIndex
      ? this.indexParts(table, orderedIndex)
      : this.columnNames(table, primaryKeyColumnIds(table));
    return `${this.constraintName(this.sql.namesPrimaryKeys ? keyName : null)}PRIMARY KEY (${keyParts})`;
  }

  /** The statements that keep the comments of a table, its columns and these keys (SQL Server). */
  describeStatements(table: Table, describedKeys: readonly DescribedKey[]): string[] {
    const { describe } = this.sql;
    if (!describe) {
      return [];
    }
    const schemaName = this.schemaName(table.schema_id) ?? null;
    return [
      { part: null, comment: table.comment },
      ...table.columns.map(({ name, comment }) => ({
        part: { kind: "column" as const, name },
        comment,
      })),
      ...describedKeys,
    ]
      .filter(({ comment }) => comment !== "")
      .map(({ part, comment }) => describe({ schemaName, tableName: table.name, part }, comment));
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
      addLine(this.primaryKeyClause(table));
    }
    const checksOutsideColumns = table.columns.flatMap((column) =>
      this.writesOwnChecks(column) ? [] : column.checks,
    );
    for (const check of [...checksOutsideColumns, ...table.checks]) {
      addLine(this.checkClause(check));
    }
    const statement = (text: string): TableStatement => ({ text, isComment: false });
    const commentLine = (text: string): TableStatement => ({ text, isComment: true });
    const separateIndexes: TableStatement[] = table.columns
      .filter((column) => this.isUniqueWithNulls(table, column))
      .map((column) => {
        const name = this.indexName(table, uniqueIndexOf(column));
        return statement(this.uniqueColumnIndexStatement(table, column, name));
      });
    const leftOutIndexes: TableStatement[] = [];
    const describedKeys: DescribedKey[] = [];
    for (const index of table.indexes) {
      if (index.kind === "primary") {
        continue;
      }
      const parts = this.indexParts(table, index);
      const named = { ...index, name: this.indexName(table, index) };
      const describe = (kind: "index" | "constraint") =>
        describedKeys.push({ part: { kind, name: named.name }, comment: index.comment });
      if (this.isUniqueKeyWithNulls(table, index)) {
        separateIndexes.push(statement(this.uniqueIndexWithoutNulls(table, index, named.name)));
        describe("index");
        continue;
      }
      if (this.isUniqueKeyInTable(index)) {
        // A key needs a name to have a comment.
        const name = this.sql.describe && index.comment ? named.name : index.name;
        addLine(`${this.constraintName(name)}UNIQUE (${parts})`, index.comment);
        describe("constraint");
        continue;
      }
      if (this.isLeftOut(table, index)) {
        leftOutIndexes.push(commentLine(`-- ${this.leftOutIndexText(table, index)}`));
      } else if (this.sql.inlineIndex) {
        addLine(this.sql.inlineIndex(named, parts));
      } else {
        separateIndexes.push(
          ...this.commentLinesOf(index.comment).map(commentLine),
          statement(this.sql.createIndex(named, tableName, parts)),
        );
        describe("index");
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
    if (this.sql.describe) {
      statements.push(...this.describeStatements(table, describedKeys).map(statement));
    } else if (!this.sql.commentsInline && !this.sql.commentLines) {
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
  isLeftOut(table: Table, index: Index): boolean {
    return this.sql.refusedIndexReason(index, table) !== null;
  }

  /** Whether the column says `NOT NULL`. */
  private isRequired(table: Table, column: Column): boolean {
    // Where nullable columns say so too, a key's column and a counting one may not.
    return (
      !column.nullable ||
      (this.sql.writesNullAfterCounter &&
        (this.counterOf(column) !== null || primaryKeyColumnIds(table).includes(column.id)))
    );
  }

  private counterOf(column: Column): string | null {
    return column.auto_increment ? this.sql.autoIncrement(column) : null;
  }

  /**
   * The columns whose nulls a unique key has to leave out; none for a key that a foreign key names,
   * which has to hold every row.
   */
  private nullableKeyColumns(table: Table, index: Index): Column[] {
    if (!this.sql.uniqueKeysTakeOneNull) {
      return [];
    }
    const columnIds = index.parts.flatMap((part) => ("column_id" in part ? [part.column_id] : []));
    const isReferenced = this.document.schema.relationships.some(
      ({ kind, to }) =>
        kind !== "many_to_many" &&
        to.table_id === table.id &&
        to.column_ids.length === columnIds.length &&
        to.column_ids.every((columnId) => columnIds.includes(columnId)),
    );
    return isReferenced
      ? []
      : table.columns.filter(
          (column) => columnIds.includes(column.id) && !this.isRequired(table, column),
        );
  }

  /** Whether a unique index is written as one of the rows without nulls. */
  isUniqueKeyWithNulls(table: Table, index: Index): boolean {
    return this.isUniqueKeyInTable(index) && this.nullableKeyColumns(table, index).length > 0;
  }

  /** Whether a unique column is written as an index of the rows without nulls. */
  isUniqueWithNulls(table: Table, column: Column): boolean {
    return (
      column.unique &&
      !column.primary_key &&
      this.nullableKeyColumns(table, uniqueIndexOf(column)).length > 0
    );
  }

  /** The index of a unique column's rows without nulls. */
  uniqueColumnIndexStatement(table: Table, column: Column, name: string): string {
    return this.uniqueIndexWithoutNulls(table, uniqueIndexOf(column), name);
  }

  private uniqueIndexWithoutNulls(table: Table, index: Index, name: string): string {
    const condition = this.nullableKeyColumns(table, index)
      .map((column) => `${this.sql.quoteName(column.name)} IS NOT NULL`)
      .join(" AND ");
    return `CREATE UNIQUE INDEX ${this.sql.quoteName(name)} ON ${this.tableName(table)} (${this.indexParts(table, index)}) WHERE ${condition};`;
  }

  /** Why an index is not written, on one line. */
  leftOutIndexText(table: Table, index: Index): string {
    const reason = this.sql.refusedIndexReason(index, table) ?? "";
    return onOneLine(
      `Index ${this.indexName(table, index)} on ${table.name} ${reason}, so it is not written`,
    );
  }

  /** A statement that adds an index with this name to a table that exists. */
  addIndexStatement(table: Table, index: Index, name: string): string {
    if (this.isUniqueKeyWithNulls(table, index)) {
      return this.uniqueIndexWithoutNulls(table, index, name);
    }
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
    if (this.sql.takesOneColumnCheck) {
      return column.checks.length + this.valuesChecks(column).length <= 1;
    }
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
    const counter = this.counterOf(column);
    const isRequired = this.isRequired(table, column);
    if (this.sql.writesNullAfterCounter) {
      words.push(...(counter ? [counter] : []), isRequired ? "NOT NULL" : "NULL");
    } else {
      words.push(...(isRequired ? ["NOT NULL"] : []), ...(counter ? [counter] : []));
    }
    // A counting column takes its values from the counter, not from a default.
    if (!counter && column.default) {
      words.push(`DEFAULT ${this.sql.defaultValue(column.default)}`);
    }
    if (column.unique && !column.primary_key && !this.isUniqueWithNulls(table, column)) {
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
      return this.sql.defaultValue({ kind: "boolean", value });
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
    const columnNames = this.columnNames(table, table.records.columns);
    const rowsPerInsert = this.sql.maximumInsertRows ?? rows.length;
    const statements: string[] = [];
    for (let start = 0; start < rows.length; start += rowsPerInsert) {
      const insertedRows = rows.slice(start, start + rowsPerInsert).join(",\n");
      statements.push(`INSERT INTO ${tableName} (${columnNames}) VALUES\n${insertedRows};`);
    }
    const { columns } = table.records;
    const hasCounterValues = table.columns.some(
      (column) => columns.includes(column.id) && this.counterOf(column) !== null,
    );
    const counterSwitch = hasCounterValues ? this.sql.counterSwitch?.(tableName) : null;
    if (counterSwitch) {
      statements.unshift(counterSwitch.on);
      statements.push(counterSwitch.off);
    }
    return statements.join("\n");
  }

  /** `[CONSTRAINT n ]FOREIGN KEY (...) REFERENCES ...`, or null when no key can be written. */
  foreignKeyClause(relationship: Relationship): string | null {
    const from = this.tables.get(relationship.from.table_id);
    const to = this.tables.get(relationship.to.table_id);
    if (!from || !to || relationship.kind === "many_to_many") {
      return null;
    }
    const onDelete = relationship.on_delete
      ? ` ON DELETE ${writtenActionWords(relationship.on_delete, this.sql)}`
      : "";
    const onUpdate = relationship.on_update
      ? ` ON UPDATE ${writtenActionWords(relationship.on_update, this.sql)}`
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

/** The text with its line breaks turned into spaces, for a comment of one line. */
export function onOneLine(text: string): string {
  return text.replace(/[\r\n]+/g, " ");
}

/** A column's unique key as an index, without a name. */
function uniqueIndexOf(column: Column): Index {
  return {
    id: column.id,
    name: null,
    kind: "unique",
    method: null,
    parts: [{ column_id: column.id, order: "asc" }],
    comment: "",
  };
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
 * they would be `--` lines or statements too, with those of the schemas.
 */
function withoutComments(document: Diagram, sql: SqlDialect): Diagram {
  const copy = structuredClone(document);
  for (const table of copy.schema.tables) {
    table.comment = "";
    for (const column of table.columns) {
      column.comment = "";
    }
    if (sql.commentLines || sql.describe) {
      for (const index of table.indexes) {
        index.comment = "";
      }
    }
  }
  for (const schema of copy.schema.schemas) {
    schema.comment = "";
  }
  return copy;
}

export function writeSql(document: Diagram, sql: SqlDialect, options: SqlWriteOptions): string {
  const written = options.includeComments ? document : withoutComments(document, sql);
  return new SqlWriter(documentWithoutRefused(written, sql), sql, written).write(options);
}
