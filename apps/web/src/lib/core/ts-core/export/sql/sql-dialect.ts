// What differs between the SQL dialects the exporter writes (EX-02): quoting, column types and
// counters, defaults, comments, where indexes go, dropping and transactions. A new dialect is a
// new entry in the registry (./sql-exporter.ts), written against this shape.
import type { Column, Default, Dialect, Enum, Index, Table } from "@dbtablesketch/core-protocol";

export type SqlColumnContext = {
  /** The enum a column uses, when its type is a named enum. */
  namedEnum: Enum | undefined;
  /** The enum's name as it is written in SQL (with its schema). */
  enumTypeName: string | undefined;
};

export type SqlDialect = {
  dialects: readonly Dialect[];
  /** The longest name the dialect takes; longer generated index names are shortened (IX-05). */
  maximumNameLength: number;
  /** A name as an identifier, quoted where the dialect needs it. */
  quoteName: (name: string) => string;
  /** A string literal. */
  quoteText: (text: string) => string;
  /** The column's type with its params, arrays and attributes (`int unsigned`). */
  columnType: (column: Column, context: SqlColumnContext) => string;
  /** What follows the type for a counting column, or null when the type cannot count. */
  autoIncrement: (column: Column) => string | null;
  defaultValue: (value: Default) => string;
  /** Writes named enums as types before the tables (PostgreSQL), or inline (MySQL). */
  hasEnumTypes: boolean;
  /** Keeps the name of a composite primary key (MySQL always calls it PRIMARY). */
  namesPrimaryKeys: boolean;
  /** Writes schemas as `CREATE SCHEMA` before the tables. */
  hasSchemas: boolean;
  /** Column comments inside the column definition (MySQL) or as `COMMENT ON` after the table. */
  commentsInline: boolean;
  /** An index inside `CREATE TABLE` (MySQL), or null when indexes are separate statements. */
  inlineIndex: ((index: Index, parts: string) => string) | null;
  /** A separate `CREATE INDEX` statement (PostgreSQL). */
  createIndex: (index: Index, tableName: string, parts: string) => string;
  /** Writes a column part's prefix length, `name(42)` (MySQL). */
  writesIndexPrefixLength: boolean;
  /** Takes a column's check only alone, unnamed and after the comment (MariaDB); others go in the table. */
  takesOneUnnamedColumnCheck: boolean;
  /** Takes an index on an expression (not MariaDB). */
  hasExpressionIndexes: boolean;
  /** An expression index part as written in the dialect. */
  expressionPart: (expression: string) => string;
  /** Options after the closing parenthesis of `CREATE TABLE`. */
  tableOptions: (table: Table) => string;
  /** Statements that drop the tables (already quoted names) so the script can run again. */
  dropTables: (tableNames: string[]) => string;
  /** A statement that drops a type (enum) the script creates, or null where there are none. */
  dropType: (typeName: string) => string | null;
  /** Whether DDL can run inside a transaction (PostgreSQL), offered as wrap_in_transaction. */
  hasTransactionalDdl: boolean;
};
