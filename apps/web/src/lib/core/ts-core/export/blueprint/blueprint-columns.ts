// A table's columns as a Laravel Blueprint draft defines them (EX-04.2): the word of the type with
// its attributes, then the modifiers. Blueprint 2.13 splits a definition at its spaces and each word
// at its `:`, and writes the rest into PHP almost as it is, so whatever it would change on the way is
// left out and named in the omissions. A word stands only where it makes the call the Laravel
// migrations have (`laravel-column-types.ts`).
import type { Column, Default, Table } from "@dbtablesketch/core-protocol";

import { sqliteAffinity, type SqliteAffinity } from "../../type-catalog/sqlite-affinity";
import {
  isCurrentTime,
  resolvedType,
  type LaravelColumnContext,
  type ResolvedType,
} from "../laravel/laravel-columns";
import type { KeptType, LaravelDialect } from "../laravel/laravel-column-types";
import { primaryKeyColumnIds } from "../primary-key";
import { onOneLine } from "../sql/write-sql";
import { freeDraftName, takenName } from "./model-names";

/** One key of a model: a column's name with its definition, or a word Blueprint knows. */
export type DraftEntry = { key: string; definition: string | false };

export type DraftColumns = {
  entries: DraftEntry[];
  /** What the draft says otherwise than the diagram or not at all, a text each. */
  omissions: string[];
};

/** The start of a definition: the type's word, with `unsigned` and `autoIncrement`. */
type DraftType = {
  words: string[];
  isCounting: boolean;
  /** The word makes another type than the column's. */
  isNearest: boolean;
};

/** Keys of a model that Blueprint does not read as columns. */
const blueprintKeys: readonly string[] = [
  "timestamps",
  "timestampstz",
  "softdeletes",
  "softdeletestz",
  "relationships",
  "indexes",
];

/** The methods of the migrations Blueprint 2.13 has no word for. */
const methodsWithoutWord: readonly string[] = ["tinyText", "vector", "tsvector"];

/** For a type without a word or with params its word cannot take: the nearest that holds its values. */
const nearestWords: ReadonlyMap<string, string> = new Map([
  ["bit", "unsignedBigInteger"],
  ["boolean", "boolean"],
  ["cidr", "ipAddress"],
  ["decimal", "decimal:65,30"],
  ["float", "double"],
  ["inet4", "ipAddress"],
  ["inet6", "ipAddress"],
  ["interval", "string:255"],
  ["longblob", "binary"],
  ["mediumblob", "binary"],
  ["money", "decimal:19,2"],
  ["tinyblob", "binary:255"],
  ["tinytext", "string:255"],
  ["varchar", "text"],
  ["xmltype", "longText"],
]);

/** The same for SQL Server; a type that is not here is a text, if it has no method. */
const sqlserverNearestWords: ReadonlyMap<string, string> = new Map([
  ["datetime2", "dateTime:1"],
  ["decimal", "decimal:38,10"],
  ["hierarchyid", "binary:892"],
  ["image", "binary"],
  ["money", "decimal:19,4"],
  ["rowversion", "binary:8"],
  ["smalldatetime", "dateTime"],
  ["smallmoney", "decimal:10,4"],
]);

/** SQLite reads only the affinity of a type's name, so a word of the same one holds its values. */
const affinityWords: Record<SqliteAffinity, string> = {
  integer: "integer",
  text: "text",
  blob: "binary",
  real: "double",
  numeric: "decimal",
};

/** The words MySQL makes types of that take no default but an expression. */
const wordsWithoutDefault = /^(text|mediumText|longText|json|binary|geometry)$/;

/**
 * A text as a word's value, or null when it would come out as another: Blueprint cuts it at a `:`,
 * and a `"` gets a backslash in the PHP.
 */
export function draftValue(text: string): string | null {
  if (/[":\p{Cc}]/u.test(text)) {
    return null;
  }
  return /^[A-Za-z0-9_.+-]+$/.test(text) ? text : `"${text}"`;
}

/** The `enum` or `set` with its values, or null when Blueprint or Laravel would change one. */
function valuesWord(word: "enum" | "set", values: readonly string[]): string | null {
  // The values stand in PHP between double quotes, as JSON writes them.
  const isKept = (value: string) => /^[\x20-\x7e]*$/.test(value) && !/["':,$\\/]/.test(value);
  if (values.length === 0 || !values.every(isKept)) {
    return null;
  }
  if (word === "enum") {
    const written = values.map((value) =>
      /^[A-Za-z_][A-Za-z0-9_-]*$/.test(value) ? value : `"${value}"`,
    );
    return `enum:${written.join(",")}`;
  }
  // Only an enum's values lose their quotes, and PHP takes "0" for nothing.
  const written = values.join(",");
  return /\s/.test(written) || written === "" || written === "0" ? null : `set:${written}`;
}

/** The type's word with its attributes, or null when none makes the same type. */
function exactWord({ kept, method, typeName, isUnsigned }: ResolvedType): string | null {
  if (kept === null || !method || methodsWithoutWord.includes(method.method)) {
    return null;
  }
  if (method.method === "enum" || method.method === "set") {
    return valuesWord(method.method, kept.values ?? []);
  }
  if (!isUnsigned && typeName === "tinyint" && kept.params.length === 1 && kept.params[0] === 1) {
    return "boolean";
  }
  const methodArguments = method.methodArguments(kept);
  // PHP takes the attribute "0" for nothing, and no digits of a second are what Laravel writes then.
  if (
    methodArguments?.length === 0 ||
    (methodArguments?.length === 1 && methodArguments[0] === "0")
  ) {
    return method.method;
  }
  const attributes = methodArguments?.map((argument) => argument.replace(/^'(.*)'$/, "$1"));
  return attributes?.every((attribute) => /^\w+$/.test(attribute))
    ? `${method.method}:${attributes.join(",")}`
    : null;
}

/** The values of a column's enum, when it has one. */
function enumValues({ type }: Column, { namedEnum }: LaravelColumnContext): readonly string[] {
  if ("enum_id" in type) {
    return namedEnum?.values.map(({ name }) => name) ?? [];
  }
  return type.values ?? [];
}

/**
 * The type of a column that does not count. Where the dialect keeps an enum as a text with a check,
 * so does Laravel's `enum`.
 */
function plainType(
  column: Column,
  type: ResolvedType,
  context: LaravelColumnContext,
): DraftType & { losesValues: boolean } {
  const values = column.type.array_dims > 0 ? [] : enumValues(column, context);
  const isCheckedText = type.kept !== null && type.kept.values === null && values.length > 0;
  // The SQL for SQL Server has no check of a set, which holds several of its values at once.
  const isFreeSet = context.laravel.dialect === "sqlserver" && isSet(column);
  const checkedWord = isCheckedText && !isFreeSet ? valuesWord("enum", values) : null;
  const exact = checkedWord ?? exactWord(type);
  const word = exact ?? nearestWord(column, type, context);
  const isUnsigned = type.isUnsigned && !/^(decimal|boolean)/.test(word);
  return {
    words: [word, ...(isUnsigned ? ["unsigned"] : [])],
    isCounting: false,
    isNearest: exact === null,
    losesValues: isCheckedText && checkedWord === null,
  };
}

const isSet = ({ type }: Column): boolean => "name" in type && type.name.toLowerCase() === "set";

function nearestWord(column: Column, type: ResolvedType, context: LaravelColumnContext): string {
  const { laravel } = context;
  if (column.type.array_dims > 0) {
    return "json";
  }
  const values = enumValues(column, context);
  if (values.length > 0) {
    const longest = isSet(column) ? values.join(",").length : 0;
    return (
      (isSet(column) ? null : valuesWord("enum", values)) ?? (longest > 255 ? "text" : "string:255")
    );
  }
  if (laravel.dialect === "sqlserver") {
    return (
      sqlserverNearestWords.get(type.typeName) ??
      type.method?.method ??
      sqlserverTextWord(type) ??
      "text"
    );
  }
  // PostgreSQL's `bit` is a text of zeros and ones, MySQL's a number.
  const isBitText = type.typeName === "bit" && !laravel.hasUnsigned;
  const found = isBitText ? "text" : nearestWords.get(type.typeName);
  if (found) {
    return found;
  }
  if (type.method && !methodsWithoutWord.includes(type.method.method)) {
    return type.method.method;
  }
  if (laravel.countsOnlyAsKey) {
    return affinityWords[sqliteAffinity(type.typeName)];
  }
  return nationalTextWord(laravel.hasUnsigned ? type.kept : null) ?? "text";
}

/** `string:40` for SQL Server's `varchar(40)`, whose letters a draft does not limit. */
function sqlserverTextWord({ typeName, kept }: ResolvedType): string | null {
  const length = kept?.params[0] ?? 1;
  return /^(var)?char$/.test(typeName) &&
    typeof length === "number" &&
    Number.isInteger(length) &&
    length >= 1 &&
    // `nvarchar` takes half as many letters.
    length <= 4000
    ? `string:${length}`
    : null;
}

/** `string:40` for MySQL's `nvarchar(40)`, whose character set a draft does not name. */
function nationalTextWord(kept: KeptType | null): string | null {
  const length = kept?.params[0];
  return kept?.params.length === 1 &&
    typeof length === "number" &&
    Number.isInteger(length) &&
    length >= 1 &&
    /char/i.test(kept.name)
    ? `string:${length}`
    : null;
}

/** The type of a column that counts by itself, or null when the draft writes it as any other. */
function countingType(
  table: Table,
  column: Column,
  type: ResolvedType,
  { laravel }: LaravelColumnContext,
): DraftType | null {
  const primaryKey = primaryKeyColumnIds(table);
  const isWholeKey = primaryKey.length === 1 && primaryKey[0] === column.id;
  const counting = (...words: string[]): DraftType => ({
    words,
    isCounting: true,
    isNearest: false,
  });
  if (laravel.countsOnlyAsKey) {
    const counts = isWholeKey && column.auto_increment && laravel.sql.keyInColumn(column) !== null;
    return counts ? counting(column.name === "id" ? "id" : "increments") : null;
  }
  const { method, isUnsigned } = type;
  if (!method?.increments || !(column.auto_increment || method.isSerial)) {
    return null;
  }
  if (isWholeKey && (isUnsigned || !laravel.hasUnsigned)) {
    // Blueprint makes `id()` of `bigIncrements`, whatever the column's name.
    if (method.increments !== "bigIncrements") {
      return counting(method.increments);
    }
    if (column.name === "id") {
      return counting("id");
    }
  }
  // Laravel makes a counting column the key, unless the table names a key of its own, where MySQL
  // has to find it first.
  const place = primaryKey.indexOf(column.id);
  return place === 0 || (place > 0 && laravel.hasIdentity)
    ? counting(method.method, ...(isUnsigned ? ["unsigned"] : []), "autoIncrement")
    : null;
}

/** The default as a modifier, an empty text for none, or null when a draft cannot say it. */
function defaultWord(
  value: Default,
  { type: { array_dims: arrayDimensions } }: Column,
  type: ResolvedType,
  { words: [typeWord = ""], isNearest }: DraftType,
  { laravel }: LaravelColumnContext,
): string | null {
  const [word = ""] = typeWord.split(":");
  const isNumber = /^(unsigned)?(tiny|small|medium|big)?integer$|^decimal$/i.test(word);
  if (value.kind === "null") {
    return "";
  }
  if (value.kind === "expression") {
    // `now()` is another name for it, in SQL Server `getdate()`.
    const otherName = laravel.dialect === "sqlserver" ? "getdate()" : "now()";
    const expression = value.value.toLowerCase() === otherName ? "current_timestamp" : value.value;
    return !isNearest && isCurrentTime(expression, type, laravel) ? "useCurrent" : null;
  }
  const takesNoDefault = laravel.hasUnsigned && wordsWithoutDefault.test(word);
  // An array's default is no JSON.
  if (isNearest && (takesNoDefault || arrayDimensions > 0)) {
    return null;
  }
  if (value.kind === "string") {
    const text = value.value;
    const written = draftValue(text);
    // The PHP has these without quotes: a constant, a number with a base of eight, and `null`.
    const isMisread =
      text === "null" ||
      (word === "boolean" && !/^(true|false|0|1)$/i.test(text)) ||
      (isNumber && /^ *[+-]?0\d+ *$/.test(text));
    return written === null || isMisread || laravel.isDefaultTextRaw(text)
      ? null
      : `default:${written}`;
  }
  // Laravel quotes a number, which the types without a number's affinity would keep as a text.
  if (laravel.isDefaultNumberRaw(type.typeName) && !isNumber) {
    return null;
  }
  if (value.kind === "number") {
    return `default:${value.value}`;
  }
  return `default:${word === "boolean" ? value.value : Number(value.value)}`;
}

/** What an omission shows of the diagram, on one line. */
export const shown = (text: string): string => onOneLine(text).replace(/\p{Cc}/gu, " ");

/** A column's definition, with what it says otherwise than the diagram. */
export function columnDefinition(
  table: Table,
  column: Column,
  context: LaravelColumnContext,
): { definition: string; omissions: string[] } {
  const { laravel } = context;
  const type = resolvedType(column, context);
  const primaryKey = primaryKeyColumnIds(table);
  const isInKey = primaryKey.includes(column.id);
  const isWholeKey = isInKey && primaryKey.length === 1;
  const name = shown(column.name);
  const omissions: string[] = [];

  const counting = countingType(table, column, type, context);
  const plain = plainType(column, type, context);
  const written = counting ?? plain;
  if (counting === null) {
    const [word = ""] = plain.words;
    if (plain.isNearest) {
      const { namedEnum, enumTypeName } = context;
      const writtenColumn = { ...column, unsigned: type.isUnsigned };
      const sqlType = shown(laravel.sql.columnType(writtenColumn, { namedEnum, enumTypeName }));
      // SQLite's `boolean` has its word, which only gives it another number's name.
      if (sqlType.toLowerCase() !== word) {
        // A list of values may be long, so an enum is named without it.
        const lostType = type.kept?.values ? "its values" : sqlType;
        const shownWord = word.startsWith("enum:") ? "enum" : word;
        omissions.push(`${name} is written as ${shownWord}, since a draft cannot say ${lostType}`);
      }
    }
    if (plain.losesValues) {
      omissions.push(`${name} takes any text, since a draft cannot say its values`);
    }
    if (type.isUnsigned && word.startsWith("decimal")) {
      omissions.push(`${name} is not unsigned, since Blueprint makes no unsigned decimal`);
    }
    const isMeantToCount =
      !laravel.countsOnlyAsKey &&
      type.method?.increments &&
      (column.auto_increment || type.method.isSerial);
    if (isMeantToCount) {
      omissions.push(`${name} does not count, since Laravel would make it the primary key`);
    }
  }
  // Laravel's `identity` starts at 1 and goes on by 1, and is of whole numbers' types only.
  const counter =
    laravel.namesPrimaryKeys && column.auto_increment ? laravel.sql.autoIncrement(column) : null;
  if (counter !== null && (counting ? counter !== "IDENTITY(1,1)" : !type.method?.increments)) {
    const change = counting ? "counts from 1 by 1" : "does not count";
    omissions.push(`${name} ${change}, since a draft cannot say ${counter}`);
  }

  const words = [...written.words];
  if (column.nullable && !isInKey && !written.isCounting) {
    words.push("nullable");
  }
  // A counting column takes its values from the counter, not from a default.
  if (column.default && !written.isCounting) {
    const modifier = defaultWord(column.default, column, type, written, context);
    if (modifier === null) {
      const sqlDefault = shown(laravel.sql.defaultValue(column.default));
      omissions.push(`${name} has no default, since a draft cannot say ${sqlDefault}`);
    } else if (modifier !== "") {
      words.push(modifier);
    }
  }
  if (column.comment) {
    const comment = draftValue(column.comment);
    if (laravel.sql.describe) {
      omissions.push(
        `${name} has no comment, since Laravel writes none for SQL Server: ${shown(column.comment)}`,
      );
    } else if (comment === null) {
      omissions.push(`${name} has no comment, since a draft cannot say ${shown(column.comment)}`);
    } else {
      words.push(`comment:${comment}`);
    }
  }
  if (isWholeKey && !written.isCounting) {
    words.push("primary");
  } else if (column.unique && !isWholeKey) {
    words.push("unique");
  }
  return { definition: words.join(" "), omissions };
}

/**
 * The names of the columns in the draft, each once: a name PHP, Laravel or Blueprint would read as
 * something else is written otherwise. `hasMeta` tells that the model has a `meta` of its own.
 */
export function draftColumnNames(table: Table, hasMeta: boolean): Map<Column, string> {
  const taken = new Set<string>();
  return new Map(
    table.columns.map((column) => {
      const name = takenName(column.name);
      const isBlueprintKey = blueprintKeys.includes(name) || (hasMeta && name === "meta");
      return [column, freeDraftName(isBlueprintKey ? `${name}_column` : name, "_", taken)];
    }),
  );
}

/** The keys of a table's model: its columns, and the `false` of what Blueprint would add. */
export function draftColumns(
  table: Table,
  hasMeta: boolean,
  laravel: LaravelDialect,
  contextOf: (column: Column) => LaravelColumnContext,
): DraftColumns {
  const names = draftColumnNames(table, hasMeta);
  // What each column of `timestamps()` is; SQLite and SQL Server have one type for this and
  // `dateTime`.
  const isDatetime = laravel.timestamps.some(({ typeName }) => typeName === "datetime");
  const isTimestamp = isDatetime ? /^(timestamp|dateTime) nullable$/ : /^timestamp nullable$/;
  const omissions: string[] = [];
  const entries = table.columns.map((column) => {
    const key = names.get(column) ?? column.name;
    if (key !== column.name) {
      omissions.push(`${shown(column.name)} is named ${key}, since a draft cannot name it so`);
    }
    const written = columnDefinition(table, column, contextOf(column));
    omissions.push(...written.omissions);
    return { key, definition: written.definition };
  });
  const hasTimestamps = ["created_at", "updated_at"].every((timestampKey) =>
    entries.some(({ key, definition }) => key === timestampKey && isTimestamp.test(definition)),
  );
  return {
    entries: [
      ...(entries.some(({ key }) => key === "id")
        ? []
        : [{ key: "id", definition: false as const }]),
      ...entries.filter(({ key }) => !hasTimestamps || !/^(created|updated)_at$/.test(key)),
      ...(hasTimestamps ? [] : [{ key: "timestamps", definition: false as const }]),
    ],
    omissions,
  };
}
