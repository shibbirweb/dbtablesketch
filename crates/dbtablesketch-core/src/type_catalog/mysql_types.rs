//! MySQL 8 column types (06-data-model.md, Type catalog; `mysql-types.ts` in the TypeScript
//! core). Integer types take `unsigned` and `auto_increment` (CO-06.1, CO-08.1), decimal and
//! float types take `unsigned` only (CO-08.1); `enum` and `set` keep their values on the column
//! (CO-09, CO-10). MariaDB reads the same list. The types beyond the design preview's list are
//! search only.

use super::catalog_type::{
    CatalogType as Type, TypeAttribute, TypeFamily as Family, TypeParam, length,
    precision_and_scale, required_length,
};

const COUNTING: &[TypeAttribute] = &[TypeAttribute::Unsigned, TypeAttribute::AutoIncrement];
const UNSIGNED_ONLY: &[TypeAttribute] = &[TypeAttribute::Unsigned];
const VALUES: &[TypeAttribute] = &[TypeAttribute::Values];

const DECIMAL_PARAMS: [TypeParam; 2] = precision_and_scale(10.0, 2.0);
const ONE_LENGTH: [TypeParam; 1] = [length(1.0)];
const REQUIRED_255_LENGTH: [TypeParam; 1] = [required_length(255.0)];
const VECTOR_LENGTH: [TypeParam; 1] = [length(2048.0)];

/// MySQL's types, in the picker's order.
pub static MYSQL_TYPES: &[Type] = &[
    Type::new("tinyint", Family::Integer, "1-byte integer")
        .aliases(&["int1"])
        .supports(COUNTING),
    Type::new("smallint", Family::Integer, "2-byte integer")
        .aliases(&["int2"])
        .supports(COUNTING),
    Type::new("mediumint", Family::Integer, "3-byte integer")
        .aliases(&["int3", "middleint"])
        .supports(COUNTING),
    Type::new("int", Family::Integer, "4-byte integer")
        .aliases(&["integer", "int4"])
        .supports(COUNTING),
    Type::new("bigint", Family::Integer, "8-byte integer")
        .aliases(&["int8"])
        .supports(COUNTING),
    Type::new("decimal", Family::Decimal, "exact number with fixed digits")
        .aliases(&["numeric", "dec", "fixed"])
        .params(&DECIMAL_PARAMS)
        .supports(UNSIGNED_ONLY),
    Type::new("float", Family::Float, "4-byte floating point")
        .aliases(&["float4"])
        .supports(UNSIGNED_ONLY),
    Type::new("double", Family::Float, "8-byte floating point")
        .aliases(&["double precision", "real", "float8"])
        .supports(UNSIGNED_ONLY),
    Type::new("bit", Family::Integer, "bit field").params(&ONE_LENGTH),
    Type::new(
        "boolean",
        Family::Boolean,
        "true or false, stored as tinyint(1)",
    )
    .aliases(&["bool"]),
    Type::new("varchar", Family::String, "variable length, with a limit")
        .aliases(&[
            "character varying",
            "nvarchar",
            "national varchar",
            "nchar varchar",
        ])
        .params(&REQUIRED_255_LENGTH),
    Type::new("char", Family::String, "fixed length, padded")
        .aliases(&["character", "nchar", "national char"])
        .params(&ONE_LENGTH),
    Type::new("tinytext", Family::Text, "text up to 255 bytes"),
    Type::new("text", Family::Text, "text up to 64 KB"),
    Type::new("mediumtext", Family::Text, "text up to 16 MB").aliases(&["long varchar"]),
    Type::new("longtext", Family::Text, "text up to 4 GB"),
    Type::new("binary", Family::Binary, "fixed length bytes").params(&ONE_LENGTH),
    Type::new(
        "varbinary",
        Family::Binary,
        "variable length bytes, with a limit",
    )
    .params(&REQUIRED_255_LENGTH),
    Type::search_only("tinyblob", Family::Binary, "bytes up to 255"),
    Type::new("blob", Family::Binary, "bytes up to 64 KB"),
    Type::search_only("mediumblob", Family::Binary, "bytes up to 16 MB")
        .aliases(&["long varbinary"]),
    Type::search_only("longblob", Family::Binary, "bytes up to 4 GB"),
    Type::new("enum", Family::Enum, "one value from a list").supports(VALUES),
    Type::new("set", Family::Set, "any values from a list").supports(VALUES),
    Type::new("date", Family::DateTime, "calendar date"),
    Type::new("datetime", Family::DateTime, "date and time"),
    Type::new(
        "timestamp",
        Family::DateTime,
        "date and time, stored as UTC",
    ),
    Type::new("time", Family::DateTime, "time of day"),
    Type::new("year", Family::DateTime, "year"),
    Type::new("json", Family::Json, "JSON document"),
    Type::search_only("geometry", Family::Spatial, "any shape"),
    Type::search_only("point", Family::Spatial, "a point"),
    Type::search_only("linestring", Family::Spatial, "a line"),
    Type::search_only("polygon", Family::Spatial, "a polygon"),
    Type::search_only("multipoint", Family::Spatial, "a collection of points"),
    Type::search_only("multilinestring", Family::Spatial, "a collection of lines"),
    Type::search_only("multipolygon", Family::Spatial, "a collection of polygons"),
    Type::search_only(
        "geometrycollection",
        Family::Spatial,
        "a collection of any shapes",
    )
    .aliases(&["geomcollection"]),
    Type::search_only(
        "vector",
        Family::Other,
        "list of 4-byte floats, for embeddings (MySQL 9)",
    )
    .params(&VECTOR_LENGTH),
];

/// Functions a MySQL default value may call, lowercase and without parentheses: a default naming
/// one is an expression (CO-05.1).
pub static MYSQL_FUNCTIONS: &[&str] = &[
    "current_timestamp",
    "now",
    "current_date",
    "curdate",
    "current_time",
    "curtime",
    "localtime",
    "localtimestamp",
    "utc_timestamp",
    "uuid",
];
