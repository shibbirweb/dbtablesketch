// The column types of a Rails `schema.rb` in each dialect's types (IM-10.3), through one table: a
// row per Rails type and a column per dialect. What Rails has itself is what it makes on that
// database (`NATIVE_DATABASE_TYPES` and `type_to_sql` of its 8.1 adapters, in
// `activerecord/lib/active_record/connection_adapters/`); the rest is the nearest type, which the
// import log names. The Rust core's `rails_types.rs` has the same table.
import type { Dialect } from "@dbtablesketch/core-protocol";

/** The dialects the table has a column for; SQL Server reads PostgreSQL's (it is not in IM-10). */
export type RailsDialect = Exclude<Dialect, "sqlserver">;

/** Which options pick the size of a type, as `type_to_sql` reads them. */
export type RailsTypeSize =
  /** None: Rails, or the database, has one size. */
  | "none"
  /** `limit:` in parentheses. */
  | "length"
  /** `precision:` from 0 to 6 in parentheses. */
  | "precision"
  /** `precision:` and `scale:` in parentheses. */
  | "precisionAndScale"
  /** `limit:` in bytes picks another integer type. */
  | "integerBytes"
  /** `limit:` in bits picks between the two float types. */
  | "floatBits"
  /** `limit:` in bytes or `size:` picks MySQL's `tiny`, `medium` or `long` one. */
  | "textBytes"
  /** As `textBytes`, and up to 4,095 bytes a `varbinary`. */
  | "binaryBytes";

export type RailsTypeInDialect = {
  name: string;
  size: RailsTypeSize;
  /** The parameters without an option for them. */
  params: number[];
  /** Whether it stands in for a type the database lacks. */
  isNearest: boolean;
  countsUp: boolean;
  isUnsigned: boolean;
};

const own = (
  name: string,
  size: RailsTypeSize = "none",
  params: number[] = [],
): RailsTypeInDialect => ({
  name,
  size,
  params,
  isNearest: false,
  countsUp: false,
  isUnsigned: false,
});
const nearest = (
  name: string,
  size: RailsTypeSize = "none",
  params: number[] = [],
): RailsTypeInDialect => ({ ...own(name, size, params), isNearest: true });
const counting = (type: RailsTypeInDialect): RailsTypeInDialect => ({ ...type, countsUp: true });
const unsigned = (type: RailsTypeInDialect): RailsTypeInDialect => ({ ...type, isUnsigned: true });

export type RailsTypeRow = Record<RailsDialect, RailsTypeInDialect>;

/** A row whose MariaDB type is MySQL's, as Rails has one adapter for both. */
const row = (
  postgresql: RailsTypeInDialect,
  mysql: RailsTypeInDialect,
  sqlite: RailsTypeInDialect,
  mariadb: RailsTypeInDialect = mysql,
): RailsTypeRow => ({ postgresql, mysql, mariadb, sqlite });

const text = nearest("text");
const varchar = nearest("varchar", "none", [255]);
/** Rails writes 6 where a `datetime` has no `precision:`. */
const datetime = own("datetime", "precision", [6]);
const decimal = own("decimal", "precisionAndScale");
const binary = row(own("bytea"), own("blob", "binaryBytes"), own("blob", "length"));
/** A type of PostgreSQL that the others keep as text. */
const asText = (name: string, length: number, size: RailsTypeSize = "none") =>
  row(own(name, size), nearest("varchar", "none", [length]), text);

/** The table, by the name of the Rails type. */
export const railsTypes: ReadonlyMap<string, RailsTypeRow> = new Map(
  Object.entries({
    // The key `create_table` makes. SQLite counts only an `integer` key by itself.
    primary_key: row(counting(own("bigint")), counting(own("bigint")), counting(own("integer"))),
    // PostgreSQL's is `character varying` without a length (D8).
    string: row(
      own("varchar", "length"),
      own("varchar", "length", [255]),
      own("varchar", "length"),
    ),
    text: row(own("text"), own("text", "textBytes"), own("text", "length")),
    integer: row(
      own("integer", "integerBytes"),
      own("int", "integerBytes"),
      own("integer", "length"),
    ),
    bigint: row(own("bigint"), own("bigint"), own("bigint")),
    // The databases read `float(24)` and less as their small type, more as their large one.
    float: row(
      own("double precision", "floatBits"),
      own("float", "floatBits"),
      own("float", "length"),
    ),
    decimal: row(decimal, decimal, decimal),
    numeric: row(decimal, decimal, decimal),
    boolean: row(own("boolean"), own("boolean"), own("boolean")),
    date: row(own("date"), own("date"), own("date")),
    datetime: row(own("timestamp", "precision", [6]), datetime, datetime),
    timestamp: row(own("timestamp", "precision"), own("timestamp", "precision"), datetime),
    // Rails writes no precision for it.
    timestamptz: row(own("timestamptz"), nearest("datetime", "precision"), nearest("datetime")),
    time: row(own("time", "precision"), own("time", "precision"), own("time", "precision")),
    binary,
    json: row(own("json"), own("json"), own("json")),
    jsonb: row(own("jsonb"), nearest("json"), nearest("json")),
    uuid: row(own("uuid"), nearest("char", "none", [36]), text, own("uuid")),

    // PostgreSQL's own (`postgresql/schema_definitions.rb`); `enum` is read with its `enum_type:`.
    serial: row(counting(own("integer")), counting(nearest("int")), nearest("integer")),
    bigserial: row(counting(own("bigint")), counting(nearest("bigint")), nearest("bigint")),
    inet: row(own("inet"), nearest("varchar", "none", [45]), text, nearest("inet6")),
    cidr: asText("cidr", 45),
    macaddr: asText("macaddr", 17),
    hstore: row(own("hstore"), nearest("json"), nearest("json")),
    citext: row(own("citext"), varchar, text),
    ltree: row(own("ltree"), varchar, text),
    interval: asText("interval", 64, "precision"),
    daterange: asText("daterange", 255),
    numrange: asText("numrange", 255),
    tsrange: asText("tsrange", 255),
    tstzrange: asText("tstzrange", 255),
    int4range: asText("int4range", 255),
    int8range: asText("int8range", 255),
    tsvector: row(own("tsvector"), text, text),
    xml: row(own("xml"), text, text),
    bit: row(own("bit", "length"), own("bit", "length"), text),
    bit_varying: row(own("varbit", "length"), varchar, text),
    money: row(own("money"), nearest("decimal", "none", [19, 2]), nearest("numeric")),
    oid: row(own("oid"), unsigned(nearest("int")), nearest("integer")),
    point: row(own("point"), own("point"), text),
    line: row(own("line"), nearest("linestring"), text),
    lseg: row(own("lseg"), nearest("linestring"), text),
    path: row(own("path"), nearest("linestring"), text),
    box: row(own("box"), nearest("polygon"), text),
    polygon: row(own("polygon"), own("polygon"), text),
    circle: row(own("circle"), nearest("polygon"), text),

    // MySQL's own (`mysql/schema_definitions.rb`); elsewhere `blob` is another name of `binary`.
    blob: { ...binary, mysql: own("blob", "textBytes"), mariadb: own("blob", "textBytes") },
    tinyblob: row(nearest("bytea"), own("tinyblob"), nearest("blob")),
    mediumblob: row(nearest("bytea"), own("mediumblob"), nearest("blob")),
    longblob: row(nearest("bytea"), own("longblob"), nearest("blob")),
    tinytext: row(text, own("tinytext"), text),
    mediumtext: row(text, own("mediumtext"), text),
    longtext: row(text, own("longtext"), text),
    unsigned_integer: row(
      nearest("integer", "integerBytes"),
      unsigned(own("int", "integerBytes")),
      nearest("integer"),
    ),
    unsigned_bigint: row(nearest("bigint"), unsigned(own("bigint")), nearest("bigint")),
    // Rails had methods for these two up to 8.0, so older files have them.
    unsigned_float: row(
      nearest("double precision", "floatBits"),
      unsigned(own("float", "floatBits")),
      nearest("float"),
    ),
    unsigned_decimal: row(
      nearest("decimal", "precisionAndScale"),
      unsigned(decimal),
      nearest("decimal", "precisionAndScale"),
    ),
  }),
);

/** Whether only PostgreSQL has the Rails type: MySQL and SQLite get the nearest one for it. */
export function isPostgresqlType(typeName: string): boolean {
  const inDialect = railsTypes.get(typeName);
  return (
    inDialect !== undefined &&
    !inDialect.postgresql.isNearest &&
    inDialect.mysql.isNearest &&
    inDialect.sqlite.isNearest
  );
}

/** What holds an `array: true` column where there are no arrays, which only PostgreSQL has. */
export const arrayStandIn = "json";

/** The size options of a column, `null` when not given; `precision` is `"none"` for `nil`. */
export type RailsSizeOptions = {
  limit: number | null;
  precision: number | "none" | null;
  scale: number | null;
  size: string | null;
};

export type SizedType = {
  name: string;
  params: number[];
  /** Options with a value Rails refuses for the type, such as `limit: 9` of an integer. */
  refused: ("limit" | "precision" | "scale" | "size")[];
};

/** The integer type of each number of bytes from 1 (`integer_to_sql`). */
const mysqlIntegers = ["tinyint", "smallint", "mediumint", "int"];
const postgresqlIntegers = ["smallint", "smallint", "integer", "integer"];
/** The small and the large float type; the small one holds 24 bits. */
const mysqlFloats = ["float", "double"];
const postgresqlFloats = ["real", "double precision"];
const sizeWords = ["tiny", "medium", "long"];

/** MySQL's word for a limit in bytes (`limit_to_size`): `""` for the plain type, null for none. */
function sizeWordOf(limit: number): string | null {
  if (limit <= 0xff) {
    return "tiny";
  }
  if (limit <= 0xffff) {
    return "";
  }
  if (limit <= 0xffffff) {
    return "medium";
  }
  return limit <= 0xffffffff ? "long" : null;
}

type SizeReader = (
  type: RailsTypeInDialect,
  options: RailsSizeOptions,
  isMysql: boolean,
) => SizedType;

const readTextBytes: SizeReader = ({ name, params }, { limit, size }) => {
  if (size !== null) {
    return sizeWords.includes(size)
      ? { name: `${size}${name}`, params, refused: [] }
      : { name, params, refused: ["size"] };
  }
  const word = limit === null ? "" : sizeWordOf(limit);
  return { name: `${word ?? ""}${name}`, params, refused: word === null ? ["limit"] : [] };
};

/** One reader per kind of size. */
const sizeReaders: Record<RailsTypeSize, SizeReader> = {
  none: ({ name, params }) => ({ name, params, refused: [] }),
  length: ({ name, params }, { limit }) => ({
    name,
    params: limit === null ? params : [limit],
    refused: [],
  }),
  precision: ({ name, params }, { precision }) => {
    if (precision === null) {
      return { name, params, refused: [] };
    }
    if (precision === "none") {
      return { name, params: [], refused: [] };
    }
    return precision <= 6
      ? { name, params: [precision], refused: [] }
      : { name, params, refused: ["precision"] };
  },
  precisionAndScale: ({ name, params }, { precision, scale }) => {
    if (precision === null || precision === "none") {
      return { name, params, refused: scale === null ? [] : ["scale"] };
    }
    return { name, params: scale === null ? [precision] : [precision, scale], refused: [] };
  },
  integerBytes: ({ name, params }, { limit }, isMysql) => {
    if (limit === null) {
      return { name, params, refused: [] };
    }
    if (limit < 1 || limit > 8) {
      return { name, params, refused: ["limit"] };
    }
    const integers = isMysql ? mysqlIntegers : postgresqlIntegers;
    return { name: integers[limit - 1] ?? "bigint", params, refused: [] };
  },
  floatBits: ({ name, params }, { limit }, isMysql) => {
    if (limit === null) {
      return { name, params, refused: [] };
    }
    if (limit > 53) {
      return { name, params, refused: ["limit"] };
    }
    const floats = isMysql ? mysqlFloats : postgresqlFloats;
    return { name: floats[limit <= 24 ? 0 : 1]!, params, refused: [] };
  },
  textBytes: readTextBytes,
  binaryBytes: (type, options, isMysql) =>
    options.limit !== null && options.limit <= 0xfff
      ? { name: "varbinary", params: [options.limit], refused: [] }
      : readTextBytes(type, options, isMysql),
};

/** The type with the size its options ask for. */
export function sizedType(
  type: RailsTypeInDialect,
  options: RailsSizeOptions,
  dialect: RailsDialect,
): SizedType {
  return sizeReaders[type.size](type, options, dialect === "mysql" || dialect === "mariadb");
}
