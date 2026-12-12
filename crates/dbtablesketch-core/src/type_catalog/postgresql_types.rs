//! PostgreSQL column types (06-data-model.md, Type catalog; `postgresql-types.ts` in the
//! TypeScript core). Integer types take `auto_increment`, exported as an identity column
//! (CO-06.2); every type but the serials takes array brackets (CO-11.1). The types after the
//! design preview's list are search only: the other built-in types and PostGIS `geometry` and
//! `geography` (DB-07.1).

use super::catalog_type::{
    CatalogType as Type, NO_DEFAULT_LENGTH, TypeAttribute, TypeFamily as Family, TypeParam, length,
    precision_and_scale,
};

const COUNTING: &[TypeAttribute] = &[TypeAttribute::AutoIncrement, TypeAttribute::Array];
const ARRAY: &[TypeAttribute] = &[TypeAttribute::Array];
const VALUES_AND_ARRAY: &[TypeAttribute] = &[TypeAttribute::Values, TypeAttribute::Array];

const DECIMAL_PARAMS: [TypeParam; 2] = precision_and_scale(10.0, 2.0);
const ONE_LENGTH: [TypeParam; 1] = [length(1.0)];
const VARCHAR_LENGTH: [TypeParam; 1] = [length(255.0)];
const UNLIMITED_LENGTH: [TypeParam; 1] = [NO_DEFAULT_LENGTH];

/// PostgreSQL's types, in the picker's order.
pub static POSTGRESQL_TYPES: &[Type] = &[
    Type::new("smallint", Family::Integer, "2-byte integer")
        .aliases(&["int2"])
        .supports(COUNTING),
    Type::new("integer", Family::Integer, "4-byte integer")
        .aliases(&["int", "int4"])
        .supports(COUNTING),
    Type::new("bigint", Family::Integer, "8-byte integer")
        .aliases(&["int8"])
        .supports(COUNTING),
    Type::new("decimal", Family::Decimal, "exact number with fixed digits")
        .aliases(&["numeric"])
        .params(&DECIMAL_PARAMS)
        .supports(ARRAY),
    Type::new("real", Family::Float, "4-byte floating point")
        .aliases(&["float4"])
        .supports(ARRAY),
    Type::new("double precision", Family::Float, "8-byte floating point")
        .aliases(&["float8", "double", "float"])
        .supports(ARRAY),
    Type::new("smallserial", Family::Integer, "auto 2-byte integer").aliases(&["serial2"]),
    Type::new("serial", Family::Integer, "auto 4-byte integer").aliases(&["serial4"]),
    Type::new("bigserial", Family::Integer, "auto 8-byte integer").aliases(&["serial8"]),
    Type::new("money", Family::Decimal, "currency amount").supports(ARRAY),
    Type::new("varchar", Family::String, "variable length, with a limit")
        .aliases(&["character varying"])
        .params(&VARCHAR_LENGTH)
        .supports(ARRAY),
    Type::new("char", Family::String, "fixed length, padded")
        .aliases(&["character", "bpchar"])
        .params(&ONE_LENGTH)
        .supports(ARRAY),
    Type::new("text", Family::Text, "variable length, no limit").supports(ARRAY),
    Type::new("date", Family::DateTime, "calendar date").supports(ARRAY),
    Type::new("time", Family::DateTime, "time of day")
        .aliases(&["time without time zone"])
        .supports(ARRAY),
    Type::new("timetz", Family::DateTime, "time of day with time zone")
        .aliases(&["time with time zone"])
        .supports(ARRAY),
    Type::new("timestamp", Family::DateTime, "date and time")
        .aliases(&["timestamp without time zone"])
        .supports(ARRAY),
    Type::new(
        "timestamptz",
        Family::DateTime,
        "date and time with time zone",
    )
    .aliases(&["timestamp with time zone"])
    .supports(ARRAY),
    Type::new("interval", Family::DateTime, "time span").supports(ARRAY),
    Type::new("boolean", Family::Boolean, "true or false")
        .aliases(&["bool"])
        .supports(ARRAY),
    Type::new("uuid", Family::Uuid, "universally unique id").supports(ARRAY),
    Type::new("jsonb", Family::Json, "binary JSON, indexable").supports(ARRAY),
    Type::new("json", Family::Json, "JSON text").supports(ARRAY),
    Type::new("bytea", Family::Binary, "binary data").supports(ARRAY),
    Type::new("inet", Family::Network, "IP address").supports(ARRAY),
    Type::new("cidr", Family::Network, "IP network").supports(ARRAY),
    Type::new("macaddr", Family::Network, "MAC address").supports(ARRAY),
    Type::new("xml", Family::Other, "XML document").supports(ARRAY),
    Type::new("tsvector", Family::Other, "full-text search document").supports(ARRAY),
    Type::new("point", Family::Spatial, "a point on a plane").supports(ARRAY),
    Type::search_only("bit", Family::Binary, "fixed length bit string")
        .params(&ONE_LENGTH)
        .supports(ARRAY),
    Type::search_only("varbit", Family::Binary, "variable length bit string")
        .aliases(&["bit varying"])
        .params(&UNLIMITED_LENGTH)
        .supports(ARRAY),
    Type::search_only("line", Family::Spatial, "an infinite line on a plane").supports(ARRAY),
    Type::search_only("lseg", Family::Spatial, "a line segment on a plane").supports(ARRAY),
    Type::search_only("box", Family::Spatial, "a rectangular box on a plane").supports(ARRAY),
    Type::search_only("path", Family::Spatial, "a geometric path on a plane").supports(ARRAY),
    Type::search_only(
        "polygon",
        Family::Spatial,
        "a closed geometric path on a plane",
    )
    .supports(ARRAY),
    Type::search_only("circle", Family::Spatial, "a circle on a plane").supports(ARRAY),
    Type::search_only("geometry", Family::Spatial, "PostGIS shape on a plane").supports(ARRAY),
    Type::search_only("geography", Family::Spatial, "PostGIS shape on the earth").supports(ARRAY),
    Type::search_only("macaddr8", Family::Network, "MAC address, EUI-64 format").supports(ARRAY),
    Type::search_only("tsquery", Family::Other, "full-text search query").supports(ARRAY),
    Type::search_only("jsonpath", Family::Other, "SQL/JSON path expression").supports(ARRAY),
    Type::search_only("pg_lsn", Family::Other, "log sequence number").supports(ARRAY),
    Type::search_only("pg_snapshot", Family::Other, "transaction id snapshot").supports(ARRAY),
    Type::search_only(
        "txid_snapshot",
        Family::Other,
        "transaction id snapshot, deprecated",
    )
    .supports(ARRAY),
    Type::search_only("int4range", Family::Other, "range of integer").supports(ARRAY),
    Type::search_only("int8range", Family::Other, "range of bigint").supports(ARRAY),
    Type::search_only("numrange", Family::Other, "range of numeric").supports(ARRAY),
    Type::search_only("tsrange", Family::Other, "range of timestamp").supports(ARRAY),
    Type::search_only("tstzrange", Family::Other, "range of timestamptz").supports(ARRAY),
    Type::search_only("daterange", Family::Other, "range of date").supports(ARRAY),
    Type::search_only("int4multirange", Family::Other, "list of integer ranges").supports(ARRAY),
    Type::search_only("int8multirange", Family::Other, "list of bigint ranges").supports(ARRAY),
    Type::search_only("nummultirange", Family::Other, "list of numeric ranges").supports(ARRAY),
    Type::search_only("tsmultirange", Family::Other, "list of timestamp ranges").supports(ARRAY),
    Type::search_only(
        "tstzmultirange",
        Family::Other,
        "list of timestamptz ranges",
    )
    .supports(ARRAY),
    Type::search_only("datemultirange", Family::Other, "list of date ranges").supports(ARRAY),
    // Last, as the design preview lists it: the picker's Enums group follows it (CO-09.5).
    Type::new(
        "enum",
        Family::Enum,
        "a new named list of values, shared by the columns that pick it",
    )
    .supports(VALUES_AND_ARRAY),
];

/// Functions a PostgreSQL default value may call, lowercase and without parentheses: a default
/// naming one is an expression (CO-05.1).
pub static POSTGRESQL_FUNCTIONS: &[&str] = &[
    "now",
    "current_timestamp",
    "current_date",
    "current_time",
    "localtime",
    "localtimestamp",
    "clock_timestamp",
    "statement_timestamp",
    "transaction_timestamp",
    "gen_random_uuid",
    "uuid_generate_v4",
    "uuid_generate_v1",
    "nextval",
];
