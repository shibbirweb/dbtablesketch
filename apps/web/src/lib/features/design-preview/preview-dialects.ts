// The sample's dialect (feature 4): PostgreSQL, MySQL or SQL Server (whose identity columns are
// shown here too, CO-07), switched from the status bar. Each has
// its type list, and switching maps the sample's types to the other dialect's nearest ones, so
// the canvas shows types in the dialect picked. Enum handling on a switch is in
// PreviewDiagram.setDialect.
import { canBeIdentity } from "#lib/features/tables-panel/identity-rules.ts";

import { mysqlTypes } from "./mysql-types.ts";
import {
  baseTypeName,
  type ColumnTypeDefinition,
  knownColumnType,
  postgresqlTypes,
} from "./postgresql-types.ts";
import { sqlserverTypes } from "./sqlserver-types.ts";

export type PreviewDialect = "postgresql" | "mysql" | "sqlserver";

export const previewDialects: PreviewDialect[] = ["postgresql", "mysql", "sqlserver"];

export const dialectNames: Record<PreviewDialect, string> = {
  postgresql: "PostgreSQL",
  mysql: "MySQL",
  sqlserver: "SQL Server",
};

/** The schema a table without one is in (DB-09); MySQL has no schemas. */
export const defaultSchemaNames: Record<PreviewDialect, string | null> = {
  postgresql: "public",
  mysql: null,
  sqlserver: "dbo",
};

const typesByDialect: Record<PreviewDialect, ColumnTypeDefinition[]> = {
  postgresql: postgresqlTypes,
  mysql: mysqlTypes,
  sqlserver: sqlserverTypes,
};

export function dialectTypes(dialect: PreviewDialect): ColumnTypeDefinition[] {
  return typesByDialect[dialect];
}

/**
 * A base name's nearest type in the other dialect. `fromParams` narrows the entry to one
 * parameter list (`tinyint(1)`); `toParams` replaces the column's parameters, which are kept
 * otherwise. `isExact` says the new type holds every value of the old one with the same meaning;
 * the others are listed in Issues after a switch (DB-14.2). The core's registry
 * (`dialect-conversions.ts`) has the same entries.
 */
type TypeMapping = {
  from: string;
  fromParams?: string;
  to: string;
  toParams?: string;
  isExact: boolean;
};

const exact = (from: string, to: string): TypeMapping => ({ from, to, isExact: true });

const nearest = (from: string, to: string, toParams?: string): TypeMapping => ({
  from,
  to,
  ...(toParams === undefined ? {} : { toParams }),
  isExact: false,
});

const postgresqlToMysql: TypeMapping[] = [
  exact("integer", "int"),
  exact("int", "int"),
  exact("int4", "int"),
  nearest("serial", "int"),
  nearest("smallserial", "smallint"),
  nearest("bigserial", "bigint"),
  nearest("uuid", "char", "36"),
  nearest("timestamptz", "datetime"),
  exact("timestamp", "datetime"),
  nearest("timetz", "time"),
  exact("boolean", "boolean"),
  exact("jsonb", "json"),
  exact("real", "float"),
  exact("double precision", "double"),
  nearest("bytea", "blob"),
  nearest("money", "decimal", "19,2"),
  nearest("inet", "varchar", "45"),
  nearest("cidr", "varchar", "45"),
  nearest("macaddr", "varchar", "17"),
  nearest("interval", "varchar", "64"),
  nearest("xml", "text"),
  nearest("tsvector", "text"),
];

const mysqlToPostgresql: TypeMapping[] = [
  { from: "char", fromParams: "36", to: "uuid", toParams: "", isExact: false },
  { from: "tinyint", fromParams: "1", to: "boolean", toParams: "", isExact: false },
  exact("int", "integer"),
  exact("mediumint", "integer"),
  exact("tinyint", "smallint"),
  nearest("datetime", "timestamptz"),
  exact("json", "jsonb"),
  exact("float", "real"),
  exact("double", "double precision"),
  exact("blob", "bytea"),
  // Sizes mean nothing on these PostgreSQL types: bit(1) is boolean, varbinary(16) is bytea.
  nearest("binary", "bytea", ""),
  nearest("varbinary", "bytea", ""),
  exact("tinytext", "text"),
  exact("mediumtext", "text"),
  exact("longtext", "text"),
  nearest("year", "smallint"),
  nearest("bit", "boolean", ""),
];

const sameForEach = (typeNames: string[], mapping: Omit<TypeMapping, "from">): TypeMapping[] =>
  typeNames.map((from) => ({ from, ...mapping }));

/** What a name means to SQL Server from both other dialects. */
const toSqlserver: TypeMapping[] = [
  ...sameForEach(["integer", "int4", "mediumint"], { to: "int", isExact: true }),
  ...sameForEach(["tinyint", "int2"], { to: "smallint", isExact: true }),
  exact("int8", "bigint"),
  nearest("serial", "int"),
  nearest("smallserial", "smallint"),
  nearest("bigserial", "bigint"),
  ...sameForEach(["boolean", "bool"], { to: "bit", toParams: "", isExact: true }),
  ...sameForEach(["double", "double precision"], { to: "float", toParams: "", isExact: true }),
  { from: "decimal", fromParams: "", to: "decimal", toParams: "38,10", isExact: false },
  { from: "numeric", fromParams: "", to: "decimal", toParams: "38,10", isExact: false },
  exact("numeric", "decimal"),
  { from: "varchar", fromParams: "", to: "nvarchar", toParams: "max", isExact: true },
  exact("varchar", "nvarchar"),
  exact("char", "nchar"),
  ...sameForEach(["text", "tinytext", "mediumtext", "longtext"], {
    to: "nvarchar",
    toParams: "max",
    isExact: true,
  }),
  { from: "uuid", to: "uniqueidentifier", toParams: "", isExact: true },
  ...sameForEach(["datetime", "timestamp"], { to: "datetime2", isExact: true }),
  exact("timestamptz", "datetimeoffset"),
  nearest("timetz", "time"),
  nearest("interval", "nvarchar", "64"),
  nearest("year", "smallint", ""),
  ...sameForEach(["bytea", "blob"], { to: "varbinary", toParams: "max", isExact: true }),
  { from: "varbinary", fromParams: "", to: "varbinary", toParams: "max", isExact: true },
  nearest("inet", "nvarchar", "45"),
  nearest("cidr", "nvarchar", "45"),
  nearest("macaddr", "nvarchar", "17"),
  nearest("point", "geometry", ""),
  ...sameForEach(["set", "json", "jsonb", "tsvector"], {
    to: "nvarchar",
    toParams: "max",
    isExact: false,
  }),
];

const postgresqlToSqlserver: TypeMapping[] = [nearest("money", "money"), ...toSqlserver];

const mysqlToSqlserver: TypeMapping[] = [
  { from: "char", fromParams: "36", to: "uniqueidentifier", toParams: "", isExact: false },
  { from: "tinyint", fromParams: "1", to: "bit", toParams: "", isExact: false },
  { from: "bit", fromParams: "", to: "bit", isExact: true },
  { from: "bit", fromParams: "1", to: "bit", toParams: "", isExact: true },
  nearest("bit", "bigint"),
  { from: "float", to: "real", toParams: "", isExact: true },
  { from: "real", to: "float", toParams: "", isExact: true },
  { from: "decimal", fromParams: "", to: "decimal", toParams: "10,0", isExact: true },
  nearest("timestamp", "datetime2"),
  ...toSqlserver,
];

/** SQL Server's types as the other two write them, where both have the same name for it. */
const fromSqlserver = (longText: string, longBytes: string, dateTime: string): TypeMapping[] => [
  exact("tinyint", "smallint"),
  { from: "money", to: "decimal", toParams: "19,4", isExact: true },
  { from: "smallmoney", to: "decimal", toParams: "10,4", isExact: true },
  { from: "decimal", fromParams: "", to: "decimal", toParams: "18,0", isExact: true },
  exact("bit", "boolean"),
  ...sameForEach(["nvarchar", "varchar"], {
    fromParams: "max",
    to: longText,
    toParams: "",
    isExact: true,
  }),
  ...sameForEach(["nvarchar", "varchar"], {
    fromParams: "",
    to: "varchar",
    toParams: "1",
    isExact: true,
  }),
  exact("nvarchar", "varchar"),
  exact("nchar", "char"),
  { from: "varbinary", fromParams: "max", to: longBytes, toParams: "", isExact: true },
  exact("geometry", "geometry"),
  exact("datetime2", dateTime),
  ...sameForEach(["datetime", "smalldatetime"], { to: dateTime, toParams: "", isExact: true }),
];

const sqlserverToPostgresql: TypeMapping[] = [
  exact("int", "integer"),
  { from: "float", to: "double precision", toParams: "", isExact: true },
  ...fromSqlserver("text", "bytea", "timestamp"),
  exact("datetimeoffset", "timestamptz"),
  exact("uniqueidentifier", "uuid"),
  nearest("varbinary", "bytea", ""),
  nearest("binary", "bytea", ""),
];

const sqlserverToMysql: TypeMapping[] = [
  { from: "float", to: "double", toParams: "", isExact: true },
  exact("real", "float"),
  ...fromSqlserver("longtext", "longblob", "datetime"),
  nearest("datetimeoffset", "datetime"),
  nearest("uniqueidentifier", "char", "36"),
  { from: "varbinary", fromParams: "", to: "varbinary", toParams: "1", isExact: true },
  nearest("xml", "longtext"),
];

const typeMappings: Record<PreviewDialect, Partial<Record<PreviewDialect, TypeMapping[]>>> = {
  postgresql: { mysql: postgresqlToMysql, sqlserver: postgresqlToSqlserver },
  mysql: { postgresql: mysqlToPostgresql, sqlserver: mysqlToSqlserver },
  sqlserver: { postgresql: sqlserverToPostgresql, mysql: sqlserverToMysql },
};

/** The functions a sample's defaults call, as each dialect writes them. */
const defaultFunctions: Record<PreviewDialect, { currentTime: string; newUuid: string }> = {
  postgresql: { currentTime: "now()", newUuid: "gen_random_uuid()" },
  mysql: { currentTime: "CURRENT_TIMESTAMP", newUuid: "uuid()" },
  sqlserver: { currentTime: "sysdatetime()", newUuid: "newid()" },
};
const currentTimeFunctions = ["now()", "current_timestamp", "sysdatetime()", "sysdatetimeoffset()"];
const newUuidFunctions = ["gen_random_uuid()", "uuid()", "newid()"];

/**
 * A default as the new dialect writes it, for a column that has its new type: the current time,
 * and to or from SQL Server a new UUID too, whose time with an offset has a function of its own.
 */
export function defaultInDialect(
  defaultValue: string,
  toDialect: PreviewDialect,
  fromDialect: PreviewDialect,
  newType: string,
): string {
  const lowerValue = defaultValue.trim().toLowerCase();
  if (currentTimeFunctions.includes(lowerValue)) {
    return baseTypeName(newType) === "datetimeoffset"
      ? "sysdatetimeoffset()"
      : defaultFunctions[toDialect].currentTime;
  }
  const isWithSqlserver = [toDialect, fromDialect].includes("sqlserver");
  return isWithSqlserver && newUuidFunctions.includes(lowerValue)
    ? defaultFunctions[toDialect].newUuid
    : defaultValue;
}

/** Whether a column of this type can count by itself in the dialect (CO-04.1, CO-07.1). */
export function canCount(typeText: string, dialect: PreviewDialect): boolean {
  return dialect === "sqlserver" ? canBeIdentity(typeText) : isIntegerType(typeText);
}

/**
 * The check that keeps an enum column to its values where no type holds them (DB-15.9). The core
 * also writes a name SQL Server reserves in quotes; the samples have none.
 */
export function valuesCheck(columnName: string, values: string[]): string {
  const writtenValues = values.map((value) => `'${value.replaceAll("'", "''")}'`);
  const writtenName = /^[a-z_][a-z0-9_]*$/i.test(columnName)
    ? columnName
    : `"${columnName.replaceAll('"', '""')}"`;
  return `${writtenName} IN (${writtenValues.join(", ")})`;
}

/** Integer types, the only ones offered auto increment (the serials count by themselves). */
export function isIntegerType(typeText: string): boolean {
  return /^(tinyint|smallint|mediumint|int|integer|bigint|int2|int4|int8)\b/i.test(typeText.trim());
}

/** Number types (integer, decimal and float), which can be unsigned on MySQL. */
export function isNumberType(typeText: string): boolean {
  return /^(tinyint|smallint|mediumint|int|integer|bigint|decimal|numeric|float|double|real)\b/i.test(
    typeText.trim(),
  );
}

/** A type converted to another dialect, and whether it holds the same values (DB-14.2). */
export type ConvertedType = { typeText: string; isExact: boolean };

/**
 * The other dialect's nearest type for a type text, as the core's `dialect.change` converts it.
 * Parameters are kept unless the entry gives its own; an integer type drops them, since MySQL's
 * display width means nothing elsewhere (`int(11)` is `integer`). A type with no entry is kept,
 * and is exact when the other dialect knows it.
 */
export function convertedType(
  typeText: string,
  toDialect: PreviewDialect,
  fromDialect: PreviewDialect = toDialect === "mysql" ? "postgresql" : "mysql",
): ConvertedType {
  const trimmedText = typeText.trim();
  const isArray = trimmedText.endsWith("[]");
  const baseName = baseTypeName(trimmedText).replace(/\s+/g, " ");
  const params = (/\((.*)\)/.exec(trimmedText)?.[1] ?? "").replace(/\s+/g, "");
  if (toDialect === "sqlserver" && (isArray || baseName === "enum")) {
    return { typeText: isArray ? "nvarchar(max)" : "nvarchar(255)", isExact: false };
  }
  const mapping = typeMappings[fromDialect][toDialect]?.find(
    (candidate) =>
      candidate.from === baseName &&
      (candidate.fromParams === undefined || candidate.fromParams === params),
  );
  if (!mapping) {
    const keptText = isIntegerType(trimmedText)
      ? trimmedText.replace(/\s*\(.*\)/, "")
      : trimmedText;
    const knowsArrays = !isArray || toDialect === "postgresql";
    return {
      typeText: keptText,
      isExact: knowsArrays && knownColumnType(keptText, dialectTypes(toDialect)) !== undefined,
    };
  }
  const newParams = isIntegerType(mapping.to) ? "" : (mapping.toParams ?? params);
  const arraySuffix = isArray ? "[]" : "";
  return {
    typeText: `${mapping.to}${newParams ? `(${newParams})` : ""}${arraySuffix}`,
    isExact: mapping.isExact && (!isArray || toDialect === "postgresql"),
  };
}
