// The sample's dialect (feature 4): PostgreSQL or MySQL, switched from the status bar. Each has
// its type list, and switching maps the sample's types to the other dialect's nearest ones, so
// the canvas shows types in the dialect picked. Enum handling on a switch is in
// PreviewDiagram.setDialect.
import { mysqlTypes } from "./mysql-types.ts";
import { baseTypeName, type ColumnTypeDefinition, postgresqlTypes } from "./postgresql-types.ts";

export type PreviewDialect = "postgresql" | "mysql";

export const previewDialects: PreviewDialect[] = ["postgresql", "mysql"];

export const dialectNames: Record<PreviewDialect, string> = {
  postgresql: "PostgreSQL",
  mysql: "MySQL",
};

export function dialectTypes(dialect: PreviewDialect): ColumnTypeDefinition[] {
  return dialect === "mysql" ? mysqlTypes : postgresqlTypes;
}

/** Base names that have a nearest type in the other dialect (parameters are kept). */
const postgresqlToMysql: Record<string, string> = {
  integer: "int",
  int: "int",
  int4: "int",
  serial: "int",
  smallserial: "smallint",
  bigserial: "bigint",
  uuid: "char(36)",
  timestamptz: "datetime",
  timestamp: "datetime",
  timetz: "time",
  boolean: "boolean",
  jsonb: "json",
  real: "float",
  "double precision": "double",
  bytea: "blob",
  money: "decimal(19,2)",
  inet: "varchar(45)",
  cidr: "varchar(45)",
  macaddr: "varchar(17)",
  interval: "varchar(64)",
  xml: "text",
  tsvector: "text",
};

const mysqlToPostgresql: Record<string, string> = {
  int: "integer",
  mediumint: "integer",
  tinyint: "smallint",
  datetime: "timestamptz",
  json: "jsonb",
  float: "real",
  double: "double precision",
  blob: "bytea",
  binary: "bytea",
  varbinary: "bytea",
  tinytext: "text",
  mediumtext: "text",
  longtext: "text",
  year: "smallint",
  bit: "boolean",
};

/** The current time is `now()` on PostgreSQL and `CURRENT_TIMESTAMP` on MySQL. */
export function defaultInDialect(defaultValue: string, toDialect: PreviewDialect): string {
  const lowerValue = defaultValue.trim().toLowerCase();
  if (toDialect === "mysql" && lowerValue === "now()") {
    return "CURRENT_TIMESTAMP";
  }
  if (toDialect === "postgresql" && lowerValue === "current_timestamp") {
    return "now()";
  }
  return defaultValue;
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

/** The other dialect's nearest type for a type text; unknown types are kept as they are. */
export function typeInDialect(typeText: string, toDialect: PreviewDialect): string {
  const baseName = baseTypeName(typeText);
  const lowerText = typeText.trim().toLowerCase();
  if (toDialect === "postgresql" && lowerText === "char(36)") {
    return "uuid";
  }
  if (toDialect === "postgresql" && lowerText === "tinyint(1)") {
    return "boolean";
  }
  const mapped = (toDialect === "mysql" ? postgresqlToMysql : mysqlToPostgresql)[baseName];
  if (!mapped) {
    return typeText;
  }
  if (mapped.includes("(")) {
    return mapped;
  }
  const params = /\((.*)\)/.exec(typeText)?.[1];
  return params ? `${mapped}(${params})` : mapped;
}
