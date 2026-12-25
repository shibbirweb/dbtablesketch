// Reads table-level keys and indexes of `CREATE TABLE` and `ALTER TABLE ... ADD` (IM-05.1,
// IM-05.2): primary keys, unique keys, plain, full-text and spatial indexes, foreign keys and
// checks, with an optional `CONSTRAINT name` in front.
import type { Column, Table } from "@dbtablesketch/core-protocol";

import { findColumn } from "../foreign-key-columns";
import {
  acceptConflictClause,
  defaultFrom,
  readReferences,
  skipCheckOptions,
  withoutOuterParentheses,
  type ColumnContext,
} from "./column-definition";
import { type WrittenIndex, type WrittenIndexPart } from "./sql-schema-builder";
import type { SqlFlavor, Token } from "./sql-statements";
import { endsSqlserverDefault, skipClustering } from "./sqlserver-columns";
import { splitAtCommas, type TokenReader } from "./token-reader";

/**
 * Words that start a table-level key, index or check rather than a column, in each dialect. MySQL
 * reserves all of its words; PostgreSQL has no `KEY`, `INDEX`, `FULLTEXT` or `SPATIAL` keys, so
 * there they are plain column names that pg_dump writes unquoted (`fulltext tsvector`). SQLite has
 * only the words every dialect has. SQL Server's `DEFAULT ... FOR column` is one only when a table is
 * altered.
 */
const tableConstraintWords: Record<SqlFlavor, readonly string[]> = {
  mysql: [
    "CONSTRAINT",
    "PRIMARY",
    "UNIQUE",
    "KEY",
    "INDEX",
    "FULLTEXT",
    "SPATIAL",
    "FOREIGN",
    "CHECK",
    "LIKE",
  ],
  postgresql: ["CONSTRAINT", "PRIMARY", "UNIQUE", "FOREIGN", "CHECK", "EXCLUDE", "LIKE"],
  sqlite: ["CONSTRAINT", "PRIMARY", "UNIQUE", "FOREIGN", "CHECK"],
  sqlserver: ["CONSTRAINT", "PRIMARY", "UNIQUE", "FOREIGN", "CHECK", "INDEX", "DEFAULT", "PERIOD"],
};

/** Whether the next tokens start a table-level key, index or check rather than a column. */
export function startsTableConstraint(reader: TokenReader): boolean {
  if (!reader.isAnyWord(tableConstraintWords[reader.flavor])) {
    return false;
  }
  // PostgreSQL does not reserve EXCLUDE either: `exclude boolean` is a column.
  if (reader.isWord("EXCLUDE")) {
    return reader.isWord("EXCLUDE", "USING") || reader.peek(1)?.value === "(";
  }
  // Nor does SQL Server reserve PERIOD, which names the columns of a versioned table.
  if (reader.isWord("PERIOD")) {
    return reader.isWord("PERIOD", "FOR");
  }
  return true;
}

/** Reads `USING method` (both dialects write it before or after the parts). */
function readMethod(reader: TokenReader): string | null {
  if (reader.acceptWords("USING")) {
    return reader.next()?.value.toLowerCase() ?? null;
  }
  return null;
}

/** Reads the parts of an index: columns (with a MySQL prefix length) or expressions. */
export function readIndexParts(reader: TokenReader, inside: Token[]): WrittenIndexPart[] {
  return splitAtCommas(inside).map((part) => {
    const partReader = reader.readerFor(part);
    let order: "asc" | "desc" = "asc";
    const orderAt = part.findIndex(
      (token) => token.kind === "word" && ["ASC", "DESC"].includes(token.value.toUpperCase()),
    );
    if (orderAt !== -1 && part[orderAt]!.value.toUpperCase() === "DESC") {
      order = "desc";
    }
    // `name(10)`: a MySQL prefix length, still the column.
    const hasPrefixLength =
      part[1]?.value === "(" && part[2]?.kind === "number" && part[3]?.value === ")";
    const isPlainColumn =
      partReader.isName() && (part.length === 1 || part[1]!.kind === "word" || hasPrefixLength);
    if (isPlainColumn) {
      const columnName = partReader.readName()!;
      if (hasPrefixLength && /^[1-9][0-9]*$/.test(part[2]!.value)) {
        return { columnName, order, length: Number(part[2]!.value) };
      }
      return { columnName, order };
    }
    const expressionTokens = orderAt === -1 ? part : part.slice(0, orderAt);
    let expression = reader.textOf(expressionTokens);
    if (expression.startsWith("(") && expression.endsWith(")")) {
      expression = expression.slice(1, -1).trim();
    }
    return { expression, order };
  });
}

/**
 * Whether the condition only leaves out the rows with a null in the index's own columns. A unique
 * index of SQL Server says with it what a unique key says in the other databases (DB-15.7).
 */
function leavesOutOnlyNulls(
  reader: TokenReader,
  condition: Token[],
  parts: readonly WrittenIndexPart[],
  table: Table,
): boolean {
  const conditionReader = reader.readerFor(withoutOuterParentheses(condition));
  const withoutNulls = new Set<Column | undefined>();
  do {
    withoutNulls.add(findColumn(table, conditionReader.readName() ?? ""));
    if (!conditionReader.acceptWords("IS", "NOT", "NULL")) {
      return false;
    }
  } while (conditionReader.acceptWords("AND"));
  const columns = parts.map((part) =>
    "columnName" in part ? findColumn(table, part.columnName) : undefined,
  );
  return (
    conditionReader.isAtEnd &&
    [...withoutNulls].every((column) => column && columns.includes(column)) &&
    columns.every((column) => column && (withoutNulls.has(column) || !column.nullable))
  );
}

/**
 * Reads the condition of an index on some of the rows, after its `WHERE`, and gives the kind the
 * index has without it. A condition that is not kept has a warning, and the index is no longer
 * unique then: a unique key would refuse rows the database takes; a plain index only promises less.
 */
export function readIndexCondition(
  reader: TokenReader,
  { imported, builder }: ColumnContext,
  index: Pick<WrittenIndex, "name" | "kind" | "parts">,
  line: number,
): "unique" | "index" {
  // SQL Server writes the index's storage after the condition.
  const tokens =
    reader.flavor === "sqlserver"
      ? reader.readUntil((next) => next.isAnyWord(["WITH", "ON"]))
      : reader.rest();
  const isUnique = index.kind === "unique";
  if (
    isUnique &&
    reader.flavor === "sqlserver" &&
    leavesOutOnlyNulls(reader, tokens, index.parts, imported.table)
  ) {
    return "unique";
  }
  const condition = reader.textOf(tokens);
  const named = `Index ${index.name ?? "on " + imported.table.name}`;
  builder.warn(
    line,
    isUnique
      ? `${named} is unique only for rows where ${condition}; it was imported as a plain index`
      : `${named} only covers rows where ${condition}; it was imported for every row`,
  );
  return "index";
}

/**
 * Reads the `INCLUDE (columns)` of an index in PostgreSQL and SQL Server. They are only stored
 * beside the index's own columns, so the index comes in without them and the log names them.
 */
export function readIncludedColumns(
  reader: TokenReader,
  { imported, builder }: ColumnContext,
  indexName: string | null,
  line: number,
): void {
  const columnNames = splitAtCommas(reader.readParenthesized() ?? []).flatMap(
    (part) => reader.readerFor(part).readName() ?? [],
  );
  const named = `Index ${indexName ?? "on " + imported.table.name}`;
  builder.warn(line, `${named}: INCLUDE (${columnNames.join(", ")}) is not kept`);
}

/** SQL Server's `DEFAULT value FOR column` in `ALTER TABLE ... ADD`. */
function readDefaultForColumn(reader: TokenReader, { imported, builder }: ColumnContext): void {
  const line = reader.line;
  const written = reader.readExpression(endsSqlserverDefault);
  reader.acceptWords("FOR");
  const columnName = reader.readName() ?? "";
  const column = findColumn(imported.table, columnName);
  if (!column) {
    builder.warn(
      line,
      `Default on ${imported.table.name} names column ${columnName}, which does not exist; it was not imported`,
    );
    return;
  }
  column.default = defaultFrom(
    written,
    reader,
    "name" in column.type ? column.type.name : "",
  ).value;
}

/** Skips index options after the parts: `COMMENT`, `WITH (...)`, `INCLUDE (...)` and the like. */
function readIndexOptions(reader: TokenReader, index: WrittenIndex, context: ColumnContext): void {
  const { builder } = context;
  const tableName = context.imported.table.name;
  while (!reader.isAtEnd) {
    if (acceptConflictClause(reader, builder, tableName)) {
      continue;
    }
    const line = reader.line;
    if (reader.flavor === "sqlserver" && reader.acceptWords("WHERE")) {
      index.kind = readIndexCondition(reader, context, index, line);
    } else if (reader.isWord("USING")) {
      index.method = readMethod(reader) ?? index.method;
    } else if (reader.acceptWords("INCLUDE")) {
      readIncludedColumns(reader, context, index.name, line);
    } else if (reader.acceptWords("COMMENT")) {
      index.comment = reader.readString() ?? "";
    } else if (reader.isWord("KEY_BLOCK_SIZE") || reader.isWord("WITH", "PARSER")) {
      reader.next();
      reader.acceptSymbol("=");
      reader.next();
    } else {
      reader.skipOne();
    }
  }
}

/** SQLite's `PRIMARY KEY (id AUTOINCREMENT)`: the column counts by itself. */
function readAutoincrementPart(
  reader: TokenReader,
  parts: Token[],
  { imported }: ColumnContext,
): void {
  const isAutoincrement = parts.some(
    (token) => token.kind === "word" && token.value.toUpperCase() === "AUTOINCREMENT",
  );
  const columnName = isAutoincrement ? reader.readerFor(parts).readName() : null;
  const column = columnName === null ? undefined : findColumn(imported.table, columnName);
  if (column) {
    column.auto_increment = true;
  }
}

/** Reads one table-level definition; returns false when it is not a key, index or check. */
export function readTableConstraint(reader: TokenReader, context: ColumnContext): boolean {
  if (!startsTableConstraint(reader)) {
    return false;
  }
  const { imported, builder } = context;
  const line = reader.line;
  let constraintName: string | null = null;
  if (reader.acceptWords("CONSTRAINT")) {
    constraintName = reader.isAnyWord(["PRIMARY", "UNIQUE", "FOREIGN", "CHECK", "EXCLUDE"])
      ? null
      : reader.readName();
  }
  if (reader.acceptWords("FOREIGN", "KEY")) {
    // MySQL allows an index name between FOREIGN KEY and the columns.
    if (reader.isName()) {
      reader.readName();
    }
    const columns = reader.readParenthesized() ?? [];
    const fromColumns = splitAtCommas(columns).map(
      (part) => reader.readerFor(part).readName() ?? "",
    );
    if (!reader.acceptWords("REFERENCES")) {
      builder.warn(
        line,
        `Foreign key on ${imported.table.name} has no REFERENCES; it was not imported`,
      );
      return true;
    }
    const foreignKey = readReferences(reader, fromColumns, constraintName, line);
    if (foreignKey) {
      imported.foreignKeys.push(foreignKey);
    }
    return true;
  }
  if (reader.flavor === "sqlserver" && reader.acceptWords("DEFAULT")) {
    readDefaultForColumn(reader, context);
    return true;
  }
  if (reader.acceptWords("CHECK")) {
    reader.acceptWords("NOT", "FOR", "REPLICATION");
    const written = reader.readParenthesized();
    const expression = written && reader.textOf(withoutOuterParentheses(written));
    if (expression) {
      imported.table.checks.push({
        id: builder.makeId(),
        name: constraintName,
        expression,
      });
    }
    skipCheckOptions(reader);
    acceptConflictClause(reader, builder, imported.table.name);
    return true;
  }
  if (reader.isAnyWord(["EXCLUDE", "LIKE", "PERIOD"])) {
    builder.warn(
      line,
      `${reader.textOf(reader.rest())} on ${imported.table.name} is not supported and was left out`,
    );
    return true;
  }
  const index: WrittenIndex = {
    name: constraintName,
    kind: "index",
    method: null,
    parts: [],
    comment: "",
  };
  if (reader.acceptWords("PRIMARY", "KEY")) {
    index.kind = "primary";
  } else if (reader.acceptWords("UNIQUE")) {
    index.kind = "unique";
    if (!reader.acceptWords("KEY")) {
      reader.acceptWords("INDEX");
    }
    reader.acceptWords("NULLS", "NOT", "DISTINCT");
  } else if (reader.isAnyWord(["FULLTEXT", "SPATIAL"])) {
    index.method = reader.next()!.value.toLowerCase();
    if (!reader.acceptWords("KEY")) {
      reader.acceptWords("INDEX");
    }
  } else {
    reader.next();
  }
  skipClustering(reader);
  if (reader.isName() && !reader.isWord("USING")) {
    index.name = reader.readName() ?? index.name;
  }
  if (reader.flavor === "sqlserver") {
    // `INDEX name UNIQUE NONCLUSTERED (columns)`
    if (reader.acceptWords("UNIQUE")) {
      index.kind = "unique";
    }
    skipClustering(reader);
  }
  index.method = readMethod(reader) ?? index.method;
  const parts = reader.readParenthesized();
  if (!parts) {
    builder.warn(line, `A key on ${imported.table.name} lists no columns; it was not imported`);
    return true;
  }
  index.parts = readIndexParts(reader, parts);
  readIndexOptions(reader, index, context);
  builder.addIndex(imported, index, line);
  if (index.kind === "primary" && reader.flavor === "sqlite") {
    readAutoincrementPart(reader, parts, context);
  }
  return true;
}
