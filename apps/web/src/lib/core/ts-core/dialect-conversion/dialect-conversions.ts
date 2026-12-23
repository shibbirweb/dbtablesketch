// The dialect conversion registry (DB-14.1): for each pair of dialects, the other dialect's
// nearest type for a type name and the default functions that are written differently. The
// lists follow the design preview's (`preview-dialects.ts`), so both editors convert alike. A
// type with no entry is kept as it is. A new pair is a new entry here, never a growing match.
import type { Dialect } from "@dbtablesketch/core-protocol";

import { wordsNeedingQuotes } from "../sqlite-reserved-words";
import { sqlserverReservedWords } from "../sqlserver-reserved-words";

type TypeParams = (number | string)[];

/**
 * One type's nearest type in the other dialect. `fromParams` narrows the entry to one exact
 * parameter list (`tinyint(1)`); `toParams` replaces the column's parameters, which are kept
 * otherwise (`timestamp(6)` becomes `datetime(6)`). `isExact` says the new type holds every value
 * of the old one with the same meaning; the others are reported (DB-14.2).
 */
export type TypeMapping = {
  from: string;
  fromParams?: TypeParams;
  to: string;
  toParams?: TypeParams;
  isExact: boolean;
};

/** A type an enum's values or an array go to in a dialect that has neither. */
type StandInType = { name: string; params: TypeParams };

/**
 * What a converted type becomes when its first parameter is over the largest one the dialect
 * takes: the type `to`, with `firstParam` in its place when given. `max` stands alone, and a
 * number is also the most the other parameters may be (a scale is never over its precision).
 */
export type TypeLimit = {
  largest: number;
  to: string;
  firstParam?: number | "max";
  isExact: boolean;
};

export type DialectConversion = {
  from: Dialect;
  to: Dialect;
  /** Checked in order, so an entry with `fromParams` goes before the entry for the bare name. */
  types: TypeMapping[];
  /** Default expressions by their lower-case text, and how the other dialect writes them. */
  defaultFunctions: Record<string, string>;
  /** The same for a column whose new type has this name, looked up first. */
  defaultFunctionsByType?: Record<string, Record<string, string>>;
  /** The largest first parameter of a converted type, by its name. */
  typeLimits?: Record<string, TypeLimit>;
  /** Whether both dialects write integer display widths (`tinyint(1)`), so they are kept. */
  keepsDisplayWidths?: boolean;
  /** Whether the other dialect has no unsigned numbers, so a column loses `unsigned`. */
  dropsUnsigned?: boolean;
  /** Whether only an `integer` that is its table's whole primary key counts by itself there. */
  countsOnlyIntegerPrimaryKey?: boolean;
  /**
   * Set where no type holds values: the type an enum column gets with a check of its values, the
   * type an array gets, and the words the check writes in quotes as a column's name.
   */
  valuesBecomeChecks?: {
    values: StandInType;
    arrays: StandInType;
    wordsNeedingQuotes: ReadonlySet<string>;
  };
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
  ...nearestOfEach(["set", "json", "jsonb", "uuid", "interval"], "text"),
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
  valuesBecomeChecks: {
    values: { name: "text", params: [] },
    arrays: { name: "text", params: [] },
    wordsNeedingQuotes,
  },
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

// SQL Server (DB-15.9). `varchar` holds one code page there and counts bytes, so text becomes
// `nvarchar`, and `max` stands in for every length over a type's limit.
const max: TypeParams = ["max"];

/** The same entry for each of these names. */
const forEachName = (typeNames: string[], mapping: Omit<TypeMapping, "from">): TypeMapping[] =>
  typeNames.map((from) => ({ from, ...mapping }));

/** An entry for a type written without parameters. */
const whenBare = (mapping: TypeMapping): TypeMapping => ({ ...mapping, fromParams: [] });

const variableTextNames = [
  ...["varchar", "character varying", "char varying", "varcharacter", "nvarchar"],
  ...["national varchar", "national varcharacter", "national char varying"],
  ...["national character varying", "nchar varchar", "nchar varcharacter", "nchar varying"],
];

/** What a name means in all four dialects; each one's own meanings go before it. */
const toSqlserverTypes: TypeMapping[] = [
  ...forEachName(["int", "integer", "int4", "mediumint", "int3", "middleint"], {
    to: "int",
    isExact: true,
  }),
  // SQL Server's `tinyint` has no negative numbers.
  ...forEachName(["tinyint", "int1", "int2"], { to: "smallint", isExact: true }),
  exact("int8", "bigint"),
  ...forEachName(["serial", "serial4"], { to: "int", isExact: false }),
  ...forEachName(["smallserial", "serial2"], { to: "smallint", isExact: false }),
  ...forEachName(["bigserial", "serial8"], { to: "bigint", isExact: false }),
  ...forEachName(["boolean", "bool"], { to: "bit", toParams: [], isExact: true }),
  ...forEachName(["double", "double precision", "float8"], {
    to: "float",
    toParams: [],
    isExact: true,
  }),
  exact("float4", "real", []),
  ...forEachName(["decimal", "numeric", "dec", "fixed"], {
    fromParams: [],
    to: "decimal",
    toParams: [38, 10],
    isExact: false,
  }),
  ...forEachName(["numeric", "dec", "fixed"], { to: "decimal", isExact: true }),
  ...forEachName(variableTextNames, {
    fromParams: [],
    to: "nvarchar",
    toParams: max,
    isExact: true,
  }),
  ...forEachName(variableTextNames, { to: "nvarchar", isExact: true }),
  whenBare(nearest("bpchar", "nvarchar", max)),
  ...forEachName(["char", "character", "nchar", "national char", "national character", "bpchar"], {
    to: "nchar",
    isExact: true,
  }),
  ...forEachName(["text", "tinytext", "mediumtext", "longtext", "long varchar"], {
    to: "nvarchar",
    toParams: max,
    isExact: true,
  }),
  ...forEachName(["long varcharacter", "long char varying", "long character varying"], {
    to: "nvarchar",
    toParams: max,
    isExact: true,
  }),
  exact("uuid", "uniqueidentifier", []),
  // SQL Server's `timestamp` is a counter, not a time.
  ...forEachName(["datetime", "timestamp", "timestamp without time zone"], {
    to: "datetime2",
    isExact: true,
  }),
  ...forEachName(["timestamptz", "timestamp with time zone"], {
    to: "datetimeoffset",
    isExact: true,
  }),
  exact("time without time zone", "time"),
  ...forEachName(["timetz", "time with time zone"], { to: "time", isExact: false }),
  nearest("interval", "nvarchar", [64]),
  ...nearestOfEach(["year", "sql_tsi_year"], "smallint"),
  nearest("xmltype", "xml", []),
  whenBare(exact("varbinary", "varbinary", max)),
  exact("char byte", "binary"),
  ...forEachName(["bytea", "tinyblob", "blob", "mediumblob", "longblob", "long varbinary"], {
    to: "varbinary",
    toParams: max,
    isExact: true,
  }),
  nearest("inet", "nvarchar", [45]),
  nearest("cidr", "nvarchar", [45]),
  nearest("inet4", "nvarchar", [15]),
  nearest("inet6", "nvarchar", [39]),
  nearest("macaddr", "nvarchar", [17]),
  nearest("macaddr8", "nvarchar", [23]),
  // Without parameters both are SQL Server's own; PostgreSQL's may name a shape, which it cannot.
  whenBare(exact("geometry", "geometry")),
  whenBare(exact("geography", "geography")),
  nearest("geography", "geography", []),
  ...nearestOfEach(["geometry", "point", "linestring", "polygon"], "geometry"),
  ...nearestOfEach(["multipoint", "multilinestring", "multipolygon"], "geometry"),
  ...nearestOfEach(["geometrycollection", "geomcollection"], "geometry"),
  ...nearestOfEach(["line", "lseg", "box", "path", "circle"], "geometry"),
  ...forEachName(
    [
      ...["set", "json", "jsonb", "jsonpath", "tsvector", "tsquery", "vector"],
      ...["pg_lsn", "pg_snapshot", "txid_snapshot", "varbit", "bit varying"],
      ...["int4range", "int8range", "numrange", "tsrange", "tstzrange", "daterange"],
      ...["int4multirange", "int8multirange", "nummultirange"],
      ...["tsmultirange", "tstzmultirange", "datemultirange"],
    ],
    { to: "nvarchar", toParams: max, isExact: false },
  ),
];

const char36ToUniqueidentifier: TypeMapping = {
  ...nearest("char", "uniqueidentifier", []),
  fromParams: [36],
};
const tinyint1ToBit: TypeMapping = { ...nearest("tinyint", "bit", []), fromParams: [1] };

const postgresqlToSqlserverOwnTypes: TypeMapping[] = [
  // A string of bits; one bit is the only length SQL Server has a type for.
  whenBare(nearest("bit", "bit")),
  { ...nearest("bit", "bit", []), fromParams: [1] },
  nearest("bit", "nvarchar", max),
  nearest("money", "money"),
];

const mysqlToSqlserverOwnTypes: TypeMapping[] = [
  char36ToUniqueidentifier,
  tinyint1ToBit,
  whenBare(exact("bit", "bit")),
  { ...exact("bit", "bit", []), fromParams: [1] },
  nearest("bit", "bigint"),
  // `float(53)` is MySQL's other way to write `double`.
  { ...exact("float", "float", []), fromParams: [53] },
  exact("float", "real", []),
  exact("real", "float", []),
  // Without digits MySQL keeps 10 of them and no decimals.
  ...forEachName(["decimal", "numeric", "dec", "fixed"], {
    fromParams: [],
    to: "decimal",
    toParams: [10, 0],
    isExact: true,
  }),
  nearest("timestamp", "datetime2"),
];

const sqliteToSqlserverOwnTypes: TypeMapping[] = [
  char36ToUniqueidentifier,
  tinyint1ToBit,
  ...sqliteIntegerTypes,
  exact("real", "float", []),
  exact("float", "float", []),
];

const precisions = [0, 1, 2, 3, 4, 5, 6];

/** `name()` and `name(0)` to `name(6)`, and the bare word where it is one. */
const callsOf = (functionName: string) => [
  functionName,
  `${functionName}()`,
  ...precisions.map((precision) => `${functionName}(${precision})`),
];

const rewrittenTo = (expressions: string[], rewritten: string): Record<string, string> =>
  Object.fromEntries(expressions.map((expression) => [expression, rewritten]));

const currentTimeExpressions = [
  ...["now", "current_timestamp", "localtimestamp"].flatMap(callsOf),
  ...["clock_timestamp()", "statement_timestamp()", "transaction_timestamp()", "datetime('now')"],
];
const currentDateInSqlserver = "cast(sysdatetime() as date)";
const currentTimeOfDayInSqlserver = "cast(sysdatetime() as time)";

const toSqlserver = {
  defaultFunctions: {
    ...rewrittenTo(currentTimeExpressions, "sysdatetime()"),
    "utc_timestamp()": "sysutcdatetime()",
    ...rewrittenTo(["curdate()", "current_date", "current_date()"], currentDateInSqlserver),
    ...rewrittenTo(["curtime", "current_time"].flatMap(callsOf), currentTimeOfDayInSqlserver),
    ...rewrittenTo(["uuid()", "uuid_v4()", "uuid_v7()", "gen_random_uuid()"], "newid()"),
    ...rewrittenTo(["uuid_generate_v4()", "uuid_generate_v1()", sqliteRandomHex], "newid()"),
  },
  // `sysdatetime()` has no offset, so a column with one would store the server's time as UTC.
  defaultFunctionsByType: {
    datetimeoffset: rewrittenTo(currentTimeExpressions, "sysdatetimeoffset()"),
  },
  typeLimits: {
    nvarchar: { largest: 4000, to: "nvarchar", firstParam: "max", isExact: true },
    nchar: { largest: 4000, to: "nvarchar", firstParam: "max", isExact: false },
    varbinary: { largest: 8000, to: "varbinary", firstParam: "max", isExact: true },
    binary: { largest: 8000, to: "varbinary", firstParam: "max", isExact: false },
    decimal: { largest: 38, to: "decimal", firstParam: 38, isExact: false },
  } satisfies Record<string, TypeLimit>,
  dropsUnsigned: true,
  valuesBecomeChecks: {
    values: { name: "nvarchar", params: [255] },
    arrays: { name: "nvarchar", params: max },
    wordsNeedingQuotes: sqlserverReservedWords,
  },
};

/** The names one dialect has for what SQL Server's types share in all four. */
type SqlserverCounterparts = {
  integer: string;
  double: string;
  real: string;
  longText: string;
  longBytes: string;
  dateTime: string;
};

const sqlserverVariableTextNames = [
  ...["nvarchar", "national character varying", "national char varying"],
  ...["varchar", "character varying", "char varying"],
];

const fromSqlserverTypes = (counterparts: SqlserverCounterparts): TypeMapping[] => [
  // 0 to 255, which no other dialect's one byte number holds.
  exact("tinyint", "smallint"),
  ...forEachName(["int", "integer"], { to: counterparts.integer, isExact: true }),
  // Without digits SQL Server keeps 18 of them and no decimals.
  ...forEachName(["decimal", "numeric", "dec"], {
    fromParams: [],
    to: "decimal",
    toParams: [18, 0],
    isExact: true,
  }),
  ...forEachName(["numeric", "dec"], { to: "decimal", isExact: true }),
  exact("money", "decimal", [19, 4]),
  exact("smallmoney", "decimal", [10, 4]),
  exact("bit", "boolean", []),
  ...forEachName(["float", "double precision"], {
    to: counterparts.double,
    toParams: [],
    isExact: true,
  }),
  exact("real", counterparts.real, []),
  ...forEachName(sqlserverVariableTextNames, {
    fromParams: max,
    to: counterparts.longText,
    toParams: [],
    isExact: true,
  }),
  // Without a length a column holds one character.
  ...forEachName(sqlserverVariableTextNames, {
    fromParams: [],
    to: "varchar",
    toParams: [1],
    isExact: true,
  }),
  ...forEachName(sqlserverVariableTextNames, { to: "varchar", isExact: true }),
  ...forEachName(["nchar", "national character", "national char", "character"], {
    to: "char",
    isExact: true,
  }),
  ...forEachName(["text", "ntext", "national text"], {
    to: counterparts.longText,
    toParams: [],
    isExact: true,
  }),
  ...forEachName(["varbinary", "binary varying"], {
    fromParams: max,
    to: counterparts.longBytes,
    toParams: [],
    isExact: true,
  }),
  exact("image", counterparts.longBytes, []),
  exact("datetime2", counterparts.dateTime),
  ...forEachName(["datetime", "smalldatetime"], {
    to: counterparts.dateTime,
    toParams: [],
    isExact: true,
  }),
  ...nearestOfEach(["sql_variant", "hierarchyid"], "text"),
];

const sqlserverToPostgresqlTypes: TypeMapping[] = [
  ...fromSqlserverTypes({
    integer: "integer",
    double: "double precision",
    real: "real",
    longText: "text",
    longBytes: "bytea",
    dateTime: "timestamp",
  }),
  exact("datetimeoffset", "timestamptz"),
  exact("uniqueidentifier", "uuid", []),
  exact("json", "jsonb", []),
  ...nearestOfEach(["varbinary", "binary varying", "binary", "rowversion", "timestamp"], "bytea"),
  ...nearestOfEach(["vector"], "text"),
];

const sqlserverToMysqlTypes: TypeMapping[] = [
  ...fromSqlserverTypes({
    integer: "int",
    double: "double",
    real: "float",
    longText: "longtext",
    longBytes: "longblob",
    dateTime: "datetime",
  }),
  nearest("datetimeoffset", "datetime"),
  nearest("uniqueidentifier", "char", [36]),
  ...forEachName(["varbinary", "binary varying"], {
    fromParams: [],
    to: "varbinary",
    toParams: [1],
    isExact: true,
  }),
  exact("binary varying", "varbinary"),
  nearest("rowversion", "binary", [8]),
  nearest("timestamp", "binary", [8]),
  nearest("xml", "longtext", []),
  nearest("geography", "geometry", []),
];

const sqlserverToSqliteTypes: TypeMapping[] = [
  ...fromSqlserverTypes({
    integer: "int",
    double: "double",
    real: "real",
    longText: "text",
    longBytes: "blob",
    dateTime: "datetime",
  }),
  ...nearestOfEach(["datetimeoffset"], "datetime"),
  ...nearestOfEach(["uniqueidentifier", "xml", "json"], "text"),
  ...nearestOfEach(["varbinary", "binary varying", "binary", "rowversion", "timestamp"], "blob"),
  ...nearestOfEach(["geometry", "geography", "vector"], "blob"),
];

/** SQL Server's default functions, by what the other dialect writes for each. */
const fromSqlserverDefaults = (written: {
  currentTime: string;
  utcTime: string;
  newUuid: string;
}): Record<string, string> => ({
  ...rewrittenTo(["sysdatetime()", "getdate()", "current_timestamp"], written.currentTime),
  "sysdatetimeoffset()": written.currentTime,
  ...rewrittenTo(["sysutcdatetime()", "getutcdate()"], written.utcTime),
  ...rewrittenTo([currentDateInSqlserver, "cast(getdate() as date)"], "CURRENT_DATE"),
  ...rewrittenTo([currentTimeOfDayInSqlserver, "cast(getdate() as time)"], "CURRENT_TIME"),
  ...rewrittenTo(["newid()", "newsequentialid()"], written.newUuid),
});

/** Seconds have 7 decimals in SQL Server and 6 in the others. */
const sixDecimals = (typeName: string): TypeLimit => ({
  largest: 6,
  to: typeName,
  firstParam: 6,
  isExact: false,
});

const sqlserverToMysql = {
  defaultFunctions: fromSqlserverDefaults({
    currentTime: "CURRENT_TIMESTAMP",
    utcTime: "utc_timestamp()",
    newUuid: "uuid()",
  }),
  typeLimits: {
    char: { largest: 255, to: "varchar", isExact: false },
    binary: { largest: 255, to: "varbinary", isExact: false },
    datetime: sixDecimals("datetime"),
    time: sixDecimals("time"),
  },
};

const sqlserverToPostgresql = {
  defaultFunctions: fromSqlserverDefaults({
    currentTime: "now()",
    utcTime: "timezone('utc', now())",
    newUuid: "gen_random_uuid()",
  }),
  typeLimits: {
    timestamp: sixDecimals("timestamp"),
    timestamptz: sixDecimals("timestamptz"),
    time: sixDecimals("time"),
  },
};

const sqlserverToSqlite = {
  defaultFunctions: fromSqlserverDefaults({
    currentTime: "CURRENT_TIMESTAMP",
    utcTime: "CURRENT_TIMESTAMP",
    newUuid: sqliteRandomHex,
  }),
  dropsUnsigned: true,
  countsOnlyIntegerPrimaryKey: true,
  valuesBecomeChecks: toSqlite.valuesBecomeChecks,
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
  {
    from: "mysql",
    to: "sqlserver",
    types: [...mysqlToSqlserverOwnTypes, ...toSqlserverTypes],
    ...toSqlserver,
  },
  {
    from: "mariadb",
    to: "sqlserver",
    types: [...mysqlToSqlserverOwnTypes, ...toSqlserverTypes],
    ...toSqlserver,
  },
  {
    from: "postgresql",
    to: "sqlserver",
    types: [...postgresqlToSqlserverOwnTypes, ...toSqlserverTypes],
    ...toSqlserver,
  },
  {
    from: "sqlite",
    to: "sqlserver",
    types: [...sqliteToSqlserverOwnTypes, ...toSqlserverTypes],
    ...toSqlserver,
  },
  { from: "sqlserver", to: "mysql", types: sqlserverToMysqlTypes, ...sqlserverToMysql },
  {
    from: "sqlserver",
    to: "mariadb",
    types: [exact("uniqueidentifier", "uuid", []), ...sqlserverToMysqlTypes],
    ...sqlserverToMysql,
  },
  {
    from: "sqlserver",
    to: "postgresql",
    types: sqlserverToPostgresqlTypes,
    ...sqlserverToPostgresql,
  },
  { from: "sqlserver", to: "sqlite", types: sqlserverToSqliteTypes, ...sqlserverToSqlite },
];

/** Dialects with named enum types (`CREATE TYPE ... AS ENUM`); the others keep values on columns. */
export const dialectsWithNamedEnums: readonly Dialect[] = ["postgresql"];

export function findDialectConversion(from: Dialect, to: Dialect): DialectConversion | undefined {
  return dialectConversions.find((conversion) => conversion.from === from && conversion.to === to);
}
