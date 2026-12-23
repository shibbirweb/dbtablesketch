// SQLite SQL (DB-10.5, DB-10.4): every name in double quotes, keys, foreign keys and checks inside
// `CREATE TABLE`, `INTEGER PRIMARY KEY AUTOINCREMENT` for a counting key, `CREATE INDEX` after each
// table and comments as `--` lines. Checked in `sqlite3` 3.51.0.
import type { Column, ColumnType, Default } from "@dbtablesketch/core-protocol";

import { typeWordsNeedingQuotes } from "../../sqlite-reserved-words";
import { sqliteAffinity } from "../../type-catalog/sqlite-affinity";
import { usualSqlRules, type SqlDialect } from "./sql-dialect";

/** The defaults SQLite takes without parentheses. */
const bareDefaultExpression = /^current_(timestamp|date|time)$/i;

const plainWord = /^[a-z_][a-z0-9_$]*$/i;

function quoteName(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

function quoteText(text: string): string {
  return `'${text.replaceAll("'", "''")}'`;
}

/** A type name may be several words; it is quoted whole when SQLite cannot read one of them. */
function typeName(name: string): string {
  const isPlain = name
    .split(" ")
    .every((word) => plainWord.test(word) && !typeWordsNeedingQuotes.has(word.toLowerCase()));
  return isPlain ? name : quoteName(name);
}

/** SQLite takes one or two numbers after a type name and nothing else. */
function typeParams(params: (number | string)[]): string {
  const isWritten =
    (params.length === 1 || params.length === 2) &&
    params.every((param) => typeof param === "number");
  return isWritten ? `(${params.join(", ")})` : "";
}

/** The type when it is not an enum, a set or an array, which SQLite keeps as text. */
function plainType(type: ColumnType): Extract<ColumnType, { name: string }> | null {
  return "name" in type && type.values === undefined && type.array_dims === 0 ? type : null;
}

export const sqliteDialect: SqlDialect = {
  ...usualSqlRules,
  // SQLite has no limit of its own; MySQL's keeps generated names readable.
  maximumNameLength: 64,
  dialects: ["sqlite"],
  quoteName,
  quoteText,
  columnType(column: Column) {
    const type = plainType(column.type);
    return type === null ? "text" : `${typeName(type.name)}${typeParams(type.params)}`;
  },
  // Only `keyInColumn` counts; SQLite refuses AUTOINCREMENT anywhere else.
  autoIncrement: () => null,
  defaultValue(value: Default) {
    switch (value.kind) {
      case "string":
        return quoteText(value.value);
      case "number":
        return String(value.value);
      case "boolean":
        return value.value ? "TRUE" : "FALSE";
      case "null":
        return "NULL";
      case "expression":
        return bareDefaultExpression.test(value.value) ? value.value : `(${value.value})`;
    }
  },
  hasEnumTypes: false,
  namesPrimaryKeys: true,
  hasSchemas: false,
  commentsInline: false,
  inlineIndex: null,
  createIndex(index, tableName, parts) {
    const name = index.name === null ? "" : ` ${quoteName(index.name)}`;
    return `CREATE ${index.kind === "unique" ? "UNIQUE INDEX" : "INDEX"}${name} ON ${tableName} (${parts});`;
  },
  writesIndexPrefixLength: false,
  takesOneUnnamedColumnCheck: false,
  expressionPart: (expression) => `(${expression})`,
  tableOptions: () => "",
  // SQLite drops one table per statement.
  dropTables: (tableNames) =>
    tableNames.map((tableName) => `DROP TABLE IF EXISTS ${tableName};`).join("\n"),
  dropType: () => null,
  hasTransactionalDdl: true,
  createsTablesWithoutColumns: false,
  foreignKeysInTable: true,
  keyInColumn(column) {
    const type = plainType(column.type);
    if (type === null) {
      return null;
    }
    // A counting key of any integer type: SQLite takes AUTOINCREMENT only on the name INTEGER (D17).
    if (column.auto_increment) {
      return sqliteAffinity(type.name) === "integer" ? "INTEGER PRIMARY KEY AUTOINCREMENT" : null;
    }
    const isRowidAlias = type.name.toLowerCase() === "integer" && type.params.length === 0;
    return isRowidAlias ? "INTEGER PRIMARY KEY" : null;
  },
  uniqueKeysInTable: true,
  valuesBecomeChecks: true,
  commentLines: true,
  indexNamesAreGlobal: true,
  foreignKeySwitch: { off: "PRAGMA foreign_keys = OFF;", on: "PRAGMA foreign_keys = ON;" },
  createSchema: () => "",
};
