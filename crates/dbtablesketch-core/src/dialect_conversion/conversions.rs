//! The dialect conversion registry (DB-14.1; `dialect-conversions.ts` in the TypeScript core):
//! for each pair of dialects, the other dialect's nearest type for a type name and the default
//! functions that are written differently. The lists follow the design preview's, so both
//! editors convert alike. A type with no entry is kept as it is. A new pair is a new entry in
//! `DIALECT_CONVERSIONS`, never a growing `match`.

use crate::model::Dialect;

/// One type's nearest type in the other dialect (`TypeMapping`). `from_params` narrows the entry
/// to one exact parameter list (`tinyint(1)`); `to_params` replaces the column's parameters,
/// which are kept otherwise (`timestamp(6)` becomes `datetime(6)`). `is_exact` says the new type
/// holds every value of the old one with the same meaning; the others are reported (DB-14.2).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TypeMapping {
    /// The type name converted from, lower case.
    pub from: &'static str,
    /// The only parameters this entry converts, when given.
    pub from_params: Option<&'static [f64]>,
    /// The type name converted to.
    pub to: &'static str,
    /// The parameters the converted type gets, when given.
    pub to_params: Option<&'static [f64]>,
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
    pub default_functions: &'static [(&'static str, &'static str)],
    /// Whether both dialects write integer display widths (`tinyint(1)`), so they are kept.
    pub keeps_display_widths: bool,
    /// Whether the other dialect has no unsigned numbers, so a column loses `unsigned`.
    pub drops_unsigned: bool,
    /// Whether only an `integer` that is its table's whole primary key counts by itself there.
    pub counts_only_integer_primary_key: bool,
    /// Whether a column with values becomes `text` with a check of them, and an array `text`.
    pub values_become_checks: bool,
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
        to_params: Some(to_params),
        ..nearest(from, to)
    }
}

/// Every name mapped to the same nearest type, without parameters.
const fn nearest_of_each<const COUNT: usize>(
    type_names: [&'static str; COUNT],
    to: &'static str,
) -> [TypeMapping; COUNT] {
    let mut mappings = [nearest_with_params("", to, &[]); COUNT];
    let mut position = 0;
    while position < COUNT {
        mappings[position].from = type_names[position];
        position += 1;
    }
    mappings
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
    from_params: Some(&[1.0]),
    to: "boolean",
    to_params: Some(&[]),
    is_exact: false,
};

const MYSQL_TO_POSTGRESQL_TYPES: &[TypeMapping] = &[
    TypeMapping {
        from: "char",
        from_params: Some(&[36.0]),
        to: "uuid",
        to_params: Some(&[]),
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
        "enum",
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
        to_params: Some(&[]),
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
    from_params: Some(&[1.0]),
    ..exact("tinyint", "tinyint")
}];

/// An entry for a type written without parameters, which gets the given ones.
const fn nearest_when_bare(
    from: &'static str,
    to: &'static str,
    to_params: &'static [f64],
) -> TypeMapping {
    TypeMapping {
        from_params: Some(&[]),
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
    keeps_display_widths: false,
    drops_unsigned: false,
    counts_only_integer_primary_key: false,
    values_become_checks: false,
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
    default_functions: TO_SQLITE_DEFAULTS,
    drops_unsigned: true,
    counts_only_integer_primary_key: true,
    values_become_checks: true,
    ..PLAIN_CONVERSION
};

/// What SQLite to MySQL and to MariaDB share.
const SQLITE_TO_MYSQL: DialectConversion = DialectConversion {
    types: &[
        SQLITE_TO_MYSQL_BOOLEAN,
        SQLITE_INTEGER_TYPES,
        SQLITE_TO_MYSQL_TYPES,
    ],
    default_functions: SQLITE_TO_MYSQL_DEFAULTS,
    // SQLite takes any type name, so a `tinyint(1)` from MySQL is still written that way.
    keeps_display_widths: true,
    ..PLAIN_CONVERSION
};

/// Every supported pair.
pub static DIALECT_CONVERSIONS: &[DialectConversion] = &[
    DialectConversion {
        from: Dialect::Postgresql,
        to: Dialect::Mysql,
        types: &[POSTGRESQL_TO_MYSQL_TYPES],
        default_functions: POSTGRESQL_TO_MYSQL_DEFAULTS,
        ..PLAIN_CONVERSION
    },
    DialectConversion {
        from: Dialect::Postgresql,
        to: Dialect::Mariadb,
        types: &[POSTGRESQL_TO_MARIADB_OWN_TYPES, POSTGRESQL_TO_MYSQL_TYPES],
        default_functions: POSTGRESQL_TO_MARIADB_DEFAULTS,
        ..PLAIN_CONVERSION
    },
    DialectConversion {
        from: Dialect::Mysql,
        to: Dialect::Postgresql,
        types: &[MYSQL_TO_POSTGRESQL_TYPES],
        default_functions: MYSQL_TO_POSTGRESQL_DEFAULTS,
        ..PLAIN_CONVERSION
    },
    DialectConversion {
        from: Dialect::Mariadb,
        to: Dialect::Postgresql,
        types: &[MARIADB_TO_POSTGRESQL_OWN_TYPES, MYSQL_TO_POSTGRESQL_TYPES],
        default_functions: MARIADB_TO_POSTGRESQL_DEFAULTS,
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
        default_functions: SQLITE_TO_POSTGRESQL_DEFAULTS,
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
    /// The default expression this conversion rewrites the given lower-case text to.
    pub fn rewritten_default(&self, lower_case_text: &str) -> Option<&'static str> {
        self.default_functions
            .iter()
            .find(|(written, _)| *written == lower_case_text)
            .map(|(_, rewritten)| *rewritten)
    }
}
