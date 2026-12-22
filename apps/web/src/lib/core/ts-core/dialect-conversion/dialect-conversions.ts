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
  /** Whether the other dialect has no unsigned numbers, so a column loses `unsigned`. */
  dropsUnsigned?: boolean;
  /** Whether only an `integer` that is its table's whole primary key counts by itself there. */
  countsOnlyIntegerPrimaryKey?: boolean;
  /** Whether a column with values becomes `text` with a check of them, and an array `text`. */
  valuesBecomeChecks?: boolean;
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

// SQLite reads a type name only by its affinity, so a name whose affinity suits its family stays
// and the rest become the nearest name that does (DB-10.8). One list serves all three dialects,
// since a name means the same in each; PostgreSQL's own meanings of three names go before it.
const nearestOfEach = (typeNames: string[], to: string): TypeMapping[] =>
  typeNames.map((typeName) => nearest(typeName, to, []));

const postgresqlToSqliteOwnTypes = nearestOfEach(["bit", "point", "polygon"], "text");

const toSqliteTypes: TypeMapping[] = [
  ...nearestOfEach(["enum", "set", "json", "jsonb", "uuid", "interval"], "text"),
  ...nearestOfEach(["inet", "inet4", "inet6", "cidr", "macaddr", "macaddr8"], "text"),
  ...nearestOfEach(["xml", "xmltype", "tsvector", "tsquery", "jsonpath"], "text"),
  ...nearestOfEach(["pg_lsn", "pg_snapshot", "txid_snapshot", "varbit", "bit varying"], "text"),
  ...nearestOfEach(
    ["int4range", "int8range", "numrange", "tsrange", "tstzrange", "daterange"],
    "text",
  ),
  ...nearestOfEach(["int4multirange", "int8multirange", "nummultirange"], "text"),
  ...nearestOfEach(["tsmultirange", "tstzmultirange", "datemultirange"], "text"),
  ...nearestOfEach(["line", "lseg", "box", "path", "circle"], "text"),
  ...nearestOfEach(["smallserial", "serial", "bigserial"], "integer"),
  ...nearestOfEach(["serial2", "serial4", "serial8"], "integer"),
  ...nearestOfEach(["bit", "year", "sql_tsi_year"], "integer"),
  ...nearestOfEach(["bytea", "binary", "varbinary", "long varbinary", "char byte"], "blob"),
  ...nearestOfEach(["vector", "geography", "geometry"], "blob"),
  ...nearestOfEach(["point", "linestring", "polygon"], "blob"),
  ...nearestOfEach(["multipoint", "multilinestring", "multipolygon"], "blob"),
  ...nearestOfEach(["geometrycollection", "geomcollection"], "blob"),
  ...nearestOfEach(["money"], "numeric"),
  ...nearestOfEach(["timestamptz", "timestamp with time zone"], "datetime"),
];

/** The value SQLite's own functions make in place of a UUID: 32 hex digits, no hyphens. */
const sqliteRandomHex = "lower(hex(randomblob(16)))";

const toSqlite = {
  defaultFunctions: {
    "now()": "CURRENT_TIMESTAMP",
    "current_timestamp()": "CURRENT_TIMESTAMP",
    localtimestamp: "CURRENT_TIMESTAMP",
    "localtimestamp()": "CURRENT_TIMESTAMP",
    // SQLite's function takes no precision.
    ...Object.fromEntries(
      [0, 1, 2, 3, 4, 5, 6].flatMap((precision) => [
        [`now(${precision})`, "CURRENT_TIMESTAMP"],
        [`current_timestamp(${precision})`, "CURRENT_TIMESTAMP"],
      ]),
    ),
    "curdate()": "CURRENT_DATE",
    "current_date()": "CURRENT_DATE",
    "curtime()": "CURRENT_TIME",
    "current_time()": "CURRENT_TIME",
    "uuid()": sqliteRandomHex,
    "gen_random_uuid()": sqliteRandomHex,
    "uuid_generate_v4()": sqliteRandomHex,
    "uuid_v4()": sqliteRandomHex,
  },
  dropsUnsigned: true,
  countsOnlyIntegerPrimaryKey: true,
  valuesBecomeChecks: true,
};

// Every plain integer name holds 8 bytes in SQLite, so a key and the foreign keys to it stay alike.
const sqliteIntegerTypes: TypeMapping[] = [
  "integer",
  "int",
  "smallint",
  "mediumint",
  "tinyint",
  "int2",
  "int4",
  "int8",
].map((typeName) => exact(typeName, "bigint", []));

const sqliteToMysql = {
  types: [
    // MySQL's boolean, which goes before the plain `tinyint`.
    { from: "tinyint", fromParams: [1], to: "tinyint", isExact: true },
    ...sqliteIntegerTypes,
    exact("real", "double"),
    // MySQL refuses a `varchar` without a length and reads a bare `decimal` as whole numbers.
    { from: "varchar", fromParams: [], to: "varchar", toParams: [255], isExact: false },
    { from: "numeric", fromParams: [], to: "decimal", toParams: [19, 4], isExact: false },
    { from: "decimal", fromParams: [], to: "decimal", toParams: [19, 4], isExact: false },
  ],
  defaultFunctions: {
    [sqliteRandomHex]: "uuid()",
    "datetime('now')": "CURRENT_TIMESTAMP",
  },
  // SQLite takes any type name, so a `tinyint(1)` from MySQL is still written that way.
  keepsDisplayWidths: true,
};

const sqliteToPostgresql = {
  types: [
    { from: "tinyint", fromParams: [1], to: "boolean", toParams: [], isExact: false },
    ...sqliteIntegerTypes,
    exact("real", "double precision"),
    exact("double", "double precision"),
    exact("float", "double precision"),
    ...mysqlToPostgresqlTypes,
  ],
  defaultFunctions: {
    [sqliteRandomHex]: "gen_random_uuid()",
    "datetime('now')": "now()",
    current_timestamp: "now()",
  },
};

/** Every supported pair. */
export const dialectConversions: DialectConversion[] = [
  { from: "postgresql", to: "mysql", ...postgresqlToMysql },
  { from: "postgresql", to: "mariadb", ...postgresqlToMariadb },
  { from: "mysql", to: "postgresql", ...mysqlToPostgresql },
  { from: "mariadb", to: "postgresql", ...mariadbToPostgresql },
  { from: "mysql", to: "mariadb", ...mysqlToMariadb },
  { from: "mariadb", to: "mysql", ...mariadbToMysql },
  { from: "mysql", to: "sqlite", types: toSqliteTypes, ...toSqlite },
  { from: "mariadb", to: "sqlite", types: toSqliteTypes, ...toSqlite },
  {
    from: "postgresql",
    to: "sqlite",
    types: [...postgresqlToSqliteOwnTypes, ...toSqliteTypes],
    ...toSqlite,
  },
  { from: "sqlite", to: "mysql", ...sqliteToMysql },
  { from: "sqlite", to: "mariadb", ...sqliteToMysql },
  { from: "sqlite", to: "postgresql", ...sqliteToPostgresql },
];

/** Dialects with named enum types (`CREATE TYPE ... AS ENUM`); the others keep values on columns. */
export const dialectsWithNamedEnums: readonly Dialect[] = ["postgresql"];

export function findDialectConversion(from: Dialect, to: Dialect): DialectConversion | undefined {
  return dialectConversions.find((conversion) => conversion.from === from && conversion.to === to);
}
