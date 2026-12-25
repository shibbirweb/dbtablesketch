//! The Knex schema builder method of each column type (EX-05.3), one list per dialect, and what else
//! Knex does otherwise in each. A method is listed only when Knex 3.1 and 3.3 make the same type of
//! it, on SQLite one of the same affinity; every other type is written with `specificType`. A new
//! dialect is a new entry in [`KNEX_DIALECTS`].

use crate::export::laravel::column_types::{LaravelDialect, MethodArguments, laravel_dialect_for};
use crate::model::Dialect;

/// The Knex method of one catalog type.
#[derive(Debug, Clone, Copy)]
pub struct KnexMethod {
    /// The catalog's name of the type.
    pub type_name: &'static str,
    /// The method's name, `None` for a type that has only the one of a counting key.
    pub method: Option<&'static str>,
    /// Its arguments after the column's name.
    pub arguments: MethodArguments,
    /// The arguments are the `precision` in an object, after these other options.
    pub precision_options: Option<&'static str>,
    /// The method of a counting key of this type.
    pub increments: Option<&'static str>,
}

const fn knex_method(
    type_name: &'static str,
    method: &'static str,
    arguments: MethodArguments,
) -> KnexMethod {
    KnexMethod {
        type_name,
        method: Some(method),
        arguments,
        precision_options: None,
        increments: None,
    }
}

/// A type without params, made by a method with these arguments.
const fn plain_method(
    type_name: &'static str,
    method: &'static str,
    arguments: &'static [&'static str],
) -> KnexMethod {
    knex_method(type_name, method, MethodArguments::Always(arguments))
}

const fn integer_method(
    type_name: &'static str,
    method: &'static str,
    increments: Option<&'static str>,
) -> KnexMethod {
    KnexMethod {
        increments,
        ..knex_method(type_name, method, MethodArguments::AnyParams)
    }
}

/// A type that always counts (PostgreSQL's `serial`), which only a key has a method for.
const fn serial_method(type_name: &'static str, increments: &'static str) -> KnexMethod {
    KnexMethod {
        method: None,
        increments: Some(increments),
        ..plain_method(type_name, "", &[])
    }
}

const fn moment_method(
    type_name: &'static str,
    method: &'static str,
    options: &'static str,
) -> KnexMethod {
    KnexMethod {
        precision_options: Some(options),
        ..knex_method(type_name, method, MethodArguments::SecondDigits(&[]))
    }
}

const fn length_method(
    type_name: &'static str,
    method: &'static str,
    fallback: Option<&'static str>,
) -> KnexMethod {
    knex_method(
        type_name,
        method,
        MethodArguments::Length {
            fallback,
            after: &[],
        },
    )
}

/// Knex writes `float(8, 2)` for a `float`, and has nothing for `char`, so they are not here.
const MYSQL_METHODS: &[KnexMethod] = &[
    integer_method("tinyint", "tinyint", None),
    integer_method("smallint", "smallint", None),
    integer_method("mediumint", "mediumint", None),
    integer_method("int", "integer", Some("increments")),
    integer_method("bigint", "bigInteger", Some("bigIncrements")),
    knex_method(
        "decimal",
        "decimal",
        MethodArguments::Digits(Some(&["10", "0"])),
    ),
    plain_method("double", "double", &[]),
    plain_method("boolean", "boolean", &[]),
    length_method("varchar", "string", Some("255")),
    plain_method("text", "text", &[]),
    plain_method("mediumtext", "text", &["'mediumtext'"]),
    plain_method("longtext", "text", &["'longtext'"]),
    length_method("varbinary", "binary", Some("255")),
    plain_method("blob", "binary", &[]),
    knex_method("enum", "enu", MethodArguments::Values),
    plain_method("date", "date", &[]),
    moment_method("datetime", "dateTime", ""),
    moment_method("timestamp", "timestamp", ""),
    plain_method("time", "time", &[]),
    plain_method("json", "json", &[]),
    plain_method("geometry", "geometry", &[]),
    plain_method("point", "point", &[]),
];

const POSTGRESQL_METHODS: &[KnexMethod] = &[
    integer_method("smallint", "smallint", None),
    integer_method("integer", "integer", Some("increments")),
    integer_method("bigint", "bigInteger", Some("bigIncrements")),
    serial_method("serial", "increments"),
    serial_method("bigserial", "bigIncrements"),
    knex_method(
        "decimal",
        "decimal",
        MethodArguments::Digits(Some(&["null"])),
    ),
    plain_method("real", "float", &[]),
    plain_method("double precision", "double", &[]),
    length_method("varchar", "string", None),
    plain_method("text", "text", &[]),
    plain_method("date", "date", &[]),
    plain_method("time", "time", &[]),
    moment_method("timestamp", "timestamp", "useTz: false"),
    moment_method("timestamptz", "timestamp", "useTz: true"),
    plain_method("boolean", "boolean", &[]),
    plain_method("uuid", "uuid", &[]),
    plain_method("json", "json", &[]),
    plain_method("jsonb", "jsonb", &[]),
    plain_method("bytea", "binary", &[]),
    plain_method("geometry", "geometry", &[]),
    plain_method("geography", "geography", &[]),
];

/// Knex writes `float` for a `decimal`, which has another affinity, so it is not here.
const SQLITE_METHODS: &[KnexMethod] = &[
    integer_method("integer", "integer", Some("increments")),
    integer_method("int", "integer", Some("increments")),
    integer_method("bigint", "bigInteger", Some("increments")),
    plain_method("real", "float", &[]),
    plain_method("float", "float", &[]),
    plain_method("double", "double", &[]),
    plain_method("text", "text", &[]),
    length_method("varchar", "string", None),
    plain_method("blob", "binary", &[]),
    plain_method("boolean", "boolean", &[]),
    plain_method("date", "date", &[]),
    plain_method("datetime", "dateTime", &[]),
];

const SQLSERVER_METHODS: &[KnexMethod] = &[
    integer_method("tinyint", "tinyint", None),
    integer_method("smallint", "smallint", None),
    integer_method("int", "integer", Some("increments")),
    integer_method("bigint", "bigInteger", Some("bigIncrements")),
    knex_method(
        "decimal",
        "decimal",
        MethodArguments::Digits(Some(&["18", "0"])),
    ),
    plain_method("float", "float", &[]),
    plain_method("bit", "boolean", &[]),
    length_method("nvarchar", "string", Some("1")),
    plain_method("nvarchar(max)", "text", &[]),
    length_method("varbinary", "binary", Some("1")),
    plain_method("varbinary(max)", "binary", &[]),
    plain_method("date", "date", &[]),
    plain_method("time", "time", &[]),
    plain_method("datetime2", "dateTime", &[]),
    plain_method("datetimeoffset", "timestamp", &["{ useTz: true }"]),
    plain_method("uniqueidentifier", "uuid", &[]),
    plain_method("geometry", "geometry", &[]),
    plain_method("geography", "geography", &[]),
];

/// What Knex does with a `?` in the SQL it sends, wherever it stands, also in quotes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum QuestionMarks {
    /// It stays.
    Kept,
    /// It becomes the place of a value, unless a `\` stands before it, which goes.
    BecomePlaces,
    /// The same, and with an odd number of `\` before it all of them go (PostgreSQL).
    BecomePlacesAndLoseBackslashes,
}

/// How the third argument of `index()` names a method.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum IndexMethodArgument {
    /// `{ storageEngineIndexType: 'hash' }`.
    Option,
    /// `'gin'`.
    Text,
}

/// What differs between the dialects in Knex.
#[derive(Clone, Copy)]
pub struct KnexDialect {
    /// The diagram's dialect.
    pub dialect: Dialect,
    /// The methods of its types.
    pub methods: &'static [KnexMethod],
    /// What happens to a `?`.
    pub question_marks: QuestionMarks,
    /// `text()` leaves its default out (MySQL).
    pub drops_text_defaults: bool,
    /// A default text that Knex does not quote as the dialect needs.
    pub is_default_text_raw: fn(&str) -> bool,
    /// A name, in one piece for Knex elsewhere, that it changes in this dialect.
    pub changes_name: fn(&str) -> bool,
    /// Table comments that Knex does not quote as the dialect needs.
    pub is_table_comment_raw: fn(&str) -> bool,
    /// Column comments that Knex does not quote as the dialect needs, where a statement of its own
    /// can write them.
    pub is_column_comment_raw: fn(&str) -> bool,
    /// Column comments are read with `\` as an escape, which Knex leaves alone (MySQL).
    pub escapes_column_comments: bool,
    /// `unique()` makes an index of the rows without nulls, which no foreign key can name, unless
    /// it is told to make a constraint (SQL Server).
    pub has_filtered_unique_keys: bool,
    /// `unique()` takes `this.raw()` for what is more than a column.
    pub takes_raw_unique_parts: bool,
    /// How an index names its method.
    pub index_method_argument: IndexMethodArgument,
}

const MYSQL: KnexDialect = KnexDialect {
    dialect: Dialect::Mysql,
    methods: MYSQL_METHODS,
    question_marks: QuestionMarks::Kept,
    drops_text_defaults: true,
    is_default_text_raw: |_| false,
    changes_name: |_| false,
    is_table_comment_raw: |comment| comment.contains(['\'', '\\']),
    is_column_comment_raw: |_| false,
    escapes_column_comments: true,
    has_filtered_unique_keys: false,
    takes_raw_unique_parts: true,
    index_method_argument: IndexMethodArgument::Option,
};

/// Whether Knex reads `[1]` in the name as the place in an array.
fn has_array_place(name: &str) -> bool {
    name.split('[').skip(1).any(|after| {
        after.split_once(']').is_some_and(|(place, _)| {
            !place.is_empty() && place.bytes().all(|byte| byte.is_ascii_digit())
        })
    })
}

/// The dialects whose migrations can be written.
pub static KNEX_DIALECTS: &[KnexDialect] = &[
    MYSQL,
    KnexDialect {
        dialect: Dialect::Mariadb,
        ..MYSQL
    },
    KnexDialect {
        dialect: Dialect::Postgresql,
        methods: POSTGRESQL_METHODS,
        question_marks: QuestionMarks::BecomePlacesAndLoseBackslashes,
        drops_text_defaults: false,
        is_default_text_raw: |text| text.contains('?'),
        changes_name: |name| name.contains('?') || has_array_place(name),
        is_table_comment_raw: |comment| comment.contains(['\'', '?']),
        // Knex takes two quotes in a row for one that is escaped.
        is_column_comment_raw: |comment| comment.contains('?') || comment.contains("''"),
        escapes_column_comments: false,
        has_filtered_unique_keys: false,
        takes_raw_unique_parts: false,
        index_method_argument: IndexMethodArgument::Text,
    },
    KnexDialect {
        dialect: Dialect::Sqlite,
        methods: SQLITE_METHODS,
        drops_text_defaults: false,
        is_table_comment_raw: |_| false,
        escapes_column_comments: false,
        ..MYSQL
    },
    KnexDialect {
        dialect: Dialect::Sqlserver,
        methods: SQLSERVER_METHODS,
        question_marks: QuestionMarks::BecomePlaces,
        drops_text_defaults: false,
        // Knex writes `'...'` without the `N` that keeps other letters than those of ASCII.
        is_default_text_raw: |text| text.contains('?') || !text.is_ascii(),
        changes_name: |name| name.contains(['?', '[', ']']),
        is_table_comment_raw: |comment| comment.contains('?'),
        is_column_comment_raw: |comment| comment.contains('?'),
        escapes_column_comments: false,
        has_filtered_unique_keys: true,
        takes_raw_unique_parts: true,
        index_method_argument: IndexMethodArgument::Option,
    },
];

/// The Knex dialect of a diagram's dialect, with what the Laravel exporter knows of the same one.
pub fn knex_dialect_for(
    dialect: Dialect,
) -> Option<(&'static KnexDialect, &'static LaravelDialect)> {
    KNEX_DIALECTS
        .iter()
        .find(|candidate| candidate.dialect == dialect)
        .zip(laravel_dialect_for(dialect))
}

impl KnexDialect {
    /// The method of a catalog type.
    pub fn method_of(&self, type_name: &str) -> Option<&'static KnexMethod> {
        self.methods
            .iter()
            .find(|candidate| candidate.type_name == type_name)
    }

    /// SQL that Knex sends as it was: every `?` it would take for a value is escaped.
    pub fn sent_sql(&self, sql: &str) -> String {
        if self.question_marks == QuestionMarks::Kept {
            return sql.to_owned();
        }
        let mut written = String::with_capacity(sql.len());
        for (position, piece) in sql.split('?').enumerate() {
            if position > 0 {
                // PostgreSQL reads two texts with a line break between them as one, which keeps the
                // `\` of a text away from the `?`.
                if self.question_marks == QuestionMarks::BecomePlacesAndLoseBackslashes
                    && written.ends_with('\\')
                {
                    written.push_str("'\n'");
                }
                written.push_str("\\?");
            }
            written.push_str(piece);
        }
        written
    }

    /// SQL for a place where Knex reads `\?` as `?` once more before it sends it: a default and a
    /// check.
    pub fn embedded_sql(&self, sql: &str) -> String {
        self.sent_sql(sql).replace("\\?", "\\\\?")
    }

    /// Whether Knex reads a name otherwise than it is: as several, or with a part of it gone.
    pub fn is_name_changed(&self, name: &str) -> bool {
        name == "*"
            || name.contains('.')
            || name.trim() != name
            || name.to_ascii_lowercase().contains(" as ")
            || (self.changes_name)(name)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dialect_of(dialect: Dialect) -> &'static KnexDialect {
        knex_dialect_for(dialect).expect("a Knex dialect").0
    }

    // AC: EX-05.3
    #[test]
    fn question_marks_are_sent_as_they_are() {
        let mysql = dialect_of(Dialect::Mysql);
        assert_eq!(mysql.sent_sql("a ? '\\?'"), "a ? '\\?'");
        assert_eq!(mysql.embedded_sql("a ? '\\?'"), "a ? '\\\\?'");
        let postgresql = dialect_of(Dialect::Postgresql);
        assert_eq!(postgresql.sent_sql("a ? 'b'"), "a \\? 'b'");
        assert_eq!(postgresql.sent_sql("a ~ '\\?$'"), "a ~ '\\'\n'\\?$'");
        assert_eq!(postgresql.embedded_sql("a ? 'b'"), "a \\\\? 'b'");
        let sqlserver = dialect_of(Dialect::Sqlserver);
        assert_eq!(sqlserver.sent_sql("'?' '\\?'"), "'\\?' '\\\\?'");
    }

    // AC: EX-05.3
    #[test]
    fn names_knex_would_change_are_found() {
        for (dialect, name) in [
            (Dialect::Mysql, "a.b"),
            (Dialect::Mysql, "a AS b"),
            (Dialect::Sqlite, " a"),
            (Dialect::Postgresql, "a[1]"),
            (Dialect::Postgresql, "a?"),
            (Dialect::Sqlserver, "a[b"),
        ] {
            assert!(dialect_of(dialect).is_name_changed(name), "{name}");
        }
        for (dialect, name) in [
            (Dialect::Mysql, "a?"),
            (Dialect::Mysql, "a->b"),
            (Dialect::Postgresql, "a[b]"),
            (Dialect::Postgresql, "last seen"),
        ] {
            assert!(!dialect_of(dialect).is_name_changed(name), "{name}");
        }
    }
}
