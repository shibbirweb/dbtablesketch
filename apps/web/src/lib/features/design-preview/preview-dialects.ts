// The sample's dialect (feature 4): PostgreSQL or MySQL, switched from the status bar. Each has
// its type list, and switching maps the sample's types to the other dialect's nearest ones, so
// the canvas shows types in the dialect picked. Enum handling on a switch is in
// PreviewDiagram.setDialect.
import { mysqlTypes } from "./mysql-types.ts";
import {
  baseTypeName,
  type ColumnTypeDefinition,
  knownColumnType,
  postgresqlTypes,
} from "./postgresql-types.ts";

export type PreviewDialect = "postgresql" | "mysql";

export const previewDialects: PreviewDialect[] = ["postgresql", "mysql"];

export const dialectNames: Record<PreviewDialect, string> = {
  postgresql: "PostgreSQL",
  mysql: "MySQL",
};

/** The schema a table without one is in (DB-09); MySQL has no schemas. */
export const defaultSchemaNames: Record<PreviewDialect, string | null> = {
  postgresql: "public",
  mysql: null,
};

export function dialectTypes(dialect: PreviewDialect): ColumnTypeDefinition[] {
  return dialect === "mysql" ? mysqlTypes : postgresqlTypes;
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

/** A type converted to another dialect, and whether it holds the same values (DB-14.2). */
export type ConvertedType = { typeText: string; isExact: boolean };

/**
 * The other dialect's nearest type for a type text, as the core's `dialect.change` converts it.
 * Parameters are kept unless the entry gives its own; an integer type drops them, since MySQL's
 * display width means nothing elsewhere (`int(11)` is `integer`). A type with no entry is kept,
 * and is exact when the other dialect knows it.
 */
export function convertedType(typeText: string, toDialect: PreviewDialect): ConvertedType {
  const trimmedText = typeText.trim();
  const isArray = trimmedText.endsWith("[]");
  const baseName = baseTypeName(trimmedText).replace(/\s+/g, " ");
  const params = (/\((.*)\)/.exec(trimmedText)?.[1] ?? "").replace(/\s+/g, "");
  const mapping = (toDialect === "mysql" ? postgresqlToMysql : mysqlToPostgresql).find(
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
