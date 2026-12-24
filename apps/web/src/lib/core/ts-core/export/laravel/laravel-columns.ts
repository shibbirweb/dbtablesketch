// A table's columns as statements of a Laravel 13 `Schema::create` (EX-03.2): the Blueprint method
// of the type with its modifiers, or `rawColumn` with the type as the dialect's SQL writes it.
// Keys, unique constraints and indexes are not here, since they have names and may be of several
// columns.
import type { Column, Default, Enum, Table } from "@dbtablesketch/core-protocol";

import { findCatalogType } from "../../type-catalog";
import { orderedPrimaryIndex, primaryKeyColumnIds } from "../primary-key";
import {
  catalogTypeName,
  type KeptType,
  type LaravelDialect,
  type TypeMethod,
} from "./laravel-column-types";
import { isSplitName } from "./laravel-keys";
import { phpCommentLines, phpText, phpValue } from "./php-text";

/** What a column's statement needs beyond the column and its table. */
export type LaravelColumnContext = {
  laravel: LaravelDialect;
  /** The enum a column uses, when its type is a named enum. */
  namedEnum?: Enum | undefined;
  /** The name of the column's enum type as SQL writes it, where enums are types (PostgreSQL). */
  enumTypeName?: string | undefined;
  /** Check clauses (`CHECK (...)`) that have to stand in the column (SQLite). */
  checks?: readonly string[];
  /** What the column's keys add after its modifiers, `->primary()` or `->unique()`. */
  keyModifiers?: string;
};

export type LaravelColumn = {
  /**
   * The comment lines above the statement, then the statement. A line break inside an element is
   * part of a PHP string, so only the start of an element may be indented.
   */
  lines: string[];
  /** Laravel makes the column the primary key, unless the table has a `primary()` of its own. */
  isPrimaryKey: boolean;
};

/** The start of a statement, up to the modifiers every column has. */
type ColumnStart = {
  /** `$table->integer('quantity')->unsigned()`. */
  text: string;
  isCounting: boolean;
  /** Written with `rawColumn`. */
  isRaw: boolean;
  isPrimaryKey: boolean;
  /** Why the column is raw, or an empty text. */
  comment: string;
};

/** A column's type with the method that makes it. */
export type ResolvedType = {
  kept: KeptType | null;
  /** The catalog's name of the kept type; empty when only SQL can say it. */
  typeName: string;
  /** The type's entry, also when it cannot take the params. */
  method: TypeMethod | undefined;
  isUnsigned: boolean;
};

export function resolvedType(column: Column, context: LaravelColumnContext): ResolvedType {
  const { laravel } = context;
  const kept = laravel.keptType(column, sqlContext(context));
  const typeName = kept === null ? "" : catalogTypeName(laravel, kept.name);
  const takesUnsigned =
    laravel.hasUnsigned &&
    findCatalogType(laravel.dialect, typeName)?.supports.includes("unsigned") === true;
  return {
    kept,
    typeName,
    method: laravel.methods.find((candidate) => candidate.typeName === typeName),
    isUnsigned: column.unsigned && takesUnsigned,
  };
}

function sqlContext({ namedEnum, enumTypeName }: LaravelColumnContext) {
  return { namedEnum, enumTypeName };
}

/** `$table->method('name', arguments)`. */
function methodCall(method: string, column: Column, methodArguments: readonly string[] = []) {
  return `$table->${method}(${[phpText(column.name), ...methodArguments].join(", ")})`;
}

function rawStart(
  column: Column,
  type: ResolvedType,
  context: LaravelColumnContext,
  comment?: string,
  counter: string | null = null,
): ColumnStart {
  const { sql } = context.laravel;
  const plainSqlType = sql.columnType(
    { ...column, unsigned: type.isUnsigned },
    sqlContext(context),
  );
  const sqlType = counter === null ? plainSqlType : `${plainSqlType} ${counter}`;
  // A list of values may be long, so an enum is named without it.
  const shownType = type.kept?.values ? type.typeName : sqlType;
  return {
    text: methodCall("rawColumn", column, [
      phpText([sqlType, ...(context.checks ?? [])].join(" ")),
    ]),
    isCounting: counter !== null,
    isRaw: true,
    isPrimaryKey: false,
    comment: comment ?? `No Blueprint method makes ${shownType}`,
  };
}

/**
 * Whether only SQL writes the primary key as it is: Laravel's `primary()` knows no order, and splits
 * a name.
 */
export function isPrimaryKeyInSql(table: Table, laravel: LaravelDialect): boolean {
  const parts = orderedPrimaryIndex(table, laravel.sql)?.parts ?? [];
  return (
    laravel.namesPrimaryKeys &&
    (isSplitName(primaryKeyName(table) ?? "") || parts.some(({ order }) => order === "desc"))
  );
}

/** The name the primary key has of its own. */
export function primaryKeyName(table: Table): string | null {
  return table.indexes.find(({ kind }) => kind === "primary")?.name || null;
}

/** The start of a column that counts by SQL Server's `identity`, or null when it does not count. */
function identityStart(
  table: Table,
  column: Column,
  type: ResolvedType,
  context: LaravelColumnContext,
): ColumnStart | null {
  const { laravel } = context;
  const counter = column.auto_increment ? laravel.sql.autoIncrement(column) : null;
  if (counter === null) {
    return null;
  }
  const { method } = type;
  // Laravel's `identity` starts at 1 and goes on by 1.
  if (!method?.increments || counter !== "IDENTITY(1,1)") {
    return rawStart(column, type, context, undefined, counter);
  }
  const primaryKey = primaryKeyColumnIds(table);
  if (primaryKey.length === 0 || isPrimaryKeyInSql(table, laravel)) {
    const comment = `Laravel makes a counting ${type.typeName} the primary key at once, which does not fit here`;
    return rawStart(column, type, context, comment, counter);
  }
  const isWholeKey = primaryKey.length === 1 && primaryKey[0] === column.id;
  return {
    text: isWholeKey
      ? incrementsCall(column, method.increments, laravel)
      : `${methodCall(method.method, column)}->autoIncrement()`,
    isCounting: true,
    isRaw: false,
    isPrimaryKey: isWholeKey && primaryKeyName(table) === null,
    comment: "",
  };
}

/** The start of a column that counts by itself, or null when it is written as any other. */
function countingStart(
  table: Table,
  column: Column,
  type: ResolvedType,
  context: LaravelColumnContext,
): ColumnStart | null {
  const { laravel } = context;
  if (laravel.namesPrimaryKeys) {
    return identityStart(table, column, type, context);
  }
  const primaryKey = primaryKeyColumnIds(table);
  const isWholeKey = primaryKey.length === 1 && primaryKey[0] === column.id;
  const counting = { isCounting: true, isRaw: false, isPrimaryKey: true, comment: "" };
  const keyInColumn = column.auto_increment ? laravel.sql.keyInColumn(column) : null;
  if (laravel.countsOnlyAsKey && isWholeKey && keyInColumn !== null) {
    if (context.checks?.length) {
      const definition = phpText([keyInColumn, ...context.checks].join(" "));
      return {
        ...counting,
        text: methodCall("rawColumn", column, [definition]),
        isRaw: true,
        comment: checksComment,
      };
    }
    return {
      ...counting,
      text: incrementsCall(column, type.method?.increments ?? "increments", laravel),
    };
  }
  const { method } = type;
  if (
    !method?.increments ||
    laravel.countsOnlyAsKey ||
    !(column.auto_increment || method.isSerial)
  ) {
    return null;
  }
  if (isWholeKey && (type.isUnsigned || !laravel.hasUnsigned)) {
    return { ...counting, text: incrementsCall(column, method.increments, laravel) };
  }
  if (laravel.hasIdentity && !isWholeKey) {
    if (!method.isSerial) {
      return {
        ...counting,
        text: `${methodCall(method.method, column)}->generatedAs()`,
        isPrimaryKey: false,
      };
    }
    // Without a `primary()` in the table, Laravel would make the serial its key.
    if (primaryKey.length === 0) {
      const comment = `Laravel makes a ${type.typeName} the primary key, which it is not here`;
      return { ...rawStart(column, type, context, comment), isCounting: true };
    }
  }
  return {
    ...counting,
    text: `${methodCall(integerMethodName(method, type), column)}->autoIncrement()`,
  };
}

/** `id()` for a counting `bigint` named `id`, and for any counting `id` where all are one size. */
function incrementsCall(column: Column, increments: string, laravel: LaravelDialect): string {
  return column.name === "id" && (increments === "bigIncrements" || laravel.countsOnlyAsKey)
    ? "$table->id()"
    : methodCall(increments, column);
}

const checksComment = "SQLite adds no check to a table that exists";

function integerMethodName({ method }: TypeMethod, { isUnsigned }: ResolvedType): string {
  return isUnsigned ? `unsigned${method.charAt(0).toUpperCase()}${method.slice(1)}` : method;
}

function columnStart(table: Table, column: Column, context: LaravelColumnContext): ColumnStart {
  const type = resolvedType(column, context);
  const counting = countingStart(table, column, type, context);
  if (counting) {
    return counting;
  }
  const { kept, method, isUnsigned } = type;
  const methodArguments = kept === null ? null : (method?.methodArguments(kept) ?? null);
  if (kept === null || !method || methodArguments === null) {
    return rawStart(column, type, context);
  }
  if (context.checks?.length) {
    return rawStart(column, type, context, checksComment);
  }
  const start = { isCounting: false, isRaw: false, isPrimaryKey: false, comment: "" };
  if (method.increments !== null) {
    const isBoolean =
      type.typeName === "tinyint" && kept.params.length === 1 && kept.params[0] === 1;
    return {
      ...start,
      text: methodCall(
        isBoolean && !isUnsigned ? "boolean" : integerMethodName(method, type),
        column,
      ),
    };
  }
  return {
    ...start,
    text: `${methodCall(method.method, column, methodArguments)}${isUnsigned ? "->unsigned()" : ""}`,
  };
}

/** Whether Laravel's `useCurrent()` writes this expression for the type. */
export function isCurrentTime(
  expression: string,
  type: ResolvedType,
  laravel: LaravelDialect,
): boolean {
  const match = /^current_timestamp(\((\d*)\))?$/i.exec(expression);
  if (!type.method?.takesCurrentTime || !match || type.kept === null) {
    return false;
  }
  return laravel.currentTimeHasPrecision
    ? Number(match[2] ?? 0) === Number(type.kept.params[0] ?? 0)
    : match[1] === undefined;
}

function defaultModifier(
  value: Default,
  column: Column,
  context: LaravelColumnContext,
  isRaw: boolean,
): string {
  const { laravel } = context;
  const type = resolvedType(column, context);
  const asSql = () => `->default(DB::raw(${phpText(laravel.sql.defaultValue(value))}))`;
  switch (value.kind) {
    case "null":
      return "";
    case "expression":
      // Laravel reads `useCurrent()` in its types' methods only, never on a raw column.
      return !isRaw && isCurrentTime(value.value, type, laravel) ? "->useCurrent()" : asSql();
    case "string":
      return laravel.isDefaultTextRaw(value.value) ? asSql() : `->default(${phpText(value.value)})`;
    case "number":
    case "boolean":
      return laravel.isDefaultNumberRaw(type.typeName)
        ? asSql()
        : `->default(${phpValue(value.value)})`;
  }
}

/** `nullable()`, the default and the comment of a column, in this order. */
export function columnModifiers(
  table: Table,
  column: Column,
  context: LaravelColumnContext,
  { isCounting, isRaw } = { isCounting: false, isRaw: false },
): string {
  const isInKey = primaryKeyColumnIds(table).includes(column.id);
  return [
    column.nullable && !isInKey && !isCounting ? "->nullable()" : "",
    // A counting column takes its values from the counter, not from a default.
    column.default && !isCounting ? defaultModifier(column.default, column, context, isRaw) : "",
    column.comment && !context.laravel.sql.commentLines && !context.laravel.sql.describe
      ? `->comment(${phpText(column.comment)})`
      : "",
  ].join("");
}

/** The column's comment as `//` lines, where the database keeps no comments (SQLite). */
export function columnCommentLines(column: Column, { laravel }: LaravelColumnContext): string[] {
  return column.comment && laravel.sql.commentLines ? phpCommentLines(column.comment) : [];
}

export function columnStatement(
  table: Table,
  column: Column,
  context: LaravelColumnContext,
): LaravelColumn {
  const start = columnStart(table, column, context);
  const modifiers = columnModifiers(table, column, context, start);
  const comment = start.comment
    ? ` ${phpCommentLines(start.comment.replace(/[\r\n]+/g, " ")).join("")}`
    : "";
  return {
    lines: [
      ...columnCommentLines(column, context),
      `${start.text}${modifiers}${context.keyModifiers ?? ""};${comment}`,
    ],
    isPrimaryKey: start.isPrimaryKey,
  };
}

/**
 * `timestamps()` for a `created_at` and an `updated_at` that stand one after the other and are what
 * it makes, with the place of the first; null when the table has no such two.
 */
export function timestampsStatement(
  table: Table,
  laravel: LaravelDialect,
): { statement: string; firstPosition: number } | null {
  const primaryKey = primaryKeyColumnIds(table);
  const isTimestamp = (column: Column | undefined, name: string, wantedTypeName: string) =>
    column !== undefined &&
    column.name === name &&
    "name" in column.type &&
    column.type.params.length === 0 &&
    column.type.array_dims === 0 &&
    column.type.values === undefined &&
    catalogTypeName(laravel, column.type.name) === wantedTypeName &&
    column.nullable &&
    !column.unique &&
    !primaryKey.includes(column.id) &&
    column.default === null &&
    column.comment === "" &&
    column.checks.length === 0;
  for (const { typeName, methodArguments } of laravel.timestamps) {
    const firstPosition = table.columns.findIndex(
      (column, position) =>
        isTimestamp(column, "created_at", typeName) &&
        isTimestamp(table.columns[position + 1], "updated_at", typeName),
    );
    if (firstPosition !== -1) {
      return { statement: `$table->timestamps(${methodArguments});`, firstPosition };
    }
  }
  return null;
}

/** Whether `foreignId()` makes the column's type: a `bigint`, unsigned where there is such a thing. */
export function isForeignIdColumn(column: Column, laravel: LaravelDialect): boolean {
  return (
    "name" in column.type &&
    column.type.array_dims === 0 &&
    catalogTypeName(laravel, column.type.name) === "bigint" &&
    !column.auto_increment &&
    (column.unsigned || !laravel.hasUnsigned)
  );
}
