//! SQLite column types (DB-10.2; `sqlite-types.ts` in the TypeScript core): one type per storage
//! class, then the common names SQLite accepts. SQLite reads any type name by its affinity
//! (`sqlite_affinity.rs`), so every description ends with the affinity the name gives, and a name
//! that is not listed is not unknown (DB-10.3).

use super::catalog_type::{
    CatalogType as Type, TypeAttribute, TypeFamily as Family, TypeParam, length,
    precision_and_scale,
};

const NUMBER_PARAMS: [TypeParam; 2] = precision_and_scale(10.0, 2.0);
const LENGTH_255: [TypeParam; 1] = [length(255.0)];

/// SQLite's types, in the picker's order.
pub static SQLITE_TYPES: &[Type] = &[
    Type::new(
        "integer",
        Family::Integer,
        "whole number of up to 8 bytes, integer affinity",
    )
    .supports(&[TypeAttribute::AutoIncrement]),
    Type::new(
        "real",
        Family::Float,
        "8-byte floating point, real affinity",
    ),
    Type::new("text", Family::Text, "text of any length, text affinity"),
    Type::new(
        "blob",
        Family::Binary,
        "bytes, stored as given, blob affinity",
    ),
    Type::new(
        "numeric",
        Family::Decimal,
        "whole or fractional number, numeric affinity",
    )
    .params(&NUMBER_PARAMS),
    Type::new(
        "int",
        Family::Integer,
        "whole number of up to 8 bytes, integer affinity",
    ),
    Type::new(
        "bigint",
        Family::Integer,
        "whole number of up to 8 bytes, integer affinity",
    ),
    Type::new(
        "varchar",
        Family::String,
        "text, the limit is not enforced, text affinity",
    )
    .params(&LENGTH_255),
    Type::new(
        "boolean",
        Family::Boolean,
        "true or false, stored as 1 or 0, numeric affinity",
    )
    .aliases(&["bool"]),
    Type::new("date", Family::DateTime, "calendar date, numeric affinity"),
    Type::new(
        "datetime",
        Family::DateTime,
        "date and time, numeric affinity",
    ),
    Type::new(
        "decimal",
        Family::Decimal,
        "number, the digits are not enforced, numeric affinity",
    )
    .params(&NUMBER_PARAMS),
    Type::new(
        "double",
        Family::Float,
        "8-byte floating point, real affinity",
    )
    .aliases(&["double precision"]),
    Type::new(
        "float",
        Family::Float,
        "8-byte floating point, real affinity",
    ),
];

/// Functions a SQLite default value may call, lowercase and without parentheses: a default naming
/// one is an expression (CO-05.1).
pub static SQLITE_FUNCTIONS: &[&str] = &[
    "current_timestamp",
    "current_date",
    "current_time",
    "datetime",
    "date",
    "time",
    "unixepoch",
    "random",
    "randomblob",
    "hex",
    "lower",
];
