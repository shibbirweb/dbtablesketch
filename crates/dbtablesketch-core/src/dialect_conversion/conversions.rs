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

const MYSQL_TO_POSTGRESQL_TYPES: &[TypeMapping] = &[
    TypeMapping {
        from: "char",
        from_params: Some(&[36.0]),
        to: "uuid",
        to_params: Some(&[]),
        is_exact: false,
    },
    TypeMapping {
        from: "tinyint",
        from_params: Some(&[1.0]),
        to: "boolean",
        to_params: Some(&[]),
        is_exact: false,
    },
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

/// Every supported pair.
pub static DIALECT_CONVERSIONS: &[DialectConversion] = &[
    DialectConversion {
        from: Dialect::Postgresql,
        to: Dialect::Mysql,
        types: &[POSTGRESQL_TO_MYSQL_TYPES],
        default_functions: POSTGRESQL_TO_MYSQL_DEFAULTS,
        keeps_display_widths: false,
    },
    DialectConversion {
        from: Dialect::Postgresql,
        to: Dialect::Mariadb,
        types: &[POSTGRESQL_TO_MARIADB_OWN_TYPES, POSTGRESQL_TO_MYSQL_TYPES],
        default_functions: POSTGRESQL_TO_MARIADB_DEFAULTS,
        keeps_display_widths: false,
    },
    DialectConversion {
        from: Dialect::Mysql,
        to: Dialect::Postgresql,
        types: &[MYSQL_TO_POSTGRESQL_TYPES],
        default_functions: MYSQL_TO_POSTGRESQL_DEFAULTS,
        keeps_display_widths: false,
    },
    DialectConversion {
        from: Dialect::Mariadb,
        to: Dialect::Postgresql,
        types: &[MARIADB_TO_POSTGRESQL_OWN_TYPES, MYSQL_TO_POSTGRESQL_TYPES],
        default_functions: MARIADB_TO_POSTGRESQL_DEFAULTS,
        keeps_display_widths: false,
    },
    DialectConversion {
        from: Dialect::Mysql,
        to: Dialect::Mariadb,
        types: &[MYSQL_TO_MARIADB_TYPES],
        default_functions: &[],
        keeps_display_widths: true,
    },
    DialectConversion {
        from: Dialect::Mariadb,
        to: Dialect::Mysql,
        types: &[MARIADB_TO_MYSQL_TYPES],
        default_functions: &[],
        keeps_display_widths: true,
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
