//! SQL Server column types (DB-15.2; `sqlserver-types.ts` in the TypeScript core), from Microsoft's
//! Data types (Transact-SQL) and the page of each type
//! (<https://learn.microsoft.com/en-us/sql/t-sql/data-types/data-types-transact-sql>, read
//! 2026-12-23). The types that take `auto_increment` and `identity` are those that can be an
//! identity column, which has both; `decimal` can when its scale is 0. `cursor` and `table` are types of variables, not of columns,
//! so they are not here. The older types and those few columns use are search only.

use super::catalog_type::{
    CatalogType as Type, NO_DEFAULT_PRECISION, TypeAttribute, TypeFamily as Family, TypeParam,
    length, length_or_max, precision_and_scale, required_length,
};

const COUNTING: &[TypeAttribute] = &[TypeAttribute::AutoIncrement, TypeAttribute::Identity];

const DECIMAL_PARAMS: [TypeParam; 2] = precision_and_scale(10.0, 2.0);
const OPTIONAL_PRECISION: [TypeParam; 1] = [NO_DEFAULT_PRECISION];
const LENGTH_255_OR_MAX: [TypeParam; 1] = [length_or_max(255.0)];
const ONE_LENGTH: [TypeParam; 1] = [length(1.0)];
const VECTOR_LENGTH: [TypeParam; 1] = [required_length(1998.0)];

/// SQL Server's types, in the picker's order.
pub static SQLSERVER_TYPES: &[Type] = &[
    Type::new("tinyint", Family::Integer, "1-byte integer, 0 to 255").supports(COUNTING),
    Type::new("smallint", Family::Integer, "2-byte integer").supports(COUNTING),
    Type::new("int", Family::Integer, "4-byte integer")
        .aliases(&["integer"])
        .supports(COUNTING),
    Type::new("bigint", Family::Integer, "8-byte integer").supports(COUNTING),
    Type::new("decimal", Family::Decimal, "exact number with fixed digits")
        .aliases(&["numeric", "dec"])
        .params(&DECIMAL_PARAMS)
        .supports(COUNTING),
    Type::new("bit", Family::Boolean, "true or false, stored as 1 or 0"),
    Type::new(
        "money",
        Family::Decimal,
        "currency amount, 8 bytes, 4 decimals",
    ),
    Type::new(
        "smallmoney",
        Family::Decimal,
        "currency amount, 4 bytes, 4 decimals",
    ),
    Type::new(
        "float",
        Family::Float,
        "8-byte floating point, 4-byte up to float(24)",
    )
    .aliases(&["double precision"])
    .params(&OPTIONAL_PRECISION),
    Type::new("real", Family::Float, "4-byte floating point"),
    Type::new(
        "nvarchar",
        Family::String,
        "Unicode text, variable length, with a limit or max",
    )
    .aliases(&["national character varying", "national char varying"])
    .params(&LENGTH_255_OR_MAX),
    Type::new(
        "varchar",
        Family::String,
        "text, variable length, with a limit or max",
    )
    .aliases(&["character varying", "char varying"])
    .params(&LENGTH_255_OR_MAX),
    Type::new(
        "nchar",
        Family::String,
        "Unicode text, fixed length, padded",
    )
    .aliases(&["national character", "national char"])
    .params(&ONE_LENGTH),
    Type::new("char", Family::String, "text, fixed length, padded")
        .aliases(&["character"])
        .params(&ONE_LENGTH),
    Type::new("date", Family::DateTime, "calendar date"),
    Type::new("time", Family::DateTime, "time of day").params(&OPTIONAL_PRECISION),
    Type::new(
        "datetime2",
        Family::DateTime,
        "date and time, to 100 nanoseconds",
    )
    .params(&OPTIONAL_PRECISION),
    Type::new(
        "datetimeoffset",
        Family::DateTime,
        "date and time with a time zone offset",
    )
    .params(&OPTIONAL_PRECISION),
    Type::new(
        "datetime",
        Family::DateTime,
        "date and time, to 3 milliseconds",
    ),
    Type::new(
        "smalldatetime",
        Family::DateTime,
        "date and time, to the minute",
    ),
    Type::new("uniqueidentifier", Family::Uuid, "16-byte GUID"),
    Type::new(
        "varbinary",
        Family::Binary,
        "variable length bytes, with a limit or max",
    )
    .aliases(&["binary varying"])
    .params(&LENGTH_255_OR_MAX),
    Type::new("binary", Family::Binary, "fixed length bytes").params(&ONE_LENGTH),
    Type::new("xml", Family::Other, "XML document"),
    Type::search_only(
        "text",
        Family::Text,
        "long text, will be removed by Microsoft, use varchar(max)",
    ),
    Type::search_only(
        "ntext",
        Family::Text,
        "long Unicode text, will be removed by Microsoft, use nvarchar(max)",
    )
    .aliases(&["national text"]),
    Type::search_only(
        "image",
        Family::Binary,
        "long bytes, will be removed by Microsoft, use varbinary(max)",
    ),
    Type::search_only(
        "rowversion",
        Family::Binary,
        "a counter that changes with each write to the row, not a time",
    )
    .aliases(&["timestamp"]),
    Type::search_only(
        "sql_variant",
        Family::Other,
        "a value of almost any other type",
    ),
    Type::search_only("hierarchyid", Family::Other, "a position in a tree"),
    Type::search_only("geometry", Family::Spatial, "shapes on a flat plane"),
    Type::search_only("geography", Family::Spatial, "shapes on the round earth"),
    Type::search_only("json", Family::Json, "JSON document (SQL Server 2025)"),
    Type::search_only(
        "vector",
        Family::Other,
        "list of floats, for embeddings (SQL Server 2025)",
    )
    .params(&VECTOR_LENGTH),
];

/// Functions a SQL Server default value may call, lowercase and without parentheses: a default
/// naming one is an expression (CO-05.1).
pub static SQLSERVER_FUNCTIONS: &[&str] = &[
    "getdate",
    "getutcdate",
    "sysdatetime",
    "sysutcdatetime",
    "sysdatetimeoffset",
    "current_timestamp",
    "newid",
    "newsequentialid",
    "suser_sname",
];
