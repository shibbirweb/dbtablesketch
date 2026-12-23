// MySQL SQL (EX-02.1; MariaDB builds on it, ./mariadb-dialect.ts): backtick names, inline keys and comments, `AUTO_INCREMENT`,
// `unsigned`, and named enums written as inline `enum(...)` values.
import type { Column, Default } from "@dbtablesketch/core-protocol";

import { usualSqlRules, type SqlColumnContext, type SqlDialect } from "./sql-dialect";

/**
 * A string literal. NUL and Ctrl-Z are written as `\0` and `\Z`, as mysqldump writes them: the
 * mysql client refuses a raw NUL in a statement (EX-02.2).
 */
function quoteText(text: string): string {
  const escaped = text
    .replaceAll("\\", "\\\\")
    .replaceAll("'", "''")
    .replaceAll("\0", "\\0")
    .replaceAll("\x1a", "\\Z");
  return `'${escaped}'`;
}

/** Defaults MySQL takes without parentheses; other expressions need them (MySQL 8). */
const bareDefaultExpression =
  /^(current_timestamp|now|localtime|localtimestamp|current_date|current_time)(\(\d*\))?$/i;

function typeParams(params: (number | string)[]): string {
  return params.length > 0 ? `(${params.join(", ")})` : "";
}

export const mysqlDialect: SqlDialect = {
  ...usualSqlRules,
  maximumNameLength: 64,
  dialects: ["mysql"],
  quoteName: (name) => `\`${name.replaceAll("`", "``")}\``,
  quoteText,
  columnType(column: Column, context: SqlColumnContext) {
    const type = column.type;
    let written: string;
    if ("enum_id" in type) {
      const values = context.namedEnum?.values.map((value) => quoteText(value.name)) ?? [];
      written = `enum(${values.join(", ")})`;
    } else if (type.values) {
      written = `${type.name}(${type.values.map(quoteText).join(", ")})`;
    } else {
      written = `${type.name}${typeParams(type.params)}`;
    }
    // MySQL has no array columns; an array is kept as JSON.
    if (type.array_dims > 0) {
      written = "json";
    }
    return column.unsigned ? `${written} UNSIGNED` : written;
  },
  autoIncrement: () => "AUTO_INCREMENT",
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
  namesPrimaryKeys: false,
  hasSchemas: false,
  commentsInline: true,
  inlineIndex(index, parts) {
    const name = index.name === null ? "" : ` \`${index.name.replaceAll("`", "``")}\``;
    const method = index.method?.toLowerCase();
    if (method === "fulltext" || method === "spatial") {
      return `${method.toUpperCase()} KEY${name} (${parts})`;
    }
    const using = method === "btree" || method === "hash" ? ` USING ${method.toUpperCase()}` : "";
    const comment = index.comment ? ` COMMENT ${quoteText(index.comment)}` : "";
    return `${index.kind === "unique" ? "UNIQUE KEY" : "KEY"}${name} (${parts})${using}${comment}`;
  },
  createIndex: () => "",
  writesIndexPrefixLength: true,
  takesOneUnnamedColumnCheck: false,
  expressionPart: (expression) => `(${expression})`,
  tableOptions: (table) => (table.comment ? ` COMMENT=${quoteText(table.comment)}` : ""),
  dropTables: (tableNames) =>
    [
      "SET FOREIGN_KEY_CHECKS = 0;",
      `DROP TABLE IF EXISTS ${tableNames.join(", ")};`,
      "SET FOREIGN_KEY_CHECKS = 1;",
    ].join("\n"),
  dropType: () => null,
  hasTransactionalDdl: false,
  foreignKeysInTable: false,
  keyInColumn: () => null,
  uniqueKeysInTable: false,
  valuesBecomeChecks: false,
  commentLines: false,
  indexNamesAreGlobal: false,
  foreignKeySwitch: null,
  createSchema: () => "",
  takesSetNullOnRequiredColumns: false,
  takesEnumsWithoutValues: false,
  createsTablesWithoutColumns: false,
};
