// The dialect conversion registry (DB-14.1): for each pair of dialects, the other dialect's
// nearest type for a type name and the default functions that are written differently. The
// lists follow the design preview's (`preview-dialects.ts`), so both editors convert alike. A
// type with no entry is kept as it is. A new pair is a new entry here, never a growing match.
import type { Dialect } from "@dbtablesketch/core-protocol";

/**
 * One type's nearest type in the other dialect. `fromParams` narrows the entry to one exact
 * parameter list (`tinyint(1)`); `toParams` replaces the column's parameters, which are kept
 * otherwise (`timestamp(6)` becomes `datetime(6)`). `isExact` says the new type holds every value
 * of the old one with the same meaning; the others are reported (DB-14.2).
 */
export type TypeMapping = {
  from: string;
  fromParams?: (number | string)[];
  to: string;
  toParams?: (number | string)[];
  isExact: boolean;
};

export type DialectConversion = {
  from: Dialect;
  to: Dialect;
  /** Checked in order, so an entry with `fromParams` goes before the entry for the bare name. */
  types: TypeMapping[];
  /** Default expressions by their lower-case text, and how the other dialect writes them. */
  defaultFunctions: Record<string, string>;
  /** Whether both dialects write integer display widths (`tinyint(1)`), so they are kept. */
  keepsDisplayWidths?: boolean;
};

const exact = (from: string, to: string, toParams?: (number | string)[]): TypeMapping => ({
  from,
  to,
  ...(toParams ? { toParams } : {}),
  isExact: true,
});

const nearest = (from: string, to: string, toParams?: (number | string)[]): TypeMapping => ({
  from,
  to,
  ...(toParams ? { toParams } : {}),
  isExact: false,
});

const postgresqlToMysqlTypes: TypeMapping[] = [
  exact("integer", "int"),
  exact("int", "int"),
  exact("int4", "int"),
  // The serials count by themselves; the column keeps its auto increment setting as it was.
  nearest("serial", "int"),
  nearest("smallserial", "smallint"),
  nearest("bigserial", "bigint"),
  nearest("uuid", "char", [36]),
  nearest("timestamptz", "datetime"),
  exact("timestamp", "datetime"),
  nearest("timetz", "time"),
  exact("boolean", "boolean"),
  exact("jsonb", "json"),
  exact("real", "float"),
  exact("double precision", "double"),
  nearest("bytea", "blob"),
  nearest("money", "decimal", [19, 2]),
  nearest("inet", "varchar", [45]),
  nearest("cidr", "varchar", [45]),
  nearest("macaddr", "varchar", [17]),
  nearest("interval", "varchar", [64]),
  nearest("xml", "text"),
  nearest("tsvector", "text"),
];

const mysqlToPostgresqlTypes: TypeMapping[] = [
  { from: "char", fromParams: [36], to: "uuid", toParams: [], isExact: false },
  { from: "tinyint", fromParams: [1], to: "boolean", toParams: [], isExact: false },
  exact("int", "integer"),
  exact("mediumint", "integer"),
  exact("tinyint", "smallint"),
  nearest("datetime", "timestamptz"),
  exact("json", "jsonb"),
  exact("float", "real"),
  exact("double", "double precision"),
  exact("blob", "bytea"),
  nearest("binary", "bytea", []),
  nearest("varbinary", "bytea", []),
  exact("tinytext", "text"),
  exact("mediumtext", "text"),
  exact("longtext", "text"),
  nearest("year", "smallint"),
  nearest("bit", "boolean", []),
];

const postgresqlToMysql = {
  types: postgresqlToMysqlTypes,
  defaultFunctions: { "now()": "CURRENT_TIMESTAMP" },
};

const mysqlToPostgresql = {
  types: mysqlToPostgresqlTypes,
  defaultFunctions: { current_timestamp: "now()" },
};

// MariaDB's lists put its own types before MySQL's, so its entry for a name both have is used.
const postgresqlToMariadb = {
  types: [exact("uuid", "uuid"), nearest("inet", "inet6"), ...postgresqlToMysqlTypes],
  defaultFunctions: { "now()": "CURRENT_TIMESTAMP", "gen_random_uuid()": "uuid()" },
};

const mariadbToPostgresql = {
  types: [
    exact("uuid", "uuid"),
    exact("inet4", "inet"),
    exact("inet6", "inet"),
    nearest("xmltype", "xml"),
    ...mysqlToPostgresqlTypes,
  ],
  // `mariadb-dump` writes `current_timestamp()`, which PostgreSQL refuses.
  defaultFunctions: {
    current_timestamp: "now()",
    "current_timestamp()": "now()",
    "uuid()": "gen_random_uuid()",
  },
};

const mariadbToMysql = {
  types: [
    nearest("uuid", "char", [36]),
    nearest("inet4", "varchar", [15]),
    nearest("inet6", "varchar", [39]),
    nearest("xmltype", "longtext"),
  ],
  defaultFunctions: {},
  keepsDisplayWidths: true,
};

const mysqlToMariadb = {
  // MySQL's other name for the type, which MariaDB does not read.
  types: [exact("geomcollection", "geometrycollection")],
  defaultFunctions: {},
  keepsDisplayWidths: true,
};

/** Every supported pair. */
export const dialectConversions: DialectConversion[] = [
  { from: "postgresql", to: "mysql", ...postgresqlToMysql },
  { from: "postgresql", to: "mariadb", ...postgresqlToMariadb },
  { from: "mysql", to: "postgresql", ...mysqlToPostgresql },
  { from: "mariadb", to: "postgresql", ...mariadbToPostgresql },
  { from: "mysql", to: "mariadb", ...mysqlToMariadb },
  { from: "mariadb", to: "mysql", ...mariadbToMysql },
];

/** Dialects with named enum types (`CREATE TYPE ... AS ENUM`); the others keep values on columns. */
export const dialectsWithNamedEnums: readonly Dialect[] = ["postgresql"];

export function findDialectConversion(from: Dialect, to: Dialect): DialectConversion | undefined {
  return dialectConversions.find((conversion) => conversion.from === from && conversion.to === to);
}
