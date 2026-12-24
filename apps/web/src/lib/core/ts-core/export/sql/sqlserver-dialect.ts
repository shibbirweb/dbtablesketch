// SQL Server's SQL (DB-15.7), from Microsoft's Transact-SQL reference (read 2026-12-23): names in
// brackets, texts as `N'...'`, `IDENTITY`, comments as the extended property `MS_Description`, and
// batches that end with `GO` lines, as `sqlcmd` and SQL Server Management Studio read them.
import type { Column, Default, Schema } from "@dbtablesketch/core-protocol";

import { sqlserverReservedWords } from "../../sqlserver-reserved-words";
import { hasExpressionPart, usualSqlRules, type SqlDialect } from "./sql-dialect";

const plainWord = /^[a-z_][a-z0-9_]*$/i;

/** Types of several words, such as `double precision`, are made of these (Data type synonyms). */
const longTypeName =
  /^(double|national|char|character|binary) (precision|varying|char|character|text)( varying)?$/i;

/** The types an identity may have; a decimal only without decimals (IDENTITY (Property)). */
const countingTypes = new Set(["tinyint", "smallint", "int", "integer", "bigint"]);
const decimalTypes = new Set(["decimal", "dec", "numeric"]);

function quoteName(name: string): string {
  return `[${name.replaceAll("]", "]]")}]`;
}

function quoteText(text: string): string {
  return `N'${text.replaceAll("'", "''")}'`;
}

/** A type name as it is, with its schema if it has one; in brackets when it is not plain words. */
function typeName(name: string): string {
  if (longTypeName.test(name)) {
    return name;
  }
  return name
    .split(".")
    .map((word) =>
      plainWord.test(word) && !sqlserverReservedWords.has(word.toLowerCase())
        ? word
        : quoteName(word),
    )
    .join(".");
}

export const sqlserverDialect: SqlDialect = {
  ...usualSqlRules,
  maximumNameLength: 128,
  dialects: ["sqlserver"],
  quoteName,
  quoteText,
  // There are no enums, sets, arrays or unsigned numbers; these are the types a change of dialect
  // gives them (DB-15.9).
  columnType({ type }: Column) {
    const name = "name" in type ? type.name.toLowerCase() : "enum";
    if (type.array_dims > 0 || name === "set") {
      return "nvarchar(max)";
    }
    if (!("name" in type) || type.values || name === "enum") {
      return "nvarchar(255)";
    }
    const params = type.params.length > 0 ? `(${type.params.join(", ")})` : "";
    return `${typeName(type.name)}${params}`;
  },
  autoIncrement({ type, identity }: Column) {
    if (!("name" in type) || type.array_dims > 0) {
      return null;
    }
    const name = type.name.toLowerCase();
    const canCount =
      countingTypes.has(name) || (decimalTypes.has(name) && (type.params[1] ?? 0) === 0);
    return canCount ? `IDENTITY(${identity?.seed ?? 1},${identity?.increment ?? 1})` : null;
  },
  defaultValue(value: Default) {
    switch (value.kind) {
      case "string":
        return quoteText(value.value);
      case "number":
        return String(value.value);
      case "boolean":
        return value.value ? "1" : "0";
      case "null":
        return "NULL";
      case "expression":
        return `(${value.value})`;
    }
  },
  hasEnumTypes: false,
  namesPrimaryKeys: true,
  hasSchemas: true,
  commentsInline: false,
  inlineIndex: null,
  createIndex(index, tableName, parts) {
    const kind = index.method === "spatial" ? "SPATIAL " : index.kind === "unique" ? "UNIQUE " : "";
    return `CREATE ${kind}INDEX ${quoteName(index.name ?? "")} ON ${tableName} (${parts});`;
  },
  writesIndexPrefixLength: false,
  takesOneUnnamedColumnCheck: false,
  // Error 8148
  takesOneColumnCheck: true,
  refusedIndexReason(index, table) {
    if (hasExpressionPart(index)) {
      return "is on an expression, which SQL Server does not index";
    }
    if (index.method === "fulltext") {
      return "is a full-text index, which SQL Server keeps in a catalog of its own";
    }
    // CREATE SPATIAL INDEX takes a bounding box for `geometry`, which a diagram does not have.
    const isOnGeography = index.parts.every((part) =>
      table.columns.some(
        ({ id, type }) =>
          "column_id" in part &&
          id === part.column_id &&
          "name" in type &&
          type.name.toLowerCase() === "geography",
      ),
    );
    return index.method === "spatial" && !isOnGeography
      ? "is a spatial index, which SQL Server makes only with the bounds of its values"
      : null;
  },
  expressionPart: (expression) => `(${expression})`,
  tableOptions: () => "",
  // A table that a foreign key names cannot be dropped (DROP TABLE), so those keys go first, the ones
  // of other tables too.
  dropTables: (tableNames) =>
    [
      "DECLARE @dropForeignKeys nvarchar(max) = N'';",
      "SELECT @dropForeignKeys = COALESCE(STRING_AGG(CONVERT(nvarchar(max), N'ALTER TABLE ' + QUOTENAME(OBJECT_SCHEMA_NAME(parent_object_id)) + N'.' + QUOTENAME(OBJECT_NAME(parent_object_id)) + N' DROP CONSTRAINT ' + QUOTENAME(name) + N';'), N' '), N'')",
      "FROM sys.foreign_keys",
      "WHERE referenced_object_id IN (",
      tableNames.map((tableName) => `  OBJECT_ID(${quoteText(tableName)})`).join(",\n"),
      ");",
      "EXEC sys.sp_executesql @dropForeignKeys;",
      `DROP TABLE IF EXISTS ${tableNames.join(", ")};`,
    ].join("\n"),
  dropType: () => null,
  hasTransactionalDdl: true,
  foreignKeysInTable: false,
  keyInColumn: () => null,
  uniqueKeysInTable: true,
  valuesBecomeChecks: true,
  commentLines: false,
  indexNamesAreGlobal: false,
  foreignKeySwitch: null,
  transaction: {
    begin: "SET XACT_ABORT ON;\nBEGIN TRANSACTION;\nGO",
    commit: "COMMIT;",
  },
  // `sqlcmd` starts with QUOTED_IDENTIFIER off, and a filtered index needs both on (CREATE INDEX).
  batches: { start: "SET ANSI_NULLS ON;\nSET QUOTED_IDENTIFIER ON;\nGO", end: "GO" },
  // CREATE SCHEMA has to be alone in its batch, so NOEXEC passes over it when the schema is there.
  createSchema({ name, comment }, isRepeatable) {
    const lines = [`CREATE SCHEMA ${quoteName(name)};`, "GO"];
    if (comment) {
      lines.push(describe([["SCHEMA", name]], comment), "GO");
    }
    return isRepeatable
      ? [
          `IF SCHEMA_ID(${quoteText(name)}) IS NOT NULL SET NOEXEC ON;`,
          "GO",
          ...lines,
          "SET NOEXEC OFF;",
          "GO",
        ].join("\n")
      : lines.join("\n");
  },
  describe: ({ schemaName, tableName, part }, comment) =>
    describe(
      [
        ["SCHEMA", schemaName ?? "dbo"],
        ["TABLE", tableName],
        ...(part ? [[part.kind.toUpperCase(), part.name] as const] : []),
      ],
      comment,
    ),
  writesNullAfterCounter: true,
  uniqueKeysTakeOneNull: true,
  ordersPrimaryKeys: true,
  hasRestrict: false,
  counterSwitch: (tableName) => ({
    on: `SET IDENTITY_INSERT ${tableName} ON;`,
    off: `SET IDENTITY_INSERT ${tableName} OFF;`,
  }),
  maximumInsertRows: 1000,
  // Error 1761
  takesSetNullOnRequiredColumns: false,
  createsTablesWithoutColumns: false,
  countsOneColumn: true,
};

/**
 * The statements that make a schema and its comment where they are not there yet, each to be sent
 * alone: a framework's migrations have no batches, and CREATE SCHEMA takes no condition.
 */
export function missingSchemaStatements({ name, comment }: Schema): string[] {
  const schemaId = `SCHEMA_ID(${quoteText(name)})`;
  return [
    `IF ${schemaId} IS NULL EXEC(${quoteText(`CREATE SCHEMA ${quoteName(name)}`)});`,
    ...(comment
      ? [
          `IF NOT EXISTS (SELECT 1 FROM sys.extended_properties WHERE class = 3 AND major_id = ${schemaId} AND name = N'MS_Description') ${describe([["SCHEMA", name]], comment)}`,
        ]
      : []),
  ];
}

/** The comment of the object that the levels lead to, each a type and a name. */
function describe(levels: readonly (readonly [string, string])[], comment: string): string {
  const levelTexts = levels.map(
    ([type, name], level) =>
      `, @level${level}type = N'${type}', @level${level}name = ${quoteText(name)}`,
  );
  return `EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = ${quoteText(comment)}${levelTexts.join("")};`;
}
