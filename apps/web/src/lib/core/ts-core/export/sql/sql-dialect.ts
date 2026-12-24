// What differs between the SQL dialects the exporter writes (EX-02): quoting, column types and
// counters, defaults, comments, where indexes go, dropping and transactions. A new dialect is a
// new entry in the registry (./sql-exporter.ts), written against this shape.
import type {
  Column,
  Default,
  Dialect,
  Enum,
  Index,
  Schema,
  Table,
} from "@dbtablesketch/core-protocol";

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
  /** Takes one check in a column's definition, the check of its values too (SQL Server). */
  takesOneColumnCheck: boolean;
  /**
   * Why the dialect cannot have an index (on an expression in MariaDB), as what follows its name:
   * "is on an expression, which MariaDB does not index"; null when it can.
   */
  refusedIndexReason: (index: Index, table: Table) => string | null;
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
  /** Foreign keys as lines of their table's `CREATE TABLE` (SQLite), or as `ALTER TABLE` at the end. */
  foreignKeysInTable: boolean;
  /**
   * What a column that is the whole primary key writes in place of its type, `NOT NULL`, counter,
   * default and key line (SQLite's `INTEGER PRIMARY KEY`), or null when it is written as any other.
   */
  keyInColumn: (column: Column) => string | null;
  /** A unique index on columns is a `UNIQUE (...)` line of its table (SQLite). */
  uniqueKeysInTable: boolean;
  /** The values of an enum column become a check on it (SQLite, which has no enums). */
  valuesBecomeChecks: boolean;
  /** Comments are `--` lines above what they describe (SQLite, which keeps no comments). */
  commentLines: boolean;
  /** Index names are unique in the whole database, tables included, so a taken one is numbered (SQLite). */
  indexNamesAreGlobal: boolean;
  /**
   * The lines around a script with sample rows or DROP statements that switch foreign keys off and
   * on, outside the transaction (SQLite), or null.
   */
  foreignKeySwitch: { off: string; on: string } | null;
  /** The lines that start and end a transaction. */
  transaction: { begin: string; commit: string };
  /**
   * For scripts that clients send in batches (SQL Server): the lines every script starts with, and
   * the line that ends a batch, which follows the DROP statements and the script; or null.
   */
  batches: { start: string; end: string } | null;
  /** Makes a schema, or, when `isRepeatable`, only one that is not there yet. */
  createSchema: (schema: Schema, isRepeatable: boolean) => string;
  /**
   * The statement for the comment of a table, or of the column, index or constraint in it, or null
   * where the script has `COMMENT ON` or keeps comments elsewhere.
   */
  describe: ((place: DescribedPlace, comment: string) => string) | null;
  /** Writes `NULL` as well as `NOT NULL`, and both after the counter (SQL Server). */
  writesNullAfterCounter: boolean;
  /**
   * A unique key takes one row with null (SQL Server) instead of any number, so a key over a column
   * that may be null is a unique index of the rows without nulls.
   */
  uniqueKeysTakeOneNull: boolean;
  /** Keeps the order of a primary key's columns, `DESC` (SQL Server). */
  ordersPrimaryKeys: boolean;
  /** Has the action `RESTRICT`; SQL Server has only `NO ACTION`, which does the same there. */
  hasRestrict: boolean;
  /** The lines around rows that bring values for the table's counter (SQL Server), or null. */
  counterSwitch: ((tableName: string) => { off: string; on: string }) | null;
  /** The most rows one `INSERT` takes (1,000 in SQL Server), or null. */
  maximumInsertRows: number | null;
  /** A foreign key may set null a column that is never null, which fails later (not in MySQL). */
  takesSetNullOnRequiredColumns: boolean;
  /** An enum may have no values yet (not in MySQL). */
  takesEnumsWithoutValues: boolean;
  /** Creates a table without columns (PostgreSQL); one that is refused is left out. */
  createsTablesWithoutColumns: boolean;
  /** Only one column of a table may count, and a second one is written without its counter. */
  countsOneColumn: boolean;
};

/** A table, or one thing in it, that a comment describes. */
export type DescribedPlace = {
  /** Null for the dialect's default schema. */
  schemaName: string | null;
  tableName: string;
  part: { kind: "column" | "index" | "constraint"; name: string } | null;
};

/** What a dialect does unless it says otherwise. */
export const usualSqlRules = {
  refusedIndexReason: () => null,
  transaction: { begin: "BEGIN;", commit: "COMMIT;" },
  batches: null,
  describe: null,
  writesNullAfterCounter: false,
  uniqueKeysTakeOneNull: false,
  ordersPrimaryKeys: false,
  hasRestrict: true,
  counterSwitch: null,
  maximumInsertRows: null,
  takesSetNullOnRequiredColumns: true,
  takesEnumsWithoutValues: true,
  createsTablesWithoutColumns: true,
  countsOneColumn: false,
  takesOneColumnCheck: false,
} satisfies Partial<SqlDialect>;

export function hasExpressionPart(index: Index): boolean {
  return index.parts.some((part) => "expression" in part);
}
