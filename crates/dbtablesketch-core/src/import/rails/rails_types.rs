//! The column types of a Rails `schema.rb` in each dialect's types (IM-10.3; `rails-types.ts` in
//! the TypeScript core), through one table: a row per Rails type and a column per dialect. What
//! Rails has itself is what it makes on that database (`NATIVE_DATABASE_TYPES` and `type_to_sql`
//! of its 8.1 adapters, in `activerecord/lib/active_record/connection_adapters/`); the rest is the
//! nearest type, which the import log names.

use crate::model::Dialect;

/// Which options pick the size of a type, as `type_to_sql` reads them.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TypeSize {
    /// None: Rails, or the database, has one size.
    None,
    /// `limit:` in parentheses.
    Length,
    /// `precision:` from 0 to 6 in parentheses.
    Precision,
    /// `precision:` and `scale:` in parentheses.
    PrecisionAndScale,
    /// `limit:` in bytes picks another integer type.
    IntegerBytes,
    /// `limit:` in bits picks between the two float types.
    FloatBits,
    /// `limit:` in bytes or `size:` picks MySQL's `tiny`, `medium` or `long` one.
    TextBytes,
    /// As `TextBytes`, and up to 4,095 bytes a `varbinary`.
    BinaryBytes,
}

/// What a Rails type is in one dialect.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RailsTypeInDialect {
    name: &'static str,
    size: TypeSize,
    /// The parameters without an option for them.
    params: &'static [f64],
    /// Whether it stands in for a type the database lacks.
    pub is_nearest: bool,
    pub counts_up: bool,
    pub is_unsigned: bool,
}

/// A Rails type in every dialect.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RailsTypeRow {
    postgresql: RailsTypeInDialect,
    mysql: RailsTypeInDialect,
    mariadb: RailsTypeInDialect,
    sqlite: RailsTypeInDialect,
}

impl RailsTypeRow {
    /// SQL Server, which IM-10 leaves out, reads PostgreSQL's.
    pub fn in_dialect(&self, dialect: Dialect) -> &RailsTypeInDialect {
        match dialect {
            Dialect::Postgresql | Dialect::Sqlserver => &self.postgresql,
            Dialect::Mysql => &self.mysql,
            Dialect::Mariadb => &self.mariadb,
            Dialect::Sqlite => &self.sqlite,
        }
    }
}

const fn own(name: &'static str, size: TypeSize, params: &'static [f64]) -> RailsTypeInDialect {
    RailsTypeInDialect {
        name,
        size,
        params,
        is_nearest: false,
        counts_up: false,
        is_unsigned: false,
    }
}

const fn nearest(name: &'static str, size: TypeSize, params: &'static [f64]) -> RailsTypeInDialect {
    RailsTypeInDialect {
        is_nearest: true,
        ..own(name, size, params)
    }
}

const fn counting(rails_type: RailsTypeInDialect) -> RailsTypeInDialect {
    RailsTypeInDialect {
        counts_up: true,
        ..rails_type
    }
}

const fn unsigned(rails_type: RailsTypeInDialect) -> RailsTypeInDialect {
    RailsTypeInDialect {
        is_unsigned: true,
        ..rails_type
    }
}

const fn row_with_mariadb(
    postgresql: RailsTypeInDialect,
    mysql: RailsTypeInDialect,
    sqlite: RailsTypeInDialect,
    mariadb: RailsTypeInDialect,
) -> RailsTypeRow {
    RailsTypeRow {
        postgresql,
        mysql,
        mariadb,
        sqlite,
    }
}

/// A row whose MariaDB type is MySQL's, as Rails has one adapter for both.
const fn row(
    postgresql: RailsTypeInDialect,
    mysql: RailsTypeInDialect,
    sqlite: RailsTypeInDialect,
) -> RailsTypeRow {
    row_with_mariadb(postgresql, mysql, sqlite, mysql)
}

/// A type of PostgreSQL that the others keep as text.
const fn as_text(name: &'static str, size: TypeSize, length: &'static [f64]) -> RailsTypeRow {
    row(
        own(name, size, &[]),
        nearest("varchar", TypeSize::None, length),
        TEXT,
    )
}

const TEXT: RailsTypeInDialect = nearest("text", TypeSize::None, &[]);
const VARCHAR: RailsTypeInDialect = nearest("varchar", TypeSize::None, &[255.0]);
/// Rails writes 6 where a `datetime` has no `precision:`.
const DATETIME: RailsTypeInDialect = own("datetime", TypeSize::Precision, &[6.0]);
const DECIMAL: RailsTypeInDialect = own("decimal", TypeSize::PrecisionAndScale, &[]);
const BINARY: RailsTypeRow = row(
    own("bytea", TypeSize::None, &[]),
    own("blob", TypeSize::BinaryBytes, &[]),
    own("blob", TypeSize::Length, &[]),
);

/// The table, by the name of the Rails type.
static RAILS_TYPES: [(&str, RailsTypeRow); 57] = [
    // The key `create_table` makes. SQLite counts only an `integer` key by itself.
    (
        "primary_key",
        row(
            counting(own("bigint", TypeSize::None, &[])),
            counting(own("bigint", TypeSize::None, &[])),
            counting(own("integer", TypeSize::None, &[])),
        ),
    ),
    // PostgreSQL's is `character varying` without a length (D8).
    (
        "string",
        row(
            own("varchar", TypeSize::Length, &[]),
            own("varchar", TypeSize::Length, &[255.0]),
            own("varchar", TypeSize::Length, &[]),
        ),
    ),
    (
        "text",
        row(
            own("text", TypeSize::None, &[]),
            own("text", TypeSize::TextBytes, &[]),
            own("text", TypeSize::Length, &[]),
        ),
    ),
    (
        "integer",
        row(
            own("integer", TypeSize::IntegerBytes, &[]),
            own("int", TypeSize::IntegerBytes, &[]),
            own("integer", TypeSize::Length, &[]),
        ),
    ),
    (
        "bigint",
        row(
            own("bigint", TypeSize::None, &[]),
            own("bigint", TypeSize::None, &[]),
            own("bigint", TypeSize::None, &[]),
        ),
    ),
    // The databases read `float(24)` and less as their small type, more as their large one.
    (
        "float",
        row(
            own("double precision", TypeSize::FloatBits, &[]),
            own("float", TypeSize::FloatBits, &[]),
            own("float", TypeSize::Length, &[]),
        ),
    ),
    ("decimal", row(DECIMAL, DECIMAL, DECIMAL)),
    ("numeric", row(DECIMAL, DECIMAL, DECIMAL)),
    (
        "boolean",
        row(
            own("boolean", TypeSize::None, &[]),
            own("boolean", TypeSize::None, &[]),
            own("boolean", TypeSize::None, &[]),
        ),
    ),
    (
        "date",
        row(
            own("date", TypeSize::None, &[]),
            own("date", TypeSize::None, &[]),
            own("date", TypeSize::None, &[]),
        ),
    ),
    (
        "datetime",
        row(
            own("timestamp", TypeSize::Precision, &[6.0]),
            DATETIME,
            DATETIME,
        ),
    ),
    (
        "timestamp",
        row(
            own("timestamp", TypeSize::Precision, &[]),
            own("timestamp", TypeSize::Precision, &[]),
            DATETIME,
        ),
    ),
    // Rails writes no precision for it.
    (
        "timestamptz",
        row(
            own("timestamptz", TypeSize::None, &[]),
            nearest("datetime", TypeSize::Precision, &[]),
            nearest("datetime", TypeSize::None, &[]),
        ),
    ),
    (
        "time",
        row(
            own("time", TypeSize::Precision, &[]),
            own("time", TypeSize::Precision, &[]),
            own("time", TypeSize::Precision, &[]),
        ),
    ),
    ("binary", BINARY),
    (
        "json",
        row(
            own("json", TypeSize::None, &[]),
            own("json", TypeSize::None, &[]),
            own("json", TypeSize::None, &[]),
        ),
    ),
    (
        "jsonb",
        row(
            own("jsonb", TypeSize::None, &[]),
            nearest("json", TypeSize::None, &[]),
            nearest("json", TypeSize::None, &[]),
        ),
    ),
    (
        "uuid",
        row_with_mariadb(
            own("uuid", TypeSize::None, &[]),
            nearest("char", TypeSize::None, &[36.0]),
            TEXT,
            own("uuid", TypeSize::None, &[]),
        ),
    ),
    // PostgreSQL's own (`postgresql/schema_definitions.rb`); `enum` is read with its `enum_type:`.
    (
        "serial",
        row(
            counting(own("integer", TypeSize::None, &[])),
            counting(nearest("int", TypeSize::None, &[])),
            nearest("integer", TypeSize::None, &[]),
        ),
    ),
    (
        "bigserial",
        row(
            counting(own("bigint", TypeSize::None, &[])),
            counting(nearest("bigint", TypeSize::None, &[])),
            nearest("bigint", TypeSize::None, &[]),
        ),
    ),
    (
        "inet",
        row_with_mariadb(
            own("inet", TypeSize::None, &[]),
            nearest("varchar", TypeSize::None, &[45.0]),
            TEXT,
            nearest("inet6", TypeSize::None, &[]),
        ),
    ),
    ("cidr", as_text("cidr", TypeSize::None, &[45.0])),
    ("macaddr", as_text("macaddr", TypeSize::None, &[17.0])),
    (
        "hstore",
        row(
            own("hstore", TypeSize::None, &[]),
            nearest("json", TypeSize::None, &[]),
            nearest("json", TypeSize::None, &[]),
        ),
    ),
    (
        "citext",
        row(own("citext", TypeSize::None, &[]), VARCHAR, TEXT),
    ),
    (
        "ltree",
        row(own("ltree", TypeSize::None, &[]), VARCHAR, TEXT),
    ),
    (
        "interval",
        as_text("interval", TypeSize::Precision, &[64.0]),
    ),
    ("daterange", as_text("daterange", TypeSize::None, &[255.0])),
    ("numrange", as_text("numrange", TypeSize::None, &[255.0])),
    ("tsrange", as_text("tsrange", TypeSize::None, &[255.0])),
    ("tstzrange", as_text("tstzrange", TypeSize::None, &[255.0])),
    ("int4range", as_text("int4range", TypeSize::None, &[255.0])),
    ("int8range", as_text("int8range", TypeSize::None, &[255.0])),
    (
        "tsvector",
        row(own("tsvector", TypeSize::None, &[]), TEXT, TEXT),
    ),
    ("xml", row(own("xml", TypeSize::None, &[]), TEXT, TEXT)),
    (
        "bit",
        row(
            own("bit", TypeSize::Length, &[]),
            own("bit", TypeSize::Length, &[]),
            TEXT,
        ),
    ),
    (
        "bit_varying",
        row(own("varbit", TypeSize::Length, &[]), VARCHAR, TEXT),
    ),
    (
        "money",
        row(
            own("money", TypeSize::None, &[]),
            nearest("decimal", TypeSize::None, &[19.0, 2.0]),
            nearest("numeric", TypeSize::None, &[]),
        ),
    ),
    (
        "oid",
        row(
            own("oid", TypeSize::None, &[]),
            unsigned(nearest("int", TypeSize::None, &[])),
            nearest("integer", TypeSize::None, &[]),
        ),
    ),
    (
        "point",
        row(
            own("point", TypeSize::None, &[]),
            own("point", TypeSize::None, &[]),
            TEXT,
        ),
    ),
    (
        "line",
        row(
            own("line", TypeSize::None, &[]),
            nearest("linestring", TypeSize::None, &[]),
            TEXT,
        ),
    ),
    (
        "lseg",
        row(
            own("lseg", TypeSize::None, &[]),
            nearest("linestring", TypeSize::None, &[]),
            TEXT,
        ),
    ),
    (
        "path",
        row(
            own("path", TypeSize::None, &[]),
            nearest("linestring", TypeSize::None, &[]),
            TEXT,
        ),
    ),
    (
        "box",
        row(
            own("box", TypeSize::None, &[]),
            nearest("polygon", TypeSize::None, &[]),
            TEXT,
        ),
    ),
    (
        "polygon",
        row(
            own("polygon", TypeSize::None, &[]),
            own("polygon", TypeSize::None, &[]),
            TEXT,
        ),
    ),
    (
        "circle",
        row(
            own("circle", TypeSize::None, &[]),
            nearest("polygon", TypeSize::None, &[]),
            TEXT,
        ),
    ),
    // MySQL's own (`mysql/schema_definitions.rb`); elsewhere `blob` is another name of `binary`.
    (
        "blob",
        RailsTypeRow {
            mysql: own("blob", TypeSize::TextBytes, &[]),
            mariadb: own("blob", TypeSize::TextBytes, &[]),
            ..BINARY
        },
    ),
    (
        "tinyblob",
        row(
            nearest("bytea", TypeSize::None, &[]),
            own("tinyblob", TypeSize::None, &[]),
            nearest("blob", TypeSize::None, &[]),
        ),
    ),
    (
        "mediumblob",
        row(
            nearest("bytea", TypeSize::None, &[]),
            own("mediumblob", TypeSize::None, &[]),
            nearest("blob", TypeSize::None, &[]),
        ),
    ),
    (
        "longblob",
        row(
            nearest("bytea", TypeSize::None, &[]),
            own("longblob", TypeSize::None, &[]),
            nearest("blob", TypeSize::None, &[]),
        ),
    ),
    (
        "tinytext",
        row(TEXT, own("tinytext", TypeSize::None, &[]), TEXT),
    ),
    (
        "mediumtext",
        row(TEXT, own("mediumtext", TypeSize::None, &[]), TEXT),
    ),
    (
        "longtext",
        row(TEXT, own("longtext", TypeSize::None, &[]), TEXT),
    ),
    (
        "unsigned_integer",
        row(
            nearest("integer", TypeSize::IntegerBytes, &[]),
            unsigned(own("int", TypeSize::IntegerBytes, &[])),
            nearest("integer", TypeSize::None, &[]),
        ),
    ),
    (
        "unsigned_bigint",
        row(
            nearest("bigint", TypeSize::None, &[]),
            unsigned(own("bigint", TypeSize::None, &[])),
            nearest("bigint", TypeSize::None, &[]),
        ),
    ),
    // Rails had methods for these two up to 8.0, so older files have them.
    (
        "unsigned_float",
        row(
            nearest("double precision", TypeSize::FloatBits, &[]),
            unsigned(own("float", TypeSize::FloatBits, &[])),
            nearest("float", TypeSize::None, &[]),
        ),
    ),
    (
        "unsigned_decimal",
        row(
            nearest("decimal", TypeSize::PrecisionAndScale, &[]),
            unsigned(DECIMAL),
            nearest("decimal", TypeSize::PrecisionAndScale, &[]),
        ),
    ),
];

/// Whether only PostgreSQL has the Rails type: MySQL and SQLite get the nearest one for it.
pub fn is_postgresql_type(type_name: &str) -> bool {
    rails_type(type_name).is_some_and(|row| {
        !row.postgresql.is_nearest && row.mysql.is_nearest && row.sqlite.is_nearest
    })
}

/// The row of a Rails type.
pub fn rails_type(type_name: &str) -> Option<&'static RailsTypeRow> {
    RAILS_TYPES
        .iter()
        .find(|(name, _)| *name == type_name)
        .map(|(_, row)| row)
}

/// What holds an `array: true` column where there are no arrays, which only PostgreSQL has.
pub const ARRAY_STAND_IN: &str = "json";

/// A `precision:` as written.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum WrittenPrecision {
    /// `nil`: none, where leaving the option out means Rails' own.
    Nil,
    /// A number.
    Digits(f64),
}

/// The size options of a column.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SizeOptions<'pairs> {
    pub limit: Option<f64>,
    pub precision: Option<WrittenPrecision>,
    pub scale: Option<f64>,
    pub size: Option<&'pairs str>,
}

/// A type with its size.
#[derive(Debug, Clone, PartialEq)]
pub struct SizedType {
    pub name: String,
    pub params: Vec<f64>,
    /// The option with a value Rails refuses for the type, such as `limit: 9` of an integer.
    pub refused: Option<&'static str>,
}

/// The integer type of each number of bytes from 1 (`integer_to_sql`); more are `bigint`.
const MYSQL_INTEGERS: [&str; 4] = ["tinyint", "smallint", "mediumint", "int"];
const POSTGRESQL_INTEGERS: [&str; 4] = ["smallint", "smallint", "integer", "integer"];
/// The small and the large float type; the small one holds 24 bits.
const MYSQL_FLOATS: [&str; 2] = ["float", "double"];
const POSTGRESQL_FLOATS: [&str; 2] = ["real", "double precision"];
const SIZE_WORDS: [&str; 3] = ["tiny", "medium", "long"];

/// MySQL's word for a limit in bytes (`limit_to_size`): empty for the plain type.
fn size_word_of(limit: f64) -> Option<&'static str> {
    [
        (255.0, "tiny"),
        (65_535.0, ""),
        (16_777_215.0, "medium"),
        (4_294_967_295.0, "long"),
    ]
    .into_iter()
    .find(|(largest, _)| limit <= *largest)
    .map(|(_, word)| word)
}

impl RailsTypeInDialect {
    /// The type with the size its options ask for.
    pub fn sized(&self, options: &SizeOptions<'_>, dialect: Dialect) -> SizedType {
        let is_mysql = matches!(dialect, Dialect::Mysql | Dialect::Mariadb);
        match self.size {
            TypeSize::None => self.plain(None),
            TypeSize::Length => match options.limit {
                Some(limit) => self.with_params(vec![limit]),
                None => self.plain(None),
            },
            TypeSize::Precision => match options.precision {
                None => self.plain(None),
                Some(WrittenPrecision::Nil) => self.with_params(Vec::new()),
                Some(WrittenPrecision::Digits(digits)) if digits <= 6.0 => {
                    self.with_params(vec![digits])
                }
                Some(WrittenPrecision::Digits(_)) => self.plain(Some("precision")),
            },
            TypeSize::PrecisionAndScale => match (options.precision, options.scale) {
                (Some(WrittenPrecision::Digits(digits)), Some(scale)) => {
                    self.with_params(vec![digits, scale])
                }
                (Some(WrittenPrecision::Digits(digits)), None) => self.with_params(vec![digits]),
                (_, scale) => self.plain(scale.map(|_| "scale")),
            },
            TypeSize::IntegerBytes => self.integer_of_bytes(options.limit, is_mysql),
            TypeSize::FloatBits => {
                let floats = if is_mysql {
                    MYSQL_FLOATS
                } else {
                    POSTGRESQL_FLOATS
                };
                match options.limit {
                    None => self.plain(None),
                    Some(limit) if limit <= 24.0 => self.named(floats[0]),
                    Some(limit) if limit <= 53.0 => self.named(floats[1]),
                    Some(_) => self.plain(Some("limit")),
                }
            }
            TypeSize::TextBytes => self.text_of_bytes(options),
            TypeSize::BinaryBytes => match options.limit {
                Some(limit) if limit <= 4095.0 => SizedType {
                    name: "varbinary".to_string(),
                    params: vec![limit],
                    refused: None,
                },
                _ => self.text_of_bytes(options),
            },
        }
    }

    /// The type as the table has it, and the option that could not size it.
    fn plain(&self, refused: Option<&'static str>) -> SizedType {
        SizedType {
            name: self.name.to_string(),
            params: self.params.to_vec(),
            refused,
        }
    }

    fn with_params(&self, params: Vec<f64>) -> SizedType {
        SizedType {
            params,
            ..self.plain(None)
        }
    }

    fn named(&self, name: &str) -> SizedType {
        SizedType {
            name: name.to_string(),
            ..self.plain(None)
        }
    }

    fn integer_of_bytes(&self, limit: Option<f64>, is_mysql: bool) -> SizedType {
        let Some(limit) = limit else {
            return self.plain(None);
        };
        if !(1.0..=8.0).contains(&limit) {
            return self.plain(Some("limit"));
        }
        let integers = if is_mysql {
            MYSQL_INTEGERS
        } else {
            POSTGRESQL_INTEGERS
        };
        self.named(integers.get(limit as usize - 1).unwrap_or(&"bigint"))
    }

    fn text_of_bytes(&self, options: &SizeOptions<'_>) -> SizedType {
        if let Some(size) = options.size {
            return if SIZE_WORDS.contains(&size) {
                self.named(&format!("{size}{}", self.name))
            } else {
                self.plain(Some("size"))
            };
        }
        let Some(limit) = options.limit else {
            return self.plain(None);
        };
        match size_word_of(limit) {
            Some(word) => self.named(&format!("{word}{}", self.name)),
            None => self.plain(Some("limit")),
        }
    }
}
