// The Blueprint method of each column type (EX-03.2), one list per dialect. A method is listed only
// when Laravel 13 makes the same type of it, on SQLite one of the same affinity; every other type is
// written with `rawColumn`. A new dialect is a new entry in `laravelDialects`.
import type { Column, Dialect, Schema } from "@dbtablesketch/core-protocol";

import { findCatalogType } from "../../type-catalog";
import { sqliteAffinity } from "../../type-catalog/sqlite-affinity";
import { mariadbDialect } from "../sql/mariadb-dialect";
import { mysqlDialect } from "../sql/mysql-dialect";
import { postgresqlDialect } from "../sql/postgresql-dialect";
import type { SqlColumnContext, SqlDialect } from "../sql/sql-dialect";
import { sqliteDialect } from "../sql/sqlite-dialect";
import { missingSchemaStatements, sqlserverDialect } from "../sql/sqlserver-dialect";
import { phpText, phpValue } from "./php-text";

type TypeParams = readonly (number | string)[];

/** A type as the dialect keeps it: an array may be `json`, an enum `text`. */
export type KeptType = { name: string; params: TypeParams; values: readonly string[] | null };

/** The method's arguments after the column's name, or null when it cannot make the type. */
type MethodArguments = (type: KeptType) => string[] | null;

export type TypeMethod = {
  /** The catalog's name of the type. */
  typeName: string;
  method: string;
  methodArguments: MethodArguments;
  /** The method of a counting key of this type, for an integer type. */
  increments: string | null;
  /** A type that always counts (PostgreSQL's `serial`). */
  isSerial: boolean;
  /** Takes `useCurrent()` for `CURRENT_TIMESTAMP`. */
  takesCurrentTime: boolean;
};

const wholeNumber = (param: number | string | undefined): param is number =>
  typeof param === "number" && Number.isInteger(param);

const noParams: MethodArguments = ({ params }) => (params.length === 0 ? [] : null);

/** An integer's display width says nothing about its values, so it is left out. */
const anyParams: MethodArguments = () => [];

const always =
  (...written: string[]): MethodArguments =>
  ({ params }) =>
    params.length === 0 ? written : null;

/** One length of 1 or more, since Laravel reads 0 as none; `fallback` is the length of a type without. */
const lengthParam =
  (fallback: number | null, ...after: string[]): MethodArguments =>
  ({ params }) => {
    const length = params.length === 0 ? fallback : params[0];
    return params.length <= 1 && wholeNumber(length ?? undefined) && Number(length) >= 1
      ? [String(length), ...after]
      : null;
  };

/** SQLite's `varchar`: Laravel leaves the length out there, so it may be missing. */
const optionalLength: MethodArguments = (type) =>
  type.params.length === 0 ? [] : lengthParam(null)(type);

/** `decimal`'s digits; `withoutParams` are the arguments of a type that names none. */
const digits =
  (withoutParams: string[] | null): MethodArguments =>
  ({ params }) => {
    if (params.length === 0) {
      return withoutParams;
    }
    const [precision, scale = 0] = params;
    return params.length <= 2 && wholeNumber(precision) && wholeNumber(scale)
      ? [String(precision), String(scale)]
      : null;
  };

/** The digits of a second, from 0 to 6; `withoutParams` are the arguments of a type that names none. */
const secondDigits =
  (withoutParams: string[], lowest = 0, highest = 6): MethodArguments =>
  ({ params }) => {
    if (params.length === 0) {
      return withoutParams;
    }
    const precision = params[0];
    return params.length === 1 &&
      wholeNumber(precision) &&
      precision >= lowest &&
      precision <= highest
      ? [String(precision)]
      : null;
  };

/** Laravel writes the values into the SQL as they are, so one that needs escaping cannot pass. */
const valueList: MethodArguments = ({ values }) =>
  values === null || values.some((value) => needsMysqlEscape(value) || value.includes("'"))
    ? null
    : [phpValue(values)];

/** `geometry(Point, 4326)`: a shape and the number of its coordinate system, 0 for none. */
const shape: MethodArguments = ({ params }) => {
  const [kind, system = 0] = params;
  if (kind === undefined) {
    return [];
  }
  return params.length <= 2 && typeof kind === "string" && wholeNumber(system)
    ? [phpText(kind), String(system)]
    : null;
};

/** Whether MySQL reads a character of the text as an escape, or its client refuses it. */
export function needsMysqlEscape(text: string): boolean {
  return ["\\", "\0", "\x1a"].some((character) => text.includes(character));
}

function typeMethod(
  typeName: string,
  method: string,
  methodArguments: MethodArguments = noParams,
  options: Partial<TypeMethod> = {},
): TypeMethod {
  return {
    typeName,
    method,
    methodArguments,
    increments: null,
    isSerial: false,
    takesCurrentTime: false,
    ...options,
  };
}

const integerMethod = (typeName: string, method: string, increments: string): TypeMethod =>
  typeMethod(typeName, method, anyParams, { increments });

const serialMethod = (typeName: string, method: string, increments: string): TypeMethod =>
  typeMethod(typeName, method, noParams, { increments, isSerial: true });

const momentMethod = (typeName: string, method: string, withoutParams: string[]): TypeMethod =>
  typeMethod(typeName, method, secondDigits(withoutParams), { takesCurrentTime: true });

const shapes = [
  "point",
  "linestring",
  "polygon",
  "multipoint",
  "multilinestring",
  "multipolygon",
  "geometrycollection",
];

const mysqlMethods: readonly TypeMethod[] = [
  integerMethod("tinyint", "tinyInteger", "tinyIncrements"),
  integerMethod("smallint", "smallInteger", "smallIncrements"),
  integerMethod("mediumint", "mediumInteger", "mediumIncrements"),
  integerMethod("int", "integer", "increments"),
  integerMethod("bigint", "bigInteger", "bigIncrements"),
  typeMethod("decimal", "decimal", digits(["10", "0"])),
  typeMethod("float", "float", always("24")),
  typeMethod("double", "double"),
  typeMethod("boolean", "boolean"),
  typeMethod("varchar", "string", lengthParam(255)),
  typeMethod("char", "char", lengthParam(1)),
  typeMethod("tinytext", "tinyText"),
  typeMethod("text", "text"),
  typeMethod("mediumtext", "mediumText"),
  typeMethod("longtext", "longText"),
  typeMethod("binary", "binary", lengthParam(1, "true")),
  typeMethod("varbinary", "binary", lengthParam(255)),
  typeMethod("blob", "binary"),
  typeMethod("enum", "enum", valueList),
  typeMethod("set", "set", valueList),
  typeMethod("date", "date"),
  momentMethod("datetime", "dateTime", []),
  momentMethod("timestamp", "timestamp", []),
  typeMethod("time", "time", secondDigits([])),
  typeMethod("year", "year"),
  typeMethod("json", "json"),
  typeMethod("geometry", "geometry"),
  ...shapes.map((name) => typeMethod(name, "geometry", always(phpText(name)))),
  typeMethod("vector", "vector", optionalLength),
];

/**
 * A time without a precision keeps 6 digits of a second in PostgreSQL, while Laravel's methods write
 * 0 when they are given none, so the 6 is written.
 */
const postgresqlSecondDigits = ["6"];

const postgresqlMethods: readonly TypeMethod[] = [
  integerMethod("smallint", "smallInteger", "smallIncrements"),
  integerMethod("integer", "integer", "increments"),
  integerMethod("bigint", "bigInteger", "bigIncrements"),
  serialMethod("smallserial", "smallInteger", "smallIncrements"),
  serialMethod("serial", "integer", "increments"),
  serialMethod("bigserial", "bigInteger", "bigIncrements"),
  typeMethod("decimal", "decimal", digits(null)),
  typeMethod("real", "float", always("24")),
  typeMethod("double precision", "double"),
  typeMethod("varchar", "string", lengthParam(null)),
  typeMethod("char", "char", lengthParam(1)),
  typeMethod("text", "text"),
  typeMethod("date", "date"),
  typeMethod("time", "time", secondDigits(postgresqlSecondDigits)),
  typeMethod("timetz", "timeTz", secondDigits(postgresqlSecondDigits)),
  momentMethod("timestamp", "timestamp", postgresqlSecondDigits),
  momentMethod("timestamptz", "timestampTz", postgresqlSecondDigits),
  typeMethod("boolean", "boolean"),
  typeMethod("uuid", "uuid"),
  typeMethod("json", "json"),
  typeMethod("jsonb", "jsonb"),
  typeMethod("bytea", "binary"),
  typeMethod("inet", "ipAddress"),
  typeMethod("macaddr", "macAddress"),
  typeMethod("tsvector", "tsvector"),
  typeMethod("geometry", "geometry", shape),
  typeMethod("geography", "geography", shape),
  typeMethod("vector", "vector", optionalLength),
];

// `boolean` is not here: its affinity is numeric, and that of Laravel's `tinyint(1)` is integer.
const sqliteMethods: readonly TypeMethod[] = [
  integerMethod("integer", "integer", "increments"),
  integerMethod("int", "integer", "increments"),
  integerMethod("bigint", "bigInteger", "bigIncrements"),
  typeMethod("real", "double"),
  typeMethod("double", "double"),
  typeMethod("float", "float"),
  typeMethod("text", "text"),
  typeMethod("varchar", "string", optionalLength),
  typeMethod("blob", "binary"),
  typeMethod("numeric", "decimal", digits([])),
  typeMethod("decimal", "decimal", digits([])),
  typeMethod("date", "date"),
  typeMethod("datetime", "dateTime", noParams, { takesCurrentTime: true }),
];

/** SQL Server keeps up to 7 digits, and Laravel writes no digits at all for 0, which means 7 there. */
const sqlserverSecondDigits = (withoutParams: string[]) => secondDigits(withoutParams, 1, 7);

const sqlserverMethods: readonly TypeMethod[] = [
  integerMethod("tinyint", "tinyInteger", "tinyIncrements"),
  integerMethod("smallint", "smallInteger", "smallIncrements"),
  integerMethod("int", "integer", "increments"),
  integerMethod("bigint", "bigInteger", "bigIncrements"),
  typeMethod("decimal", "decimal", digits(["18", "0"])),
  typeMethod("float", "float", optionalLength),
  typeMethod("real", "float", always("24")),
  typeMethod("bit", "boolean"),
  typeMethod("nvarchar", "string", lengthParam(1)),
  typeMethod("nvarchar(max)", "text"),
  typeMethod("nchar", "char", lengthParam(1)),
  typeMethod("binary", "binary", lengthParam(1, "true")),
  typeMethod("varbinary", "binary", lengthParam(1)),
  typeMethod("varbinary(max)", "binary"),
  typeMethod("date", "date"),
  typeMethod("time", "time", sqlserverSecondDigits([])),
  typeMethod("datetime", "dateTime", noParams, { takesCurrentTime: true }),
  typeMethod("datetime2", "dateTime", sqlserverSecondDigits(["7"]), { takesCurrentTime: true }),
  typeMethod("datetimeoffset", "dateTimeTz", sqlserverSecondDigits([]), { takesCurrentTime: true }),
  typeMethod("uniqueidentifier", "uuid"),
  typeMethod("geometry", "geometry"),
  typeMethod("geography", "geography"),
];

/** The types a quoted number becomes a number in, as SQL Server reads `DEFAULT '1'`. */
const sqlserverNumbers = new Set([
  "tinyint",
  "smallint",
  "int",
  "bigint",
  "decimal",
  "float",
  "real",
  "bit",
]);

/** The Blueprint method that makes an index, with its algorithm when it takes one. */
export type LaravelIndexMethod = {
  /** `sql` for an index that only SQL makes at the right time. */
  method: "index" | "fullText" | "spatialIndex" | "sql";
  algorithm: string | null;
};

const plainIndex: LaravelIndexMethod = { method: "index", algorithm: null };

/** What differs between the dialects in a migration's columns and indexes. */
export type LaravelDialect = {
  dialect: Dialect;
  sql: SqlDialect;
  methods: readonly TypeMethod[];
  /** The type the dialect keeps for a column, or null when only its SQL can say it. */
  keptType: (column: Column, context: SqlColumnContext) => KeptType | null;
  /** Aliases, in lower case, that the catalog reads as a type which is not quite the same. */
  isAnotherType: (typeName: string) => boolean;
  /** Integers and decimals may be unsigned. */
  hasUnsigned: boolean;
  /** A table may have no columns (PostgreSQL). */
  takesTablesWithoutColumns: boolean;
  /** `CURRENT_TIMESTAMP` has to have the column's precision (MySQL). */
  currentTimeHasPrecision: boolean;
  /** A counting column may be an identity, which need not be a key (PostgreSQL, SQL Server). */
  hasIdentity: boolean;
  /**
   * Laravel's `primary()` writes the key's name, and a counting column is an `identity` by its type,
   * which Laravel makes the key unless the table has a `primary()` (SQL Server).
   */
  namesPrimaryKeys: boolean;
  /** Laravel puts a table's name into a text as it is when it drops the table (SQL Server). */
  dropsByNameInText: boolean;
  /** A column counts only when it is the whole key, whatever its integer type (SQLite). */
  countsOnlyAsKey: boolean;
  /** A text default that Laravel does not escape as the dialect needs, since it doubles only quotes. */
  isDefaultTextRaw: (text: string) => boolean;
  /** Types (by catalog name) that would keep Laravel's quoted numbers as text. */
  isDefaultNumberRaw: (typeName: string) => boolean;
  /** The types of the columns `timestamps()` makes, each with its arguments. */
  timestamps: readonly { typeName: string; methodArguments: string }[];
  /** The statements that make a schema which may be there already. */
  schemaStatements: (schema: Schema) => string[];
  /** How Laravel makes an index of a method (`btree`, `gin`), given in lower case. */
  indexMethod: (method: string) => LaravelIndexMethod;
};

/** The type as it is written, unless the column has a named enum, which `enumType` answers. */
function typeOf({ type }: Column, enumType: () => KeptType | null): KeptType | null {
  return "enum_id" in type
    ? enumType()
    : { name: type.name, params: type.params, values: type.values ?? null };
}

const plainType = (name: string): KeptType => ({ name, params: [], values: null });

/**
 * The types the SQL export writes for enums, sets and arrays; `nvarchar(max)` and `varbinary(max)`
 * are types of their own here, since Laravel has other methods for them.
 */
function sqlserverKeptType({ type }: Column): KeptType {
  if (type.array_dims > 0) {
    return plainType("nvarchar(max)");
  }
  const name = "name" in type ? type.name.toLowerCase() : "enum";
  if (name === "set") {
    return plainType("nvarchar(max)");
  }
  if (!("name" in type) || type.values || name === "enum") {
    return { name: "nvarchar", params: [255], values: null };
  }
  const [length] = type.params;
  if (type.params.length === 1 && typeof length === "string" && length.toLowerCase() === "max") {
    return plainType(`${findCatalogType("sqlserver", type.name)?.name ?? name}(max)`);
  }
  return { name: type.name, params: type.params, values: null };
}

const mysql: LaravelDialect = {
  dialect: "mysql",
  sql: mysqlDialect,
  methods: mysqlMethods,
  keptType: (column, { namedEnum }) =>
    column.type.array_dims > 0
      ? plainType("json")
      : typeOf(column, () => ({
          name: "enum",
          params: [],
          values: namedEnum?.values.map((value) => value.name) ?? [],
        })),
  // The national types have a character set of their own.
  isAnotherType: (typeName) => /^(nchar|nvarchar|national)/.test(typeName),
  hasUnsigned: true,
  takesTablesWithoutColumns: false,
  currentTimeHasPrecision: true,
  hasIdentity: false,
  namesPrimaryKeys: false,
  dropsByNameInText: false,
  countsOnlyAsKey: false,
  isDefaultTextRaw: needsMysqlEscape,
  isDefaultNumberRaw: (typeName) => typeName === "bit",
  timestamps: [{ typeName: "timestamp", methodArguments: "" }],
  schemaStatements: () => [],
  indexMethod(method) {
    switch (method) {
      case "fulltext":
        return { method: "fullText", algorithm: null };
      case "spatial":
        return { method: "spatialIndex", algorithm: null };
      case "btree":
      case "hash":
        return { method: "index", algorithm: method };
      default:
        return plainIndex;
    }
  },
};

export const laravelDialects: readonly LaravelDialect[] = [
  mysql,
  {
    ...mysql,
    dialect: "mariadb",
    sql: mariadbDialect,
    methods: [...mysqlMethods, typeMethod("uuid", "uuid")],
  },
  {
    dialect: "postgresql",
    sql: postgresqlDialect,
    methods: postgresqlMethods,
    keptType(column, { enumTypeName }) {
      if (column.type.array_dims > 0) {
        return null;
      }
      const hasValues = "enum_id" in column.type || column.type.values !== undefined;
      if (hasValues) {
        return enumTypeName === undefined ? plainType("text") : null;
      }
      return typeOf(column, () => null);
    },
    // `bpchar` without a length has no limit, `char` has one of 1.
    isAnotherType: (typeName) => typeName === "bpchar",
    hasUnsigned: false,
    takesTablesWithoutColumns: true,
    currentTimeHasPrecision: false,
    hasIdentity: true,
    namesPrimaryKeys: false,
    dropsByNameInText: false,
    countsOnlyAsKey: false,
    isDefaultTextRaw: () => false,
    isDefaultNumberRaw: () => false,
    timestamps: [{ typeName: "timestamp", methodArguments: "6" }],
    schemaStatements: (schema) => [postgresqlDialect.createSchema(schema, false)],
    indexMethod: (method) => ({ method: "index", algorithm: method === "" ? null : method }),
  },
  {
    dialect: "sqlite",
    sql: sqliteDialect,
    methods: sqliteMethods,
    keptType: (column) =>
      column.type.array_dims > 0 || !("name" in column.type) || column.type.values !== undefined
        ? plainType("text")
        : typeOf(column, () => null),
    isAnotherType: () => false,
    hasUnsigned: false,
    takesTablesWithoutColumns: false,
    currentTimeHasPrecision: false,
    hasIdentity: false,
    namesPrimaryKeys: false,
    dropsByNameInText: false,
    countsOnlyAsKey: true,
    isDefaultTextRaw: () => false,
    isDefaultNumberRaw: (typeName) => sqliteAffinity(typeName) === "blob",
    timestamps: [{ typeName: "datetime", methodArguments: "" }],
    schemaStatements: () => [],
    indexMethod: () => plainIndex,
  },
  {
    dialect: "sqlserver",
    sql: sqlserverDialect,
    methods: sqlserverMethods,
    keptType: sqlserverKeptType,
    isAnotherType: () => false,
    hasUnsigned: false,
    takesTablesWithoutColumns: false,
    currentTimeHasPrecision: false,
    hasIdentity: true,
    namesPrimaryKeys: true,
    dropsByNameInText: true,
    countsOnlyAsKey: false,
    // Laravel writes `'...'` without the `N` that keeps other letters than those of ASCII.
    isDefaultTextRaw: (text) => /[^\0-\x7f]/.test(text),
    isDefaultNumberRaw: (typeName) => !sqlserverNumbers.has(typeName),
    timestamps: [
      { typeName: "datetime", methodArguments: "" },
      { typeName: "datetime2", methodArguments: "7" },
    ],
    schemaStatements: missingSchemaStatements,
    // A spatial index needs the primary key, which Laravel may add after the indexes.
    indexMethod: (method) =>
      method === "spatial" ? { method: "sql", algorithm: null } : plainIndex,
  },
];

/** The Laravel dialect of a diagram's dialect, if its migrations can be written. */
export function laravelDialectFor(dialect: Dialect): LaravelDialect | undefined {
  return laravelDialects.find((candidate) => candidate.dialect === dialect);
}

/** The catalog's name of a type, by its name or an alias of the same type; else its own, in lower case. */
export function catalogTypeName(laravel: LaravelDialect, typeName: string): string {
  const normalizedName = typeName.trim().toLowerCase().replace(/\s+/g, " ");
  if (laravel.isAnotherType(normalizedName)) {
    return normalizedName;
  }
  return findCatalogType(laravel.dialect, normalizedName)?.name ?? normalizedName;
}
