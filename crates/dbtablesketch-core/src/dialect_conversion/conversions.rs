//! The dialect conversion registry (DB-14.1; `dialect-conversions.ts` in the TypeScript core):
//! for each pair of dialects, the other dialect's nearest type for a type name and the default
//! functions that are written differently. The lists follow the design preview's, so both
//! editors convert alike. A type with no entry is kept as it is. A new pair is a new entry in
//! `DIALECT_CONVERSIONS`, never a growing `match`.

use crate::model::Dialect;
use crate::sqlite_reserved_words::WORDS_NEEDING_QUOTES;
use crate::sqlserver_reserved_words::SQLSERVER_RESERVED_WORDS;

/// The parameters an entry looks for or gives.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum MappedParams {
    /// Numbers such as the 19 and 4 of `decimal(19,4)`; none for a type written bare.
    Numbers(&'static [f64]),
    /// One word, lower case: the `max` of `nvarchar(max)`.
    Word(&'static str),
}

/// A type an enum's values or an array go to in a dialect that has neither (`StandInType`).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct StandInType {
    /// The type's name.
    pub name: &'static str,
    /// Its parameters.
    pub params: MappedParams,
}

/// How a dialect where no type holds values keeps them (`valuesBecomeChecks`).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ValuesAsChecks {
    /// The type an enum column gets, with a check of its values.
    pub values: StandInType,
    /// The type an array gets.
    pub arrays: StandInType,
    /// The words the check writes in quotes as a column's name, with spaces between them.
    pub words_needing_quotes: &'static str,
}

/// What a converted type becomes when its first parameter is over the largest one the dialect
/// takes (`TypeLimit`): the type `to`, with `first_param` in its place when given. A word stands
/// alone, and a number is also the most the other parameters may be (a scale is never over its
/// precision).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TypeLimit {
    /// The converted type's name.
    pub type_name: &'static str,
    /// The largest first parameter it takes.
    pub largest: f64,
    /// The type's name when the parameter is over it.
    pub to: &'static str,
    /// The first parameter then, or `None` to keep the column's.
    pub first_param: Option<MappedParams>,
    /// Whether the type still holds every value.
    pub is_exact: bool,
}

/// Default expressions by their lower-case text, and how the other dialect writes each.
type RewrittenDefaults = &'static [(&'static str, &'static str)];

/// One type's nearest type in the other dialect (`TypeMapping`). `from_params` narrows the entry
/// to one exact parameter list (`tinyint(1)`); `to_params` replaces the column's parameters,
/// which are kept otherwise (`timestamp(6)` becomes `datetime(6)`). `is_exact` says the new type
/// holds every value of the old one with the same meaning; the others are reported (DB-14.2).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TypeMapping {
    /// The type name converted from, lower case.
    pub from: &'static str,
    /// The only parameters this entry converts, when given.
    pub from_params: Option<MappedParams>,
    /// The type name converted to.
    pub to: &'static str,
    /// The parameters the converted type gets, when given.
    pub to_params: Option<MappedParams>,
    /// Whether the new type holds every value of the old one with the same meaning.
    pub is_exact: bool,
}

/// One pair of dialects and how a diagram converts from the first to the second.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct DialectConversion {
    /// The dialect converted from.
    pub from: Dialect,
    /// The dialect converted to.
    pub to: Dialect,
    /// Lists checked in order, so an entry with `from_params` goes before the entry for the bare
    /// name, and MariaDB's own list before MySQL's it shares.
    pub types: &'static [&'static [TypeMapping]],
    /// Default expressions by their lower-case text, and how the other dialect writes them.
    pub default_functions: &'static [RewrittenDefaults],
    /// The same for a column whose new type has this name, looked up first.
    pub default_functions_by_type: &'static [(&'static str, RewrittenDefaults)],
    /// The largest first parameter of a converted type.
    pub type_limits: &'static [TypeLimit],
    /// Whether both dialects write integer display widths (`tinyint(1)`), so they are kept.
    pub keeps_display_widths: bool,
    /// Whether the other dialect has no unsigned numbers, so a column loses `unsigned`.
    pub drops_unsigned: bool,
    /// Whether only an `integer` that is its table's whole primary key counts by itself there.
    pub counts_only_integer_primary_key: bool,
    /// Set where no type holds values: what an enum column and an array become.
    pub values_become_checks: Option<ValuesAsChecks>,
}

const fn exact(from: &'static str, to: &'static str) -> TypeMapping {
    TypeMapping {
        from,
        from_params: None,
        to,
        to_params: None,
        is_exact: true,
    }
}

const fn nearest(from: &'static str, to: &'static str) -> TypeMapping {
    TypeMapping {
        is_exact: false,
        ..exact(from, to)
    }
}

const fn nearest_with_params(
    from: &'static str,
    to: &'static str,
    to_params: &'static [f64],
) -> TypeMapping {
    TypeMapping {
        to_params: Some(MappedParams::Numbers(to_params)),
        ..nearest(from, to)
    }
}

const fn exact_with_params(
    from: &'static str,
    to: &'static str,
    to_params: &'static [f64],
) -> TypeMapping {
    TypeMapping {
        is_exact: true,
        ..nearest_with_params(from, to, to_params)
    }
}

/// The same entry for each of these names (`forEachName`).
const fn for_each_name<const COUNT: usize>(
    type_names: [&'static str; COUNT],
    mapping: TypeMapping,
) -> [TypeMapping; COUNT] {
    let mut mappings = [mapping; COUNT];
    let mut position = 0;
    while position < COUNT {
        mappings[position].from = type_names[position];
        position += 1;
    }
    mappings
}

/// Every name mapped to the same nearest type, without parameters.
const fn nearest_of_each<const COUNT: usize>(
    type_names: [&'static str; COUNT],
    to: &'static str,
) -> [TypeMapping; COUNT] {
    for_each_name(type_names, nearest_with_params("", to, &[]))
}

const POSTGRESQL_TO_MYSQL_TYPES: &[TypeMapping] = &[
    exact("integer", "int"),
    exact("int", "int"),
    exact("int4", "int"),
    // The serials count by themselves; the column keeps its auto increment setting as it was.
    nearest("serial", "int"),
    nearest("smallserial", "smallint"),
    nearest("bigserial", "bigint"),
    nearest_with_params("uuid", "char", &[36.0]),
    nearest("timestamptz", "datetime"),
    exact("timestamp", "datetime"),
    nearest("timetz", "time"),
    exact("boolean", "boolean"),
    exact("jsonb", "json"),
    exact("real", "float"),
    exact("double precision", "double"),
    nearest("bytea", "blob"),
    nearest_with_params("money", "decimal", &[19.0, 2.0]),
    nearest_with_params("inet", "varchar", &[45.0]),
    nearest_with_params("cidr", "varchar", &[45.0]),
    nearest_with_params("macaddr", "varchar", &[17.0]),
    nearest_with_params("interval", "varchar", &[64.0]),
    nearest("xml", "text"),
    nearest("tsvector", "text"),
];

/// MySQL's boolean, `tinyint(1)`.
const TINYINT_1_TO_BOOLEAN: TypeMapping = TypeMapping {
    from: "tinyint",
    from_params: Some(MappedParams::Numbers(&[1.0])),
    to: "boolean",
    to_params: Some(MappedParams::Numbers(&[])),
    is_exact: false,
};

const MYSQL_TO_POSTGRESQL_TYPES: &[TypeMapping] = &[
    TypeMapping {
        from: "char",
        from_params: Some(MappedParams::Numbers(&[36.0])),
        to: "uuid",
        to_params: Some(MappedParams::Numbers(&[])),
        is_exact: false,
    },
    TINYINT_1_TO_BOOLEAN,
    exact("int", "integer"),
    exact("mediumint", "integer"),
    exact("tinyint", "smallint"),
    nearest("datetime", "timestamptz"),
    exact("json", "jsonb"),
    exact("float", "real"),
    exact("double", "double precision"),
    exact("blob", "bytea"),
    nearest_with_params("binary", "bytea", &[]),
    nearest_with_params("varbinary", "bytea", &[]),
    exact("tinytext", "text"),
    exact("mediumtext", "text"),
    exact("longtext", "text"),
    nearest("year", "smallint"),
    nearest_with_params("bit", "boolean", &[]),
];

// MariaDB's own entries, checked before MySQL's list for the same pair.
const POSTGRESQL_TO_MARIADB_OWN_TYPES: &[TypeMapping] =
    &[exact("uuid", "uuid"), nearest("inet", "inet6")];

const MARIADB_TO_POSTGRESQL_OWN_TYPES: &[TypeMapping] = &[
    exact("uuid", "uuid"),
    exact("inet4", "inet"),
    exact("inet6", "inet"),
    nearest("xmltype", "xml"),
];

const MARIADB_TO_MYSQL_TYPES: &[TypeMapping] = &[
    nearest_with_params("uuid", "char", &[36.0]),
    nearest_with_params("inet4", "varchar", &[15.0]),
    nearest_with_params("inet6", "varchar", &[39.0]),
    nearest("xmltype", "longtext"),
];

// MySQL's other name for the type, which MariaDB does not read.
const MYSQL_TO_MARIADB_TYPES: &[TypeMapping] = &[exact("geomcollection", "geometrycollection")];

const POSTGRESQL_TO_MYSQL_DEFAULTS: &[(&str, &str)] = &[("now()", "CURRENT_TIMESTAMP")];
const MYSQL_TO_POSTGRESQL_DEFAULTS: &[(&str, &str)] = &[("current_timestamp", "now()")];
const POSTGRESQL_TO_MARIADB_DEFAULTS: &[(&str, &str)] = &[
    ("now()", "CURRENT_TIMESTAMP"),
    ("gen_random_uuid()", "uuid()"),
];
// `mariadb-dump` writes `current_timestamp()`, which PostgreSQL refuses.
const MARIADB_TO_POSTGRESQL_DEFAULTS: &[(&str, &str)] = &[
    ("current_timestamp", "now()"),
    ("current_timestamp()", "now()"),
    ("uuid()", "gen_random_uuid()"),
];

// SQLite reads a type name only by its affinity, so a name whose affinity suits its family stays
// and the rest become the nearest name that does (DB-10.8). The lists serve all three dialects,
// since a name means the same in each; PostgreSQL's own meanings of three names go before them.
const POSTGRESQL_TO_SQLITE_OWN_TYPES: &[TypeMapping] =
    &nearest_of_each(["bit", "point", "polygon"], "text");
const TO_SQLITE_TEXT_TYPES: &[TypeMapping] = &nearest_of_each(
    [
        "set",
        "json",
        "jsonb",
        "uuid",
        "interval",
        "inet",
        "inet4",
        "inet6",
        "cidr",
        "macaddr",
        "macaddr8",
        "xml",
        "xmltype",
        "tsvector",
        "tsquery",
        "jsonpath",
        "pg_lsn",
        "pg_snapshot",
        "txid_snapshot",
        "varbit",
        "bit varying",
        "int4range",
        "int8range",
        "numrange",
        "tsrange",
        "tstzrange",
        "daterange",
        "int4multirange",
        "int8multirange",
        "nummultirange",
        "tsmultirange",
        "tstzmultirange",
        "datemultirange",
        "line",
        "lseg",
        "box",
        "path",
        "circle",
    ],
    "text",
);
const TO_SQLITE_INTEGER_TYPES: &[TypeMapping] = &nearest_of_each(
    [
        "smallserial",
        "serial",
        "bigserial",
        "serial2",
        "serial4",
        "serial8",
        "bit",
        "year",
        "sql_tsi_year",
    ],
    "integer",
);
const TO_SQLITE_BLOB_TYPES: &[TypeMapping] = &nearest_of_each(
    [
        "bytea",
        "binary",
        "varbinary",
        "long varbinary",
        "char byte",
        "vector",
        "geography",
        "geometry",
        "point",
        "linestring",
        "polygon",
        "multipoint",
        "multilinestring",
        "multipolygon",
        "geometrycollection",
        "geomcollection",
    ],
    "blob",
);
const TO_SQLITE_NUMERIC_TYPES: &[TypeMapping] = &nearest_of_each(["money"], "numeric");
const TO_SQLITE_DATETIME_TYPES: &[TypeMapping] =
    &nearest_of_each(["timestamptz", "timestamp with time zone"], "datetime");

/// The value SQLite's own functions make in place of a UUID: 32 hex digits, no hyphens.
const SQLITE_RANDOM_HEX: &str = "lower(hex(randomblob(16)))";

const TO_SQLITE_DEFAULTS: &[(&str, &str)] = &[
    ("now()", "CURRENT_TIMESTAMP"),
    ("current_timestamp()", "CURRENT_TIMESTAMP"),
    ("localtimestamp", "CURRENT_TIMESTAMP"),
    ("localtimestamp()", "CURRENT_TIMESTAMP"),
    // SQLite's function takes no precision.
    ("now(0)", "CURRENT_TIMESTAMP"),
    ("now(1)", "CURRENT_TIMESTAMP"),
    ("now(2)", "CURRENT_TIMESTAMP"),
    ("now(3)", "CURRENT_TIMESTAMP"),
    ("now(4)", "CURRENT_TIMESTAMP"),
    ("now(5)", "CURRENT_TIMESTAMP"),
    ("now(6)", "CURRENT_TIMESTAMP"),
    ("current_timestamp(0)", "CURRENT_TIMESTAMP"),
    ("current_timestamp(1)", "CURRENT_TIMESTAMP"),
    ("current_timestamp(2)", "CURRENT_TIMESTAMP"),
    ("current_timestamp(3)", "CURRENT_TIMESTAMP"),
    ("current_timestamp(4)", "CURRENT_TIMESTAMP"),
    ("current_timestamp(5)", "CURRENT_TIMESTAMP"),
    ("current_timestamp(6)", "CURRENT_TIMESTAMP"),
    ("curdate()", "CURRENT_DATE"),
    ("current_date()", "CURRENT_DATE"),
    ("curtime()", "CURRENT_TIME"),
    ("current_time()", "CURRENT_TIME"),
    ("uuid()", SQLITE_RANDOM_HEX),
    ("gen_random_uuid()", SQLITE_RANDOM_HEX),
    ("uuid_generate_v4()", SQLITE_RANDOM_HEX),
    ("uuid_v4()", SQLITE_RANDOM_HEX),
];

/// An entry for a plain integer name of SQLite, written without its display width.
const fn sqlite_integer(from: &'static str) -> TypeMapping {
    TypeMapping {
        to_params: Some(MappedParams::Numbers(&[])),
        ..exact(from, "bigint")
    }
}

/// Every plain integer name holds 8 bytes in SQLite, so a key and the foreign keys to it stay
/// alike.
const SQLITE_INTEGER_TYPES: &[TypeMapping] = &[
    sqlite_integer("integer"),
    sqlite_integer("int"),
    sqlite_integer("smallint"),
    sqlite_integer("mediumint"),
    sqlite_integer("tinyint"),
    sqlite_integer("int2"),
    sqlite_integer("int4"),
    sqlite_integer("int8"),
];

/// MySQL's boolean, which goes before the plain `tinyint`.
const SQLITE_TO_MYSQL_BOOLEAN: &[TypeMapping] = &[TypeMapping {
    from_params: Some(MappedParams::Numbers(&[1.0])),
    ..exact("tinyint", "tinyint")
}];

/// An entry for a type written without parameters, which gets the given ones.
const fn nearest_when_bare(
    from: &'static str,
    to: &'static str,
    to_params: &'static [f64],
) -> TypeMapping {
    TypeMapping {
        from_params: Some(MappedParams::Numbers(&[])),
        ..nearest_with_params(from, to, to_params)
    }
}

const SQLITE_TO_MYSQL_TYPES: &[TypeMapping] = &[
    exact("real", "double"),
    // MySQL refuses a `varchar` without a length and reads a bare `decimal` as whole numbers.
    nearest_when_bare("varchar", "varchar", &[255.0]),
    nearest_when_bare("numeric", "decimal", &[19.0, 4.0]),
    nearest_when_bare("decimal", "decimal", &[19.0, 4.0]),
];

const SQLITE_TO_POSTGRESQL_OWN_TYPES: &[TypeMapping] = &[
    exact("real", "double precision"),
    exact("double", "double precision"),
    exact("float", "double precision"),
];

const SQLITE_TO_MYSQL_DEFAULTS: &[(&str, &str)] = &[
    (SQLITE_RANDOM_HEX, "uuid()"),
    ("datetime('now')", "CURRENT_TIMESTAMP"),
];
const SQLITE_TO_POSTGRESQL_DEFAULTS: &[(&str, &str)] = &[
    (SQLITE_RANDOM_HEX, "gen_random_uuid()"),
    ("datetime('now')", "now()"),
    ("current_timestamp", "now()"),
];

/// What a pair that sets nothing of its own does: every fact off.
const PLAIN_CONVERSION: DialectConversion = DialectConversion {
    from: Dialect::Mysql,
    to: Dialect::Mysql,
    types: &[],
    default_functions: &[],
    default_functions_by_type: &[],
    type_limits: &[],
    keeps_display_widths: false,
    drops_unsigned: false,
    counts_only_integer_primary_key: false,
    values_become_checks: None,
};

const SQLITE_VALUES_AS_CHECKS: ValuesAsChecks = ValuesAsChecks {
    values: StandInType {
        name: "text",
        params: MappedParams::Numbers(&[]),
    },
    arrays: StandInType {
        name: "text",
        params: MappedParams::Numbers(&[]),
    },
    words_needing_quotes: WORDS_NEEDING_QUOTES,
};

/// What every pair to SQLite shares.
const TO_SQLITE: DialectConversion = DialectConversion {
    to: Dialect::Sqlite,
    types: &[
        TO_SQLITE_TEXT_TYPES,
        TO_SQLITE_INTEGER_TYPES,
        TO_SQLITE_BLOB_TYPES,
        TO_SQLITE_NUMERIC_TYPES,
        TO_SQLITE_DATETIME_TYPES,
    ],
    default_functions: &[TO_SQLITE_DEFAULTS],
    drops_unsigned: true,
    counts_only_integer_primary_key: true,
    values_become_checks: Some(SQLITE_VALUES_AS_CHECKS),
    ..PLAIN_CONVERSION
};

/// What SQLite to MySQL and to MariaDB share.
const SQLITE_TO_MYSQL: DialectConversion = DialectConversion {
    types: &[
        SQLITE_TO_MYSQL_BOOLEAN,
        SQLITE_INTEGER_TYPES,
        SQLITE_TO_MYSQL_TYPES,
    ],
    default_functions: &[SQLITE_TO_MYSQL_DEFAULTS],
    // SQLite takes any type name, so a `tinyint(1)` from MySQL is still written that way.
    keeps_display_widths: true,
    ..PLAIN_CONVERSION
};

// SQL Server (DB-15.9). `varchar` holds one code page there and counts bytes, so text becomes
// `nvarchar`, and `max` stands in for every length over a type's limit.
const MAX: MappedParams = MappedParams::Word("max");

const BARE: MappedParams = MappedParams::Numbers(&[]);

/// An entry whose type becomes one of any length.
const fn exact_max(from: &'static str, to: &'static str) -> TypeMapping {
    TypeMapping {
        to_params: Some(MAX),
        ..exact(from, to)
    }
}

const fn nearest_max(from: &'static str, to: &'static str) -> TypeMapping {
    TypeMapping {
        is_exact: false,
        ..exact_max(from, to)
    }
}

/// The entry for these parameters only.
const fn only_for(from_params: MappedParams, mapping: TypeMapping) -> TypeMapping {
    TypeMapping {
        from_params: Some(from_params),
        ..mapping
    }
}

const VARIABLE_TEXT_NAMES: [&str; 12] = [
    "varchar",
    "character varying",
    "char varying",
    "varcharacter",
    "nvarchar",
    "national varchar",
    "national varcharacter",
    "national char varying",
    "national character varying",
    "nchar varchar",
    "nchar varcharacter",
    "nchar varying",
];

const DECIMAL_NAMES: [&str; 4] = ["decimal", "numeric", "dec", "fixed"];

/// What a name means in all four dialects; each one's own meanings go before these lists.
const TO_SQLSERVER_TYPES: &[TypeMapping] = &[
    exact("int8", "bigint"),
    exact_with_params("float4", "real", &[]),
    only_for(BARE, nearest_max("bpchar", "nvarchar")),
    exact_with_params("uuid", "uniqueidentifier", &[]),
    exact("time without time zone", "time"),
    nearest_with_params("interval", "nvarchar", &[64.0]),
    nearest_with_params("xmltype", "xml", &[]),
    only_for(BARE, exact_max("varbinary", "varbinary")),
    exact("char byte", "binary"),
    nearest_with_params("inet", "nvarchar", &[45.0]),
    nearest_with_params("cidr", "nvarchar", &[45.0]),
    nearest_with_params("inet4", "nvarchar", &[15.0]),
    nearest_with_params("inet6", "nvarchar", &[39.0]),
    nearest_with_params("macaddr", "nvarchar", &[17.0]),
    nearest_with_params("macaddr8", "nvarchar", &[23.0]),
    // Without parameters both are SQL Server's own; PostgreSQL's may name a shape, which it cannot.
    only_for(BARE, exact("geometry", "geometry")),
    only_for(BARE, exact("geography", "geography")),
    nearest_with_params("geography", "geography", &[]),
];
const TO_SQLSERVER_INT_TYPES: &[TypeMapping] = &for_each_name(
    ["int", "integer", "int4", "mediumint", "int3", "middleint"],
    exact("", "int"),
);
// SQL Server's `tinyint` has no negative numbers.
const TO_SQLSERVER_SMALLINT_TYPES: &[TypeMapping] =
    &for_each_name(["tinyint", "int1", "int2"], exact("", "smallint"));
const TO_SQLSERVER_INT_SERIALS: &[TypeMapping] =
    &for_each_name(["serial", "serial4"], nearest("", "int"));
const TO_SQLSERVER_SMALLINT_SERIALS: &[TypeMapping] =
    &for_each_name(["smallserial", "serial2"], nearest("", "smallint"));
const TO_SQLSERVER_BIGINT_SERIALS: &[TypeMapping] =
    &for_each_name(["bigserial", "serial8"], nearest("", "bigint"));
const TO_SQLSERVER_BIT_TYPES: &[TypeMapping] =
    &for_each_name(["boolean", "bool"], exact_with_params("", "bit", &[]));
const TO_SQLSERVER_FLOAT_TYPES: &[TypeMapping] = &for_each_name(
    ["double", "double precision", "float8"],
    exact_with_params("", "float", &[]),
);
const TO_SQLSERVER_BARE_DECIMAL_TYPES: &[TypeMapping] = &for_each_name(
    DECIMAL_NAMES,
    only_for(BARE, nearest_with_params("", "decimal", &[38.0, 10.0])),
);
const TO_SQLSERVER_DECIMAL_TYPES: &[TypeMapping] =
    &for_each_name(DECIMAL_NAMES, exact("", "decimal"));
const TO_SQLSERVER_BARE_TEXT_TYPES: &[TypeMapping] = &for_each_name(
    VARIABLE_TEXT_NAMES,
    only_for(BARE, exact_max("", "nvarchar")),
);
const TO_SQLSERVER_VARIABLE_TEXT_TYPES: &[TypeMapping] =
    &for_each_name(VARIABLE_TEXT_NAMES, exact("", "nvarchar"));
const TO_SQLSERVER_FIXED_TEXT_TYPES: &[TypeMapping] = &for_each_name(
    [
        "char",
        "character",
        "nchar",
        "national char",
        "national character",
        "bpchar",
    ],
    exact("", "nchar"),
);
const TO_SQLSERVER_LONG_TEXT_TYPES: &[TypeMapping] = &for_each_name(
    [
        "text",
        "tinytext",
        "mediumtext",
        "longtext",
        "long varchar",
        "long varcharacter",
        "long char varying",
        "long character varying",
    ],
    exact_max("", "nvarchar"),
);
// SQL Server's `timestamp` is a counter, not a time.
const TO_SQLSERVER_DATETIME2_TYPES: &[TypeMapping] = &for_each_name(
    ["datetime", "timestamp", "timestamp without time zone"],
    exact("", "datetime2"),
);
const TO_SQLSERVER_DATETIMEOFFSET_TYPES: &[TypeMapping] = &for_each_name(
    ["timestamptz", "timestamp with time zone"],
    exact("", "datetimeoffset"),
);
const TO_SQLSERVER_TIME_TYPES: &[TypeMapping] =
    &for_each_name(["timetz", "time with time zone"], nearest("", "time"));
const TO_SQLSERVER_YEAR_TYPES: &[TypeMapping] =
    &nearest_of_each(["year", "sql_tsi_year"], "smallint");
const TO_SQLSERVER_BYTES_TYPES: &[TypeMapping] = &for_each_name(
    [
        "bytea",
        "tinyblob",
        "blob",
        "mediumblob",
        "longblob",
        "long varbinary",
    ],
    exact_max("", "varbinary"),
);
const TO_SQLSERVER_SHAPE_TYPES: &[TypeMapping] = &nearest_of_each(
    [
        "geometry",
        "point",
        "linestring",
        "polygon",
        "multipoint",
        "multilinestring",
        "multipolygon",
        "geometrycollection",
        "geomcollection",
        "line",
        "lseg",
        "box",
        "path",
        "circle",
    ],
    "geometry",
);
const TO_SQLSERVER_OTHER_TYPES: &[TypeMapping] = &for_each_name(
    [
        "set",
        "json",
        "jsonb",
        "jsonpath",
        "tsvector",
        "tsquery",
        "vector",
        "pg_lsn",
        "pg_snapshot",
        "txid_snapshot",
        "varbit",
        "bit varying",
        "int4range",
        "int8range",
        "numrange",
        "tsrange",
        "tstzrange",
        "daterange",
        "int4multirange",
        "int8multirange",
        "nummultirange",
        "tsmultirange",
        "tstzmultirange",
        "datemultirange",
    ],
    nearest_max("", "nvarchar"),
);

const CHAR_36_TO_UNIQUEIDENTIFIER: TypeMapping = only_for(
    MappedParams::Numbers(&[36.0]),
    nearest_with_params("char", "uniqueidentifier", &[]),
);
const TINYINT_1_TO_BIT: TypeMapping = only_for(
    MappedParams::Numbers(&[1.0]),
    nearest_with_params("tinyint", "bit", &[]),
);

const POSTGRESQL_TO_SQLSERVER_OWN_TYPES: &[TypeMapping] = &[
    // A string of bits; one bit is the only length SQL Server has a type for.
    only_for(BARE, nearest("bit", "bit")),
    only_for(
        MappedParams::Numbers(&[1.0]),
        nearest_with_params("bit", "bit", &[]),
    ),
    nearest_max("bit", "nvarchar"),
    nearest("money", "money"),
];

const MYSQL_TO_SQLSERVER_OWN_TYPES: &[TypeMapping] = &[
    CHAR_36_TO_UNIQUEIDENTIFIER,
    TINYINT_1_TO_BIT,
    only_for(BARE, exact("bit", "bit")),
    only_for(
        MappedParams::Numbers(&[1.0]),
        exact_with_params("bit", "bit", &[]),
    ),
    nearest("bit", "bigint"),
    // `float(53)` is MySQL's other way to write `double`.
    only_for(
        MappedParams::Numbers(&[53.0]),
        exact_with_params("float", "float", &[]),
    ),
    exact_with_params("float", "real", &[]),
    exact_with_params("real", "float", &[]),
    nearest("timestamp", "datetime2"),
];
// Without digits MySQL keeps 10 of them and no decimals.
const MYSQL_TO_SQLSERVER_BARE_DECIMAL_TYPES: &[TypeMapping] = &for_each_name(
    DECIMAL_NAMES,
    only_for(BARE, exact_with_params("", "decimal", &[10.0, 0.0])),
);

const SQLITE_TO_SQLSERVER_OWN_TYPES: &[TypeMapping] = &[
    CHAR_36_TO_UNIQUEIDENTIFIER,
    TINYINT_1_TO_BIT,
    exact_with_params("real", "float", &[]),
    exact_with_params("float", "float", &[]),
];

/// Each expression with the same way to write it (`rewrittenTo`).
const fn rewritten_to<const COUNT: usize>(
    expressions: [&'static str; COUNT],
    rewritten: &'static str,
) -> [(&'static str, &'static str); COUNT] {
    let mut defaults = [("", rewritten); COUNT];
    let mut position = 0;
    while position < COUNT {
        defaults[position].0 = expressions[position];
        position += 1;
    }
    defaults
}

const CURRENT_TIME_EXPRESSIONS: [&str; 31] = [
    "now",
    "now()",
    "now(0)",
    "now(1)",
    "now(2)",
    "now(3)",
    "now(4)",
    "now(5)",
    "now(6)",
    "current_timestamp",
    "current_timestamp()",
    "current_timestamp(0)",
    "current_timestamp(1)",
    "current_timestamp(2)",
    "current_timestamp(3)",
    "current_timestamp(4)",
    "current_timestamp(5)",
    "current_timestamp(6)",
    "localtimestamp",
    "localtimestamp()",
    "localtimestamp(0)",
    "localtimestamp(1)",
    "localtimestamp(2)",
    "localtimestamp(3)",
    "localtimestamp(4)",
    "localtimestamp(5)",
    "localtimestamp(6)",
    "clock_timestamp()",
    "statement_timestamp()",
    "transaction_timestamp()",
    "datetime('now')",
];
const CURRENT_DATE_IN_SQLSERVER: &str = "cast(sysdatetime() as date)";
const CURRENT_TIME_OF_DAY_IN_SQLSERVER: &str = "cast(sysdatetime() as time)";

const SQLSERVER_VALUES_AS_CHECKS: ValuesAsChecks = ValuesAsChecks {
    values: StandInType {
        name: "nvarchar",
        params: MappedParams::Numbers(&[255.0]),
    },
    arrays: StandInType {
        name: "nvarchar",
        params: MAX,
    },
    words_needing_quotes: SQLSERVER_RESERVED_WORDS,
};

const fn limit_to_max(
    type_name: &'static str,
    largest: f64,
    to: &'static str,
    is_exact: bool,
) -> TypeLimit {
    TypeLimit {
        type_name,
        largest,
        to,
        first_param: Some(MAX),
        is_exact,
    }
}

/// What every pair to SQL Server shares.
const TO_SQLSERVER: DialectConversion = DialectConversion {
    to: Dialect::Sqlserver,
    default_functions: &[
        &rewritten_to(CURRENT_TIME_EXPRESSIONS, "sysdatetime()"),
        &[("utc_timestamp()", "sysutcdatetime()")],
        &rewritten_to(
            ["curdate()", "current_date", "current_date()"],
            CURRENT_DATE_IN_SQLSERVER,
        ),
        &rewritten_to(
            [
                "curtime",
                "curtime()",
                "curtime(0)",
                "curtime(1)",
                "curtime(2)",
                "curtime(3)",
                "curtime(4)",
                "curtime(5)",
                "curtime(6)",
                "current_time",
                "current_time()",
                "current_time(0)",
                "current_time(1)",
                "current_time(2)",
                "current_time(3)",
                "current_time(4)",
                "current_time(5)",
                "current_time(6)",
            ],
            CURRENT_TIME_OF_DAY_IN_SQLSERVER,
        ),
        &rewritten_to(
            [
                "uuid()",
                "uuid_v4()",
                "uuid_v7()",
                "gen_random_uuid()",
                "uuid_generate_v4()",
                "uuid_generate_v1()",
                SQLITE_RANDOM_HEX,
            ],
            "newid()",
        ),
    ],
    // `sysdatetime()` has no offset, so a column with one would store the server's time as UTC.
    default_functions_by_type: &[(
        "datetimeoffset",
        &rewritten_to(CURRENT_TIME_EXPRESSIONS, "sysdatetimeoffset()"),
    )],
    type_limits: &[
        limit_to_max("nvarchar", 4000.0, "nvarchar", true),
        limit_to_max("nchar", 4000.0, "nvarchar", false),
        limit_to_max("varbinary", 8000.0, "varbinary", true),
        limit_to_max("binary", 8000.0, "varbinary", false),
        TypeLimit {
            type_name: "decimal",
            largest: 38.0,
            to: "decimal",
            first_param: Some(MappedParams::Numbers(&[38.0])),
            is_exact: false,
        },
    ],
    drops_unsigned: true,
    values_become_checks: Some(SQLSERVER_VALUES_AS_CHECKS),
    ..PLAIN_CONVERSION
};

/// MySQL and MariaDB to SQL Server.
const MYSQL_TO_SQLSERVER: DialectConversion = DialectConversion {
    types: &[
        MYSQL_TO_SQLSERVER_OWN_TYPES,
        MYSQL_TO_SQLSERVER_BARE_DECIMAL_TYPES,
        TO_SQLSERVER_TYPES,
        TO_SQLSERVER_INT_TYPES,
        TO_SQLSERVER_SMALLINT_TYPES,
        TO_SQLSERVER_INT_SERIALS,
        TO_SQLSERVER_SMALLINT_SERIALS,
        TO_SQLSERVER_BIGINT_SERIALS,
        TO_SQLSERVER_BIT_TYPES,
        TO_SQLSERVER_FLOAT_TYPES,
        TO_SQLSERVER_BARE_DECIMAL_TYPES,
        TO_SQLSERVER_DECIMAL_TYPES,
        TO_SQLSERVER_BARE_TEXT_TYPES,
        TO_SQLSERVER_VARIABLE_TEXT_TYPES,
        TO_SQLSERVER_FIXED_TEXT_TYPES,
        TO_SQLSERVER_LONG_TEXT_TYPES,
        TO_SQLSERVER_DATETIME2_TYPES,
        TO_SQLSERVER_DATETIMEOFFSET_TYPES,
        TO_SQLSERVER_TIME_TYPES,
        TO_SQLSERVER_YEAR_TYPES,
        TO_SQLSERVER_BYTES_TYPES,
        TO_SQLSERVER_SHAPE_TYPES,
        TO_SQLSERVER_OTHER_TYPES,
    ],
    ..TO_SQLSERVER
};

/// The names one dialect has for what SQL Server's types share in all four
/// (`SqlserverCounterparts`).
struct SqlserverCounterparts {
    integer: &'static str,
    double: &'static str,
    real: &'static str,
    long_text: &'static str,
    long_bytes: &'static str,
    date_time: &'static str,
}

const SQLSERVER_VARIABLE_TEXT_NAMES: [&str; 6] = [
    "nvarchar",
    "national character varying",
    "national char varying",
    "varchar",
    "character varying",
    "char varying",
];

// Without a length a column holds one character.
const SQLSERVER_BARE_TEXT_TYPES: &[TypeMapping] = &for_each_name(
    SQLSERVER_VARIABLE_TEXT_NAMES,
    only_for(BARE, exact_with_params("", "varchar", &[1.0])),
);
const SQLSERVER_VARIABLE_TEXT_TYPES: &[TypeMapping] =
    &for_each_name(SQLSERVER_VARIABLE_TEXT_NAMES, exact("", "varchar"));
const SQLSERVER_FIXED_TEXT_TYPES: &[TypeMapping] = &for_each_name(
    ["nchar", "national character", "national char", "character"],
    exact("", "char"),
);

/// An entry for a type of any length, in the one that needs no `max`.
const fn from_max(from: &'static str, to: &'static str) -> TypeMapping {
    only_for(MAX, exact_with_params(from, to, &[]))
}

/// What SQL Server's types become in every dialect, under that dialect's names; the text lists
/// above belong to it.
const fn from_sqlserver_types(counterparts: SqlserverCounterparts) -> [TypeMapping; 31] {
    let SqlserverCounterparts {
        integer,
        double,
        real,
        long_text,
        long_bytes,
        date_time,
    } = counterparts;
    [
        // 0 to 255, which no other dialect's one byte number holds.
        exact("tinyint", "smallint"),
        exact("int", integer),
        exact("integer", integer),
        // Without digits SQL Server keeps 18 of them and no decimals.
        only_for(BARE, exact_with_params("decimal", "decimal", &[18.0, 0.0])),
        only_for(BARE, exact_with_params("numeric", "decimal", &[18.0, 0.0])),
        only_for(BARE, exact_with_params("dec", "decimal", &[18.0, 0.0])),
        exact("numeric", "decimal"),
        exact("dec", "decimal"),
        exact_with_params("money", "decimal", &[19.0, 4.0]),
        exact_with_params("smallmoney", "decimal", &[10.0, 4.0]),
        exact_with_params("bit", "boolean", &[]),
        exact_with_params("float", double, &[]),
        exact_with_params("double precision", double, &[]),
        exact_with_params("real", real, &[]),
        from_max("nvarchar", long_text),
        from_max("national character varying", long_text),
        from_max("national char varying", long_text),
        from_max("varchar", long_text),
        from_max("character varying", long_text),
        from_max("char varying", long_text),
        exact_with_params("text", long_text, &[]),
        exact_with_params("ntext", long_text, &[]),
        exact_with_params("national text", long_text, &[]),
        from_max("varbinary", long_bytes),
        from_max("binary varying", long_bytes),
        exact_with_params("image", long_bytes, &[]),
        exact("datetime2", date_time),
        exact_with_params("datetime", date_time, &[]),
        exact_with_params("smalldatetime", date_time, &[]),
        nearest_with_params("sql_variant", "text", &[]),
        nearest_with_params("hierarchyid", "text", &[]),
    ]
}

const SQLSERVER_TO_POSTGRESQL_TYPES: &[TypeMapping] =
    &from_sqlserver_types(SqlserverCounterparts {
        integer: "integer",
        double: "double precision",
        real: "real",
        long_text: "text",
        long_bytes: "bytea",
        date_time: "timestamp",
    });
const SQLSERVER_TO_POSTGRESQL_OWN_TYPES: &[TypeMapping] = &[
    exact("datetimeoffset", "timestamptz"),
    exact_with_params("uniqueidentifier", "uuid", &[]),
    exact_with_params("json", "jsonb", &[]),
    nearest_with_params("vector", "text", &[]),
];
const SQLSERVER_BYTES_NAMES: [&str; 5] = [
    "varbinary",
    "binary varying",
    "binary",
    "rowversion",
    "timestamp",
];

const SQLSERVER_TO_MYSQL_TYPES: &[TypeMapping] = &from_sqlserver_types(SqlserverCounterparts {
    integer: "int",
    double: "double",
    real: "float",
    long_text: "longtext",
    long_bytes: "longblob",
    date_time: "datetime",
});
const SQLSERVER_TO_MYSQL_OWN_TYPES: &[TypeMapping] = &[
    nearest("datetimeoffset", "datetime"),
    nearest_with_params("uniqueidentifier", "char", &[36.0]),
    only_for(BARE, exact_with_params("varbinary", "varbinary", &[1.0])),
    only_for(
        BARE,
        exact_with_params("binary varying", "varbinary", &[1.0]),
    ),
    exact("binary varying", "varbinary"),
    nearest_with_params("rowversion", "binary", &[8.0]),
    nearest_with_params("timestamp", "binary", &[8.0]),
    nearest_with_params("xml", "longtext", &[]),
    nearest_with_params("geography", "geometry", &[]),
];

const SQLSERVER_TO_SQLITE_TYPES: &[TypeMapping] = &from_sqlserver_types(SqlserverCounterparts {
    integer: "int",
    double: "double",
    real: "real",
    long_text: "text",
    long_bytes: "blob",
    date_time: "datetime",
});
const SQLSERVER_TO_SQLITE_OWN_TYPES: &[TypeMapping] = &[
    nearest_with_params("datetimeoffset", "datetime", &[]),
    nearest_with_params("uniqueidentifier", "text", &[]),
    nearest_with_params("xml", "text", &[]),
    nearest_with_params("json", "text", &[]),
    nearest_with_params("geometry", "blob", &[]),
    nearest_with_params("geography", "blob", &[]),
    nearest_with_params("vector", "blob", &[]),
];

/// SQL Server's default functions, by what the other dialect writes for the current time, the
/// same in UTC and a new UUID (`fromSqlserverDefaults`).
const fn from_sqlserver_defaults(
    current_time: &'static str,
    utc_time: &'static str,
    new_uuid: &'static str,
) -> [(&'static str, &'static str); 12] {
    [
        ("sysdatetime()", current_time),
        ("getdate()", current_time),
        ("current_timestamp", current_time),
        ("sysdatetimeoffset()", current_time),
        ("sysutcdatetime()", utc_time),
        ("getutcdate()", utc_time),
        (CURRENT_DATE_IN_SQLSERVER, "CURRENT_DATE"),
        ("cast(getdate() as date)", "CURRENT_DATE"),
        (CURRENT_TIME_OF_DAY_IN_SQLSERVER, "CURRENT_TIME"),
        ("cast(getdate() as time)", "CURRENT_TIME"),
        ("newid()", new_uuid),
        ("newsequentialid()", new_uuid),
    ]
}

/// Seconds have 7 decimals in SQL Server and 6 in the others.
const fn six_decimals(type_name: &'static str) -> TypeLimit {
    TypeLimit {
        type_name,
        largest: 6.0,
        to: type_name,
        first_param: Some(MappedParams::Numbers(&[6.0])),
        is_exact: false,
    }
}

/// A type MySQL takes up to 255 long, and the one it has for longer values.
const fn longer_than_255(type_name: &'static str, to: &'static str) -> TypeLimit {
    TypeLimit {
        type_name,
        largest: 255.0,
        to,
        first_param: None,
        is_exact: false,
    }
}

/// What SQL Server to MySQL and to MariaDB share.
const SQLSERVER_TO_MYSQL: DialectConversion = DialectConversion {
    from: Dialect::Sqlserver,
    types: &[
        SQLSERVER_TO_MYSQL_TYPES,
        SQLSERVER_BARE_TEXT_TYPES,
        SQLSERVER_VARIABLE_TEXT_TYPES,
        SQLSERVER_FIXED_TEXT_TYPES,
        SQLSERVER_TO_MYSQL_OWN_TYPES,
    ],
    default_functions: &[&from_sqlserver_defaults(
        "CURRENT_TIMESTAMP",
        "utc_timestamp()",
        "uuid()",
    )],
    type_limits: &[
        longer_than_255("char", "varchar"),
        longer_than_255("binary", "varbinary"),
        six_decimals("datetime"),
        six_decimals("time"),
    ],
    ..PLAIN_CONVERSION
};

/// Every supported pair.
pub static DIALECT_CONVERSIONS: &[DialectConversion] = &[
    DialectConversion {
        from: Dialect::Postgresql,
        to: Dialect::Mysql,
        types: &[POSTGRESQL_TO_MYSQL_TYPES],
        default_functions: &[POSTGRESQL_TO_MYSQL_DEFAULTS],
        ..PLAIN_CONVERSION
    },
    DialectConversion {
        from: Dialect::Postgresql,
        to: Dialect::Mariadb,
        types: &[POSTGRESQL_TO_MARIADB_OWN_TYPES, POSTGRESQL_TO_MYSQL_TYPES],
        default_functions: &[POSTGRESQL_TO_MARIADB_DEFAULTS],
        ..PLAIN_CONVERSION
    },
    DialectConversion {
        from: Dialect::Mysql,
        to: Dialect::Postgresql,
        types: &[MYSQL_TO_POSTGRESQL_TYPES],
        default_functions: &[MYSQL_TO_POSTGRESQL_DEFAULTS],
        ..PLAIN_CONVERSION
    },
    DialectConversion {
        from: Dialect::Mariadb,
        to: Dialect::Postgresql,
        types: &[MARIADB_TO_POSTGRESQL_OWN_TYPES, MYSQL_TO_POSTGRESQL_TYPES],
        default_functions: &[MARIADB_TO_POSTGRESQL_DEFAULTS],
        ..PLAIN_CONVERSION
    },
    DialectConversion {
        from: Dialect::Mysql,
        to: Dialect::Mariadb,
        types: &[MYSQL_TO_MARIADB_TYPES],
        default_functions: &[],
        keeps_display_widths: true,
        ..PLAIN_CONVERSION
    },
    DialectConversion {
        from: Dialect::Mariadb,
        to: Dialect::Mysql,
        types: &[MARIADB_TO_MYSQL_TYPES],
        default_functions: &[],
        keeps_display_widths: true,
        ..PLAIN_CONVERSION
    },
    DialectConversion {
        from: Dialect::Mysql,
        ..TO_SQLITE
    },
    DialectConversion {
        from: Dialect::Mariadb,
        ..TO_SQLITE
    },
    DialectConversion {
        from: Dialect::Postgresql,
        types: &[
            POSTGRESQL_TO_SQLITE_OWN_TYPES,
            TO_SQLITE_TEXT_TYPES,
            TO_SQLITE_INTEGER_TYPES,
            TO_SQLITE_BLOB_TYPES,
            TO_SQLITE_NUMERIC_TYPES,
            TO_SQLITE_DATETIME_TYPES,
        ],
        ..TO_SQLITE
    },
    DialectConversion {
        from: Dialect::Sqlite,
        to: Dialect::Mysql,
        ..SQLITE_TO_MYSQL
    },
    DialectConversion {
        from: Dialect::Sqlite,
        to: Dialect::Mariadb,
        ..SQLITE_TO_MYSQL
    },
    DialectConversion {
        from: Dialect::Sqlite,
        to: Dialect::Postgresql,
        types: &[
            &[TINYINT_1_TO_BOOLEAN],
            SQLITE_INTEGER_TYPES,
            SQLITE_TO_POSTGRESQL_OWN_TYPES,
            MYSQL_TO_POSTGRESQL_TYPES,
        ],
        default_functions: &[SQLITE_TO_POSTGRESQL_DEFAULTS],
        ..PLAIN_CONVERSION
    },
    DialectConversion {
        from: Dialect::Mysql,
        ..MYSQL_TO_SQLSERVER
    },
    DialectConversion {
        from: Dialect::Mariadb,
        ..MYSQL_TO_SQLSERVER
    },
    DialectConversion {
        from: Dialect::Postgresql,
        types: &[
            POSTGRESQL_TO_SQLSERVER_OWN_TYPES,
            TO_SQLSERVER_TYPES,
            TO_SQLSERVER_INT_TYPES,
            TO_SQLSERVER_SMALLINT_TYPES,
            TO_SQLSERVER_INT_SERIALS,
            TO_SQLSERVER_SMALLINT_SERIALS,
            TO_SQLSERVER_BIGINT_SERIALS,
            TO_SQLSERVER_BIT_TYPES,
            TO_SQLSERVER_FLOAT_TYPES,
            TO_SQLSERVER_BARE_DECIMAL_TYPES,
            TO_SQLSERVER_DECIMAL_TYPES,
            TO_SQLSERVER_BARE_TEXT_TYPES,
            TO_SQLSERVER_VARIABLE_TEXT_TYPES,
            TO_SQLSERVER_FIXED_TEXT_TYPES,
            TO_SQLSERVER_LONG_TEXT_TYPES,
            TO_SQLSERVER_DATETIME2_TYPES,
            TO_SQLSERVER_DATETIMEOFFSET_TYPES,
            TO_SQLSERVER_TIME_TYPES,
            TO_SQLSERVER_YEAR_TYPES,
            TO_SQLSERVER_BYTES_TYPES,
            TO_SQLSERVER_SHAPE_TYPES,
            TO_SQLSERVER_OTHER_TYPES,
        ],
        ..TO_SQLSERVER
    },
    DialectConversion {
        from: Dialect::Sqlite,
        types: &[
            SQLITE_TO_SQLSERVER_OWN_TYPES,
            SQLITE_INTEGER_TYPES,
            TO_SQLSERVER_TYPES,
            TO_SQLSERVER_INT_TYPES,
            TO_SQLSERVER_SMALLINT_TYPES,
            TO_SQLSERVER_INT_SERIALS,
            TO_SQLSERVER_SMALLINT_SERIALS,
            TO_SQLSERVER_BIGINT_SERIALS,
            TO_SQLSERVER_BIT_TYPES,
            TO_SQLSERVER_FLOAT_TYPES,
            TO_SQLSERVER_BARE_DECIMAL_TYPES,
            TO_SQLSERVER_DECIMAL_TYPES,
            TO_SQLSERVER_BARE_TEXT_TYPES,
            TO_SQLSERVER_VARIABLE_TEXT_TYPES,
            TO_SQLSERVER_FIXED_TEXT_TYPES,
            TO_SQLSERVER_LONG_TEXT_TYPES,
            TO_SQLSERVER_DATETIME2_TYPES,
            TO_SQLSERVER_DATETIMEOFFSET_TYPES,
            TO_SQLSERVER_TIME_TYPES,
            TO_SQLSERVER_YEAR_TYPES,
            TO_SQLSERVER_BYTES_TYPES,
            TO_SQLSERVER_SHAPE_TYPES,
            TO_SQLSERVER_OTHER_TYPES,
        ],
        ..TO_SQLSERVER
    },
    DialectConversion {
        to: Dialect::Mysql,
        ..SQLSERVER_TO_MYSQL
    },
    DialectConversion {
        to: Dialect::Mariadb,
        types: &[
            &[exact_with_params("uniqueidentifier", "uuid", &[])],
            SQLSERVER_TO_MYSQL_TYPES,
            SQLSERVER_BARE_TEXT_TYPES,
            SQLSERVER_VARIABLE_TEXT_TYPES,
            SQLSERVER_FIXED_TEXT_TYPES,
            SQLSERVER_TO_MYSQL_OWN_TYPES,
        ],
        ..SQLSERVER_TO_MYSQL
    },
    DialectConversion {
        from: Dialect::Sqlserver,
        to: Dialect::Postgresql,
        types: &[
            SQLSERVER_TO_POSTGRESQL_TYPES,
            SQLSERVER_BARE_TEXT_TYPES,
            SQLSERVER_VARIABLE_TEXT_TYPES,
            SQLSERVER_FIXED_TEXT_TYPES,
            SQLSERVER_TO_POSTGRESQL_OWN_TYPES,
            &nearest_of_each(SQLSERVER_BYTES_NAMES, "bytea"),
        ],
        default_functions: &[&from_sqlserver_defaults(
            "now()",
            "timezone('utc', now())",
            "gen_random_uuid()",
        )],
        type_limits: &[
            six_decimals("timestamp"),
            six_decimals("timestamptz"),
            six_decimals("time"),
        ],
        ..PLAIN_CONVERSION
    },
    DialectConversion {
        from: Dialect::Sqlserver,
        to: Dialect::Sqlite,
        types: &[
            SQLSERVER_TO_SQLITE_TYPES,
            SQLSERVER_BARE_TEXT_TYPES,
            SQLSERVER_VARIABLE_TEXT_TYPES,
            SQLSERVER_FIXED_TEXT_TYPES,
            SQLSERVER_TO_SQLITE_OWN_TYPES,
            &nearest_of_each(SQLSERVER_BYTES_NAMES, "blob"),
        ],
        default_functions: &[&from_sqlserver_defaults(
            "CURRENT_TIMESTAMP",
            "CURRENT_TIMESTAMP",
            SQLITE_RANDOM_HEX,
        )],
        drops_unsigned: true,
        counts_only_integer_primary_key: true,
        values_become_checks: Some(SQLITE_VALUES_AS_CHECKS),
        ..PLAIN_CONVERSION
    },
];

/// Dialects with named enum types (`CREATE TYPE ... AS ENUM`); the others keep values on
/// columns.
pub const DIALECTS_WITH_NAMED_ENUMS: &[Dialect] = &[Dialect::Postgresql];

/// How a diagram converts from one dialect to the other, when this core knows.
pub fn find_dialect_conversion(from: Dialect, to: Dialect) -> Option<&'static DialectConversion> {
    DIALECT_CONVERSIONS
        .iter()
        .find(|conversion| conversion.from == from && conversion.to == to)
}

impl DialectConversion {
    /// The default expression this conversion rewrites the given lower-case text to, on a column
    /// whose new type has this name.
    pub fn rewritten_default(
        &self,
        lower_case_text: &str,
        new_type_name: Option<&str>,
    ) -> Option<&'static str> {
        let functions_of_type = self
            .default_functions_by_type
            .iter()
            .filter(|(type_name, _)| Some(*type_name) == new_type_name)
            .map(|(_, functions)| functions);
        functions_of_type
            .chain(self.default_functions)
            .copied()
            .flatten()
            .find(|(written, _)| *written == lower_case_text)
            .map(|(_, rewritten)| *rewritten)
    }
}
