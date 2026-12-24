//! The Blueprint method of each column type (EX-03.2; `laravel-column-types.ts`), one list per
//! dialect. A method is listed only when Laravel 13 makes the same type of it, on SQLite one of the
//! same affinity; every other type is written with `rawColumn`. A new dialect is a new entry in
//! [`LARAVEL_DIALECTS`].

use super::php_text::{php_text, php_text_list};
use crate::export::sql::{
    MariaDbDialect, MySqlDialect, PostgreSqlDialect, SqlColumnContext, SqlDialect,
    SqlServerDialect, SqliteDialect, missing_schema_statements,
};
use crate::file_format::javascript_number_text;
use crate::model::{Column, ColumnType, Dialect, Schema, TypeParameter};
use crate::type_catalog::{
    SqliteAffinity, find_catalog_type, normalized_type_name, sqlite_affinity,
};

/// A type as the dialect keeps it: an array may be `json`, an enum `text`.
#[derive(Debug, Clone, PartialEq)]
pub struct KeptType<'column> {
    /// The type's name.
    pub name: &'column str,
    /// The type's params.
    pub params: &'column [TypeParameter],
    /// The values of an enum or a set.
    pub values: Option<Vec<&'column str>>,
}

impl KeptType<'_> {
    fn plain(name: &'static str) -> Self {
        Self {
            name,
            params: &[],
            values: None,
        }
    }
}

/// How a method's arguments after the column's name come from the type.
#[derive(Debug, Clone, Copy)]
pub enum MethodArguments {
    /// These arguments, for a type without params.
    Always(&'static [&'static str]),
    /// None: an integer's display width says nothing about its values, so it is left out.
    AnyParams,
    /// One length of 1 or more, since Laravel reads 0 as none.
    Length {
        /// The length of a type without one.
        fallback: Option<&'static str>,
        /// The arguments after the length.
        after: &'static [&'static str],
    },
    /// A length that may be missing.
    OptionalLength,
    /// `decimal`'s digits, with the arguments of a type that names none.
    Digits(Option<&'static [&'static str]>),
    /// The digits of a second, from 0 to 6, with the arguments of a type that names none.
    SecondDigits(&'static [&'static str]),
    /// The same from 1 to 7: SQL Server keeps up to 7 digits, and Laravel writes no digits at all
    /// for 0, which means 7 there.
    SqlServerSecondDigits(&'static [&'static str]),
    /// A list of values.
    Values,
    /// `geometry(Point, 4326)`: a shape and the number of its coordinate system, 0 for none.
    Shape,
}

fn whole_number(param: &TypeParameter) -> Option<f64> {
    match param {
        TypeParameter::Number(number) if number.fract() == 0.0 => Some(*number),
        _ => None,
    }
}

fn owned(arguments: &[&str]) -> Vec<String> {
    arguments
        .iter()
        .map(|argument| (*argument).to_owned())
        .collect()
}

impl MethodArguments {
    /// The arguments after the column's name, or `None` when the method cannot make the type.
    pub fn written(self, kept: &KeptType<'_>) -> Option<Vec<String>> {
        match (self, kept.params) {
            (Self::AnyParams, _) => Some(Vec::new()),
            (
                Self::Always(arguments)
                | Self::SecondDigits(arguments)
                | Self::SqlServerSecondDigits(arguments),
                [],
            ) => Some(owned(arguments)),
            (Self::OptionalLength | Self::Shape, []) => Some(Vec::new()),
            (Self::Digits(arguments), []) => arguments.map(owned),
            (Self::Length { fallback, after }, []) => {
                fallback.map(|length| owned(&[&[length], after].concat()))
            }
            (Self::Length { .. } | Self::OptionalLength, [param]) => {
                let length = whole_number(param).filter(|length| *length >= 1.0)?;
                let mut arguments = vec![javascript_number_text(length)];
                if let Self::Length { after, .. } = self {
                    arguments.extend(owned(after));
                }
                Some(arguments)
            }
            (Self::Digits(_), [precision, scale @ ..]) if scale.len() <= 1 => {
                let scale = scale.first().map_or(Some(0.0), whole_number)?;
                Some(vec![
                    javascript_number_text(whole_number(precision)?),
                    javascript_number_text(scale),
                ])
            }
            (Self::SecondDigits(_), [param]) => whole_number(param)
                .filter(|precision| (0.0..=6.0).contains(precision))
                .map(|precision| vec![javascript_number_text(precision)]),
            (Self::SqlServerSecondDigits(_), [param]) => whole_number(param)
                .filter(|precision| (1.0..=7.0).contains(precision))
                .map(|precision| vec![javascript_number_text(precision)]),
            // Laravel writes the values into the SQL as they are, so one that needs escaping
            // cannot pass.
            (Self::Values, _) => kept
                .values
                .as_ref()
                .filter(|values| {
                    !values
                        .iter()
                        .any(|value| needs_mysql_escape(value) || value.contains('\''))
                })
                .map(|values| vec![php_text_list(values)]),
            (Self::Shape, [TypeParameter::Text(kind), system @ ..]) if system.len() <= 1 => {
                let system = system.first().map_or(Some(0.0), whole_number)?;
                Some(vec![php_text(kind), javascript_number_text(system)])
            }
            _ => None,
        }
    }
}

/// Whether MySQL reads a character of the text as an escape, or its client refuses it.
fn needs_mysql_escape(text: &str) -> bool {
    text.contains(['\\', '\0', '\u{1a}'])
}

/// The Blueprint method of one catalog type.
#[derive(Debug, Clone, Copy)]
pub struct TypeMethod {
    /// The catalog's name of the type.
    pub type_name: &'static str,
    /// The method's name.
    pub method: &'static str,
    /// Its arguments after the column's name.
    pub arguments: MethodArguments,
    /// The method of a counting key of this type, for an integer type.
    pub increments: Option<&'static str>,
    /// A type that always counts (PostgreSQL's `serial`).
    pub is_serial: bool,
    /// Takes `useCurrent()` for `CURRENT_TIMESTAMP`.
    pub takes_current_time: bool,
}

const fn type_method(
    type_name: &'static str,
    method: &'static str,
    arguments: MethodArguments,
) -> TypeMethod {
    TypeMethod {
        type_name,
        method,
        arguments,
        increments: None,
        is_serial: false,
        takes_current_time: false,
    }
}

/// A type without params, made by a method without arguments.
const fn plain_method(type_name: &'static str, method: &'static str) -> TypeMethod {
    type_method(type_name, method, MethodArguments::Always(&[]))
}

const fn integer_method(
    type_name: &'static str,
    method: &'static str,
    increments: &'static str,
) -> TypeMethod {
    TypeMethod {
        increments: Some(increments),
        ..type_method(type_name, method, MethodArguments::AnyParams)
    }
}

const fn serial_method(
    type_name: &'static str,
    method: &'static str,
    increments: &'static str,
) -> TypeMethod {
    TypeMethod {
        increments: Some(increments),
        is_serial: true,
        ..plain_method(type_name, method)
    }
}

const fn moment_method(
    type_name: &'static str,
    method: &'static str,
    arguments: MethodArguments,
) -> TypeMethod {
    TypeMethod {
        takes_current_time: true,
        ..type_method(type_name, method, arguments)
    }
}

const fn length(fallback: Option<&'static str>) -> MethodArguments {
    MethodArguments::Length {
        fallback,
        after: &[],
    }
}

const fn shape_method(type_name: &'static str, shape: &'static [&'static str]) -> TypeMethod {
    type_method(type_name, "geometry", MethodArguments::Always(shape))
}

/// The methods of MySQL, and of MariaDB but for its own types.
const MYSQL_METHODS: &[TypeMethod] = &[
    integer_method("tinyint", "tinyInteger", "tinyIncrements"),
    integer_method("smallint", "smallInteger", "smallIncrements"),
    integer_method("mediumint", "mediumInteger", "mediumIncrements"),
    integer_method("int", "integer", "increments"),
    integer_method("bigint", "bigInteger", "bigIncrements"),
    type_method(
        "decimal",
        "decimal",
        MethodArguments::Digits(Some(&["10", "0"])),
    ),
    type_method("float", "float", MethodArguments::Always(&["24"])),
    plain_method("double", "double"),
    plain_method("boolean", "boolean"),
    type_method("varchar", "string", length(Some("255"))),
    type_method("char", "char", length(Some("1"))),
    plain_method("tinytext", "tinyText"),
    plain_method("text", "text"),
    plain_method("mediumtext", "mediumText"),
    plain_method("longtext", "longText"),
    type_method(
        "binary",
        "binary",
        MethodArguments::Length {
            fallback: Some("1"),
            after: &["true"],
        },
    ),
    type_method("varbinary", "binary", length(Some("255"))),
    plain_method("blob", "binary"),
    type_method("enum", "enum", MethodArguments::Values),
    type_method("set", "set", MethodArguments::Values),
    plain_method("date", "date"),
    moment_method("datetime", "dateTime", MethodArguments::SecondDigits(&[])),
    moment_method("timestamp", "timestamp", MethodArguments::SecondDigits(&[])),
    type_method("time", "time", MethodArguments::SecondDigits(&[])),
    plain_method("year", "year"),
    plain_method("json", "json"),
    shape_method("geometry", &[]),
    shape_method("point", &["'point'"]),
    shape_method("linestring", &["'linestring'"]),
    shape_method("polygon", &["'polygon'"]),
    shape_method("multipoint", &["'multipoint'"]),
    shape_method("multilinestring", &["'multilinestring'"]),
    shape_method("multipolygon", &["'multipolygon'"]),
    shape_method("geometrycollection", &["'geometrycollection'"]),
    type_method("vector", "vector", MethodArguments::OptionalLength),
];

/// The types only MariaDB has.
const MARIADB_METHODS: &[TypeMethod] = &[plain_method("uuid", "uuid")];

/// A time without a precision keeps 6 digits of a second in PostgreSQL, while Laravel's methods
/// write 0 when they are given none, so the 6 is written.
const POSTGRESQL_SECOND_DIGITS: MethodArguments = MethodArguments::SecondDigits(&["6"]);

const POSTGRESQL_METHODS: &[TypeMethod] = &[
    integer_method("smallint", "smallInteger", "smallIncrements"),
    integer_method("integer", "integer", "increments"),
    integer_method("bigint", "bigInteger", "bigIncrements"),
    serial_method("smallserial", "smallInteger", "smallIncrements"),
    serial_method("serial", "integer", "increments"),
    serial_method("bigserial", "bigInteger", "bigIncrements"),
    type_method("decimal", "decimal", MethodArguments::Digits(None)),
    type_method("real", "float", MethodArguments::Always(&["24"])),
    plain_method("double precision", "double"),
    type_method("varchar", "string", length(None)),
    type_method("char", "char", length(Some("1"))),
    plain_method("text", "text"),
    plain_method("date", "date"),
    type_method("time", "time", POSTGRESQL_SECOND_DIGITS),
    type_method("timetz", "timeTz", POSTGRESQL_SECOND_DIGITS),
    moment_method("timestamp", "timestamp", POSTGRESQL_SECOND_DIGITS),
    moment_method("timestamptz", "timestampTz", POSTGRESQL_SECOND_DIGITS),
    plain_method("boolean", "boolean"),
    plain_method("uuid", "uuid"),
    plain_method("json", "json"),
    plain_method("jsonb", "jsonb"),
    plain_method("bytea", "binary"),
    plain_method("inet", "ipAddress"),
    plain_method("macaddr", "macAddress"),
    plain_method("tsvector", "tsvector"),
    type_method("geometry", "geometry", MethodArguments::Shape),
    type_method("geography", "geography", MethodArguments::Shape),
    type_method("vector", "vector", MethodArguments::OptionalLength),
];

/// `boolean` is not here: its affinity is numeric, and that of Laravel's `tinyint(1)` is integer.
const SQLITE_METHODS: &[TypeMethod] = &[
    integer_method("integer", "integer", "increments"),
    integer_method("int", "integer", "increments"),
    integer_method("bigint", "bigInteger", "bigIncrements"),
    plain_method("real", "double"),
    plain_method("double", "double"),
    plain_method("float", "float"),
    plain_method("text", "text"),
    type_method("varchar", "string", MethodArguments::OptionalLength),
    plain_method("blob", "binary"),
    type_method("numeric", "decimal", MethodArguments::Digits(Some(&[]))),
    type_method("decimal", "decimal", MethodArguments::Digits(Some(&[]))),
    plain_method("date", "date"),
    moment_method("datetime", "dateTime", MethodArguments::Always(&[])),
];

const SQLSERVER_METHODS: &[TypeMethod] = &[
    integer_method("tinyint", "tinyInteger", "tinyIncrements"),
    integer_method("smallint", "smallInteger", "smallIncrements"),
    integer_method("int", "integer", "increments"),
    integer_method("bigint", "bigInteger", "bigIncrements"),
    type_method(
        "decimal",
        "decimal",
        MethodArguments::Digits(Some(&["18", "0"])),
    ),
    type_method("float", "float", MethodArguments::OptionalLength),
    type_method("real", "float", MethodArguments::Always(&["24"])),
    plain_method("bit", "boolean"),
    type_method("nvarchar", "string", length(Some("1"))),
    plain_method("nvarchar(max)", "text"),
    type_method("nchar", "char", length(Some("1"))),
    type_method(
        "binary",
        "binary",
        MethodArguments::Length {
            fallback: Some("1"),
            after: &["true"],
        },
    ),
    type_method("varbinary", "binary", length(Some("1"))),
    plain_method("varbinary(max)", "binary"),
    plain_method("date", "date"),
    type_method("time", "time", MethodArguments::SqlServerSecondDigits(&[])),
    moment_method("datetime", "dateTime", MethodArguments::Always(&[])),
    moment_method(
        "datetime2",
        "dateTime",
        MethodArguments::SqlServerSecondDigits(&["7"]),
    ),
    moment_method(
        "datetimeoffset",
        "dateTimeTz",
        MethodArguments::SqlServerSecondDigits(&[]),
    ),
    plain_method("uniqueidentifier", "uuid"),
    plain_method("geometry", "geometry"),
    plain_method("geography", "geography"),
];

/// The types a quoted number becomes a number in, as SQL Server reads `DEFAULT '1'`.
const SQLSERVER_NUMBERS: [&str; 8] = [
    "tinyint", "smallint", "int", "bigint", "decimal", "float", "real", "bit",
];

/// The length of an enum's text in SQL Server.
const SQLSERVER_ENUM_LENGTH: &[TypeParameter] = &[TypeParameter::Number(255.0)];

type KeptTypeOf =
    for<'column> fn(&'column Column, &SqlColumnContext<'column>) -> Option<KeptType<'column>>;

/// What differs between the dialects in a migration's columns.
#[derive(Clone, Copy)]
pub struct LaravelDialect {
    /// The diagram's dialect.
    pub dialect: Dialect,
    /// Its SQL.
    pub sql: &'static dyn SqlDialect,
    /// The lists with the methods of its types.
    pub methods: &'static [&'static [TypeMethod]],
    /// The type the dialect keeps for a column, or `None` when only its SQL can say it.
    pub kept_type: KeptTypeOf,
    /// Aliases, in lower case, that the catalog reads as a type which is not quite the same.
    pub is_another_type: fn(&str) -> bool,
    /// Integers and decimals may be unsigned.
    pub has_unsigned: bool,
    /// A table may have no columns (PostgreSQL).
    pub takes_tables_without_columns: bool,
    /// `CURRENT_TIMESTAMP` has to have the column's precision (MySQL).
    pub current_time_has_precision: bool,
    /// A counting column may be an identity, which need not be a key (PostgreSQL, SQL Server).
    pub has_identity: bool,
    /// Laravel's `primary()` writes the key's name, and a counting column is an `identity` by its
    /// type, which Laravel makes the key unless the table has a `primary()` (SQL Server).
    pub names_primary_keys: bool,
    /// Laravel puts a table's name into a text as it is when it drops the table (SQL Server).
    pub drops_by_name_in_text: bool,
    /// A column counts only when it is the whole key, whatever its integer type (SQLite).
    pub counts_only_as_key: bool,
    /// A text default that Laravel does not escape as the dialect needs, since it doubles only
    /// quotes.
    pub is_default_text_raw: fn(&str) -> bool,
    /// Types (by catalog name) that would keep Laravel's quoted numbers as text.
    pub is_default_number_raw: fn(&str) -> bool,
    /// The types of the columns `timestamps()` makes, each with its arguments.
    pub timestamps: &'static [(&'static str, &'static str)],
    /// The statements that make a schema which may be there already.
    pub schema_statements: fn(&Schema) -> Vec<String>,
    /// How Laravel makes an index of a method (`btree`, `gin`), given in lower case.
    pub index_method: fn(&str) -> LaravelIndexMethod<'_>,
}

/// The Blueprint method that makes an index, with its algorithm when it takes one.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LaravelIndexMethod<'method> {
    /// `index`, `fullText`, `spatialIndex` or [`SQL_METHOD`].
    pub method: &'static str,
    /// The method the database is told to use.
    pub algorithm: Option<&'method str>,
}

/// The method of an index that is neither a full text nor a spatial one.
pub const INDEX_METHOD: &str = "index";

/// The method of an index that only SQL makes at the right time.
pub const SQL_METHOD: &str = "sql";

fn mysql_index_method(method: &str) -> LaravelIndexMethod<'_> {
    let (method, algorithm) = match method {
        "fulltext" => ("fullText", None),
        "spatial" => ("spatialIndex", None),
        "btree" | "hash" => (INDEX_METHOD, Some(method)),
        _ => (INDEX_METHOD, None),
    };
    LaravelIndexMethod { method, algorithm }
}

fn postgresql_index_method(method: &str) -> LaravelIndexMethod<'_> {
    LaravelIndexMethod {
        method: INDEX_METHOD,
        algorithm: Some(method).filter(|method| !method.is_empty()),
    }
}

fn sqlite_index_method(_method: &str) -> LaravelIndexMethod<'_> {
    LaravelIndexMethod {
        method: INDEX_METHOD,
        algorithm: None,
    }
}

/// A spatial index needs the primary key, which Laravel may add after the indexes.
fn sqlserver_index_method(method: &str) -> LaravelIndexMethod<'_> {
    LaravelIndexMethod {
        method: if method == "spatial" {
            SQL_METHOD
        } else {
            INDEX_METHOD
        },
        algorithm: None,
    }
}

/// A type as it is written, or `None` for a named enum.
fn written_type(column: &Column) -> Option<KeptType<'_>> {
    match &column.column_type {
        ColumnType::NamedEnum { .. } => None,
        ColumnType::Named {
            name,
            params,
            values,
            ..
        } => Some(KeptType {
            name,
            params,
            values: values
                .as_ref()
                .map(|values| values.iter().map(String::as_str).collect()),
        }),
    }
}

fn array_dimensions(column: &Column) -> u32 {
    match &column.column_type {
        ColumnType::NamedEnum { array_dims, .. } | ColumnType::Named { array_dims, .. } => {
            *array_dims
        }
    }
}

fn has_values(column: &Column) -> bool {
    matches!(
        &column.column_type,
        ColumnType::NamedEnum { .. }
            | ColumnType::Named {
                values: Some(_),
                ..
            }
    )
}

fn mysql_kept_type<'column>(
    column: &'column Column,
    context: &SqlColumnContext<'column>,
) -> Option<KeptType<'column>> {
    if array_dimensions(column) > 0 {
        return Some(KeptType::plain("json"));
    }
    written_type(column).or_else(|| {
        let values = context.named_enum.map(|named_enum| {
            named_enum
                .values
                .iter()
                .map(|value| value.name.as_str())
                .collect()
        });
        Some(KeptType {
            name: "enum",
            params: &[],
            values: Some(values.unwrap_or_default()),
        })
    })
}

fn postgresql_kept_type<'column>(
    column: &'column Column,
    context: &SqlColumnContext<'column>,
) -> Option<KeptType<'column>> {
    if array_dimensions(column) > 0 {
        return None;
    }
    if has_values(column) {
        return context
            .enum_type_name
            .is_none()
            .then(|| KeptType::plain("text"));
    }
    written_type(column)
}

fn sqlite_kept_type<'column>(
    column: &'column Column,
    _context: &SqlColumnContext<'column>,
) -> Option<KeptType<'column>> {
    if array_dimensions(column) > 0 || has_values(column) {
        return Some(KeptType::plain("text"));
    }
    written_type(column)
}

/// The types the SQL export writes for enums, sets and arrays; `nvarchar(max)` and
/// `varbinary(max)` are types of their own here, since Laravel has other methods for them.
fn sqlserver_kept_type<'column>(
    column: &'column Column,
    _context: &SqlColumnContext<'column>,
) -> Option<KeptType<'column>> {
    let written = written_type(column);
    let is_named = |name: &str| {
        written
            .as_ref()
            .is_some_and(|written| written.name.eq_ignore_ascii_case(name))
    };
    if array_dimensions(column) > 0 || is_named("set") {
        return Some(KeptType::plain("nvarchar(max)"));
    }
    if has_values(column) || is_named("enum") {
        return Some(KeptType {
            name: "nvarchar",
            params: SQLSERVER_ENUM_LENGTH,
            values: None,
        });
    }
    let written = written?;
    if let [TypeParameter::Text(length)] = written.params
        && length.eq_ignore_ascii_case("max")
    {
        let name = normalized_type_name(written.name);
        match find_catalog_type(Dialect::Sqlserver, &name).map(|found| found.name) {
            Some("nvarchar") => return Some(KeptType::plain("nvarchar(max)")),
            Some("varbinary") => return Some(KeptType::plain("varbinary(max)")),
            _ => {}
        }
    }
    Some(written)
}

const MYSQL: LaravelDialect = LaravelDialect {
    dialect: Dialect::Mysql,
    sql: &MySqlDialect,
    methods: &[MYSQL_METHODS],
    kept_type: mysql_kept_type,
    // The national types have a character set of their own.
    is_another_type: |type_name| {
        ["nchar", "nvarchar", "national"]
            .iter()
            .any(|start| type_name.starts_with(start))
    },
    has_unsigned: true,
    takes_tables_without_columns: false,
    current_time_has_precision: true,
    has_identity: false,
    names_primary_keys: false,
    drops_by_name_in_text: false,
    counts_only_as_key: false,
    is_default_text_raw: needs_mysql_escape,
    is_default_number_raw: |type_name| type_name == "bit",
    timestamps: &[("timestamp", "")],
    schema_statements: |_| Vec::new(),
    index_method: mysql_index_method,
};

/// The dialects whose migrations can be written.
pub static LARAVEL_DIALECTS: &[LaravelDialect] = &[
    MYSQL,
    LaravelDialect {
        dialect: Dialect::Mariadb,
        sql: &MariaDbDialect,
        methods: &[MYSQL_METHODS, MARIADB_METHODS],
        ..MYSQL
    },
    LaravelDialect {
        dialect: Dialect::Postgresql,
        sql: &PostgreSqlDialect,
        methods: &[POSTGRESQL_METHODS],
        kept_type: postgresql_kept_type,
        // `bpchar` without a length has no limit, `char` has one of 1.
        is_another_type: |type_name| type_name == "bpchar",
        has_unsigned: false,
        takes_tables_without_columns: true,
        current_time_has_precision: false,
        has_identity: true,
        names_primary_keys: false,
        drops_by_name_in_text: false,
        counts_only_as_key: false,
        is_default_text_raw: |_| false,
        is_default_number_raw: |_| false,
        timestamps: &[("timestamp", "6")],
        schema_statements: |schema| vec![PostgreSqlDialect.create_schema(schema, false)],
        index_method: postgresql_index_method,
    },
    LaravelDialect {
        dialect: Dialect::Sqlite,
        sql: &SqliteDialect,
        methods: &[SQLITE_METHODS],
        kept_type: sqlite_kept_type,
        is_another_type: |_| false,
        has_unsigned: false,
        takes_tables_without_columns: false,
        current_time_has_precision: false,
        has_identity: false,
        names_primary_keys: false,
        drops_by_name_in_text: false,
        counts_only_as_key: true,
        is_default_text_raw: |_| false,
        is_default_number_raw: |type_name| sqlite_affinity(type_name) == SqliteAffinity::Blob,
        timestamps: &[("datetime", "")],
        schema_statements: |_| Vec::new(),
        index_method: sqlite_index_method,
    },
    LaravelDialect {
        dialect: Dialect::Sqlserver,
        sql: &SqlServerDialect,
        methods: &[SQLSERVER_METHODS],
        kept_type: sqlserver_kept_type,
        is_another_type: |_| false,
        has_unsigned: false,
        takes_tables_without_columns: false,
        current_time_has_precision: false,
        has_identity: true,
        names_primary_keys: true,
        drops_by_name_in_text: true,
        counts_only_as_key: false,
        // Laravel writes `'...'` without the `N` that keeps other letters than those of ASCII.
        is_default_text_raw: |text| !text.is_ascii(),
        is_default_number_raw: |type_name| !SQLSERVER_NUMBERS.contains(&type_name),
        timestamps: &[("datetime", ""), ("datetime2", "7")],
        schema_statements: missing_schema_statements,
        index_method: sqlserver_index_method,
    },
];

/// The Laravel dialect of a diagram's dialect, if its migrations can be written.
pub fn laravel_dialect_for(dialect: Dialect) -> Option<&'static LaravelDialect> {
    LARAVEL_DIALECTS
        .iter()
        .find(|candidate| candidate.dialect == dialect)
}

impl LaravelDialect {
    /// The method of a catalog type.
    pub fn method_of(&self, type_name: &str) -> Option<&'static TypeMethod> {
        self.methods
            .iter()
            .copied()
            .flatten()
            .find(|candidate| candidate.type_name == type_name)
    }

    /// The catalog's name of a type, by its name or an alias of the same type; else its own, in
    /// lower case.
    pub fn catalog_type_name(&self, type_name: &str) -> String {
        let normalized_name = normalized_type_name(type_name);
        if (self.is_another_type)(&normalized_name) {
            return normalized_name;
        }
        find_catalog_type(self.dialect, &normalized_name)
            .map_or(normalized_name, |found| found.name.to_owned())
    }
}
