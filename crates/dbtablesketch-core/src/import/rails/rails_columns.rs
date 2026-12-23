//! One column of a Rails `schema.rb` (IM-10.3; `rails-columns.ts` in the TypeScript core): its type
//! through the table of `rails_types.rs` or as SQL when it is written that way, then its options as
//! Rails reads them (`abstract/schema_definitions.rb`, `new_column_definition`, 8.1).

use super::rails_indexes::{
    IndexColumns, WrittenRailsIndex, add_rails_index, generated_index_name,
};
use super::rails_keys::table_name_of;
use super::rails_options::RailsOptions;
use super::rails_sql::read_sql_text;
use super::rails_tables::RailsContext;
use super::rails_types::{ARRAY_STAND_IN, SizeOptions, WrittenPrecision, rails_type};
use super::ruby_calls::{RubyPair, RubyValue};
use crate::import::sql::column_definition::{
    NUMERIC_TYPES, is_plain_decimal, javascript_number, read_column_type,
};
use crate::import::sql::token_reader::QualifiedName;
use crate::model::{Column, ColumnDefault, ColumnType, Dialect, TypeParameter};

/// A column as a call asks for it.
#[derive(Debug, Clone, Copy)]
pub struct WrittenColumn<'pairs> {
    pub name: &'pairs str,
    /// The Rails type or, where Rails has none of this name, the SQL type.
    pub type_name: &'pairs str,
    pub options: &'pairs [RubyPair],
    pub line: u64,
}

/// A type in the dialect, with what the column takes from it.
struct FoundType {
    column_type: ColumnType,
    unsigned: bool,
    counts_up: bool,
    /// The enum to look up when it is a PostgreSQL type of the application's own.
    enum_name: Option<QualifiedName>,
}

/// Options that a column of a diagram has no place for.
const OPTIONS_WITHOUT_PLACE: [&str; 11] = [
    "collation",
    "charset",
    "size",
    "limit",
    "precision",
    "scale",
    "first",
    "after",
    "enum_type",
    "if_exists",
    "if_not_exists",
];

/// The types whose key counts by itself (`integer_like_primary_key?`, and PostgreSQL's serials).
const COUNTING_KEY_TYPES: [&str; 4] = ["integer", "bigint", "serial", "bigserial"];

fn named_type(name: String, params: Vec<f64>) -> ColumnType {
    ColumnType::Named {
        name,
        params: params.into_iter().map(TypeParameter::Number).collect(),
        array_dims: 0,
        values: None,
    }
}

/// The type of the column in the dialect; `None` when its text is no type.
fn find_type(
    type_name: &str,
    options: &mut RailsOptions<'_>,
    context: &mut RailsContext,
) -> Option<FoundType> {
    if type_name == "enum" {
        return Some(enum_type(options, context));
    }
    let dialect = context.dialect;
    let Some(row) = rails_type(type_name) else {
        return read_written_type(type_name, options, context);
    };
    let builder = &mut context.builder;
    let type_in_dialect = row.in_dialect(dialect);
    let is_nil_precision = options.value_of("precision") == Some(&RubyValue::Nil);
    let sized = type_in_dialect.sized(
        &SizeOptions {
            limit: options.number_of("limit", builder),
            precision: if is_nil_precision {
                Some(WrittenPrecision::Nil)
            } else {
                options
                    .number_of("precision", builder)
                    .map(WrittenPrecision::Digits)
            },
            scale: options.number_of("scale", builder),
            size: options.name_of("size", builder),
        },
        dialect,
    );
    if let Some(key) = sized.refused {
        options.warn_not_understood(key, builder);
    }
    if type_in_dialect.is_nearest {
        let mut written = sized.name.clone();
        if !sized.params.is_empty() {
            let params: Vec<String> = sized.params.iter().map(f64::to_string).collect();
            written = format!("{written}({})", params.join(","));
        }
        let message = format!(
            "{type_name} is not a type of {}; it was imported as {written}",
            dialect.display_name()
        );
        options.warn(&message, builder);
    }
    Some(FoundType {
        column_type: named_type(sized.name, sized.params),
        unsigned: type_in_dialect.is_unsigned,
        counts_up: type_in_dialect.counts_up,
        enum_name: None,
    })
}

/// What holds the values of an array in a database without them.
fn array_stand_in_type(options: &RailsOptions<'_>, context: &mut RailsContext) -> FoundType {
    let message = format!(
        "{} has no arrays; it was imported as {ARRAY_STAND_IN}",
        context.dialect.display_name()
    );
    options.warn(&message, &mut context.builder);
    FoundType {
        column_type: named_type(ARRAY_STAND_IN.to_string(), Vec::new()),
        unsigned: false,
        counts_up: false,
        enum_name: None,
    }
}

/// A type Rails passes on as written: `t.column "mood", "enum('good','bad')"`.
fn read_written_type(
    type_name: &str,
    options: &RailsOptions<'_>,
    context: &mut RailsContext,
) -> Option<FoundType> {
    let builder = &mut context.builder;
    read_sql_text(type_name, context.flavor, |reader| {
        let read = read_column_type(reader)?;
        if !reader.is_at_end() {
            let rest = reader.rest();
            let message = format!(
                "{} was not understood and is left out",
                reader.text_of(rest)
            );
            options.warn(&message, builder);
        }
        Some(FoundType {
            column_type: read.written.column_type,
            unsigned: read.unsigned,
            counts_up: read.is_serial,
            enum_name: read.written.enum_name,
        })
    })
}

/// `t.enum "status", enum_type: "order_status"`; the enums of the file are read before its tables.
fn enum_type(options: &mut RailsOptions<'_>, context: &mut RailsContext) -> FoundType {
    let builder = &mut context.builder;
    let written = options.name_of("enum_type", builder);
    let enum_name = written
        .map(|written| table_name_of(written, context.dialect))
        .filter(|enum_name| builder.find_enum(enum_name).is_some());
    if enum_name.is_none() {
        let missing = written.map_or_else(
            || "it names no enum_type".to_string(),
            |written| format!("enum {written} is not defined"),
        );
        options.warn(&format!("{missing}; it was imported as text"), builder);
    }
    let type_name = enum_name
        .as_ref()
        .map_or("text", |enum_name| enum_name.name.as_str());
    FoundType {
        column_type: named_type(type_name.to_string(), Vec::new()),
        unsigned: false,
        counts_up: false,
        enum_name,
    }
}

/// The number without its underscores, when it is `-?\d+(\.\d+)?([eE][+-]?\d+)?`.
fn plain_number(written: &str) -> Option<String> {
    let digits = written.replace('_', "");
    let (base, exponent) = match digits.split_once(['e', 'E']) {
        Some((base, exponent)) => (base, Some(exponent)),
        None => (digits.as_str(), None),
    };
    let is_exponent = exponent.is_none_or(|exponent| {
        let unsigned = exponent.strip_prefix(['+', '-']).unwrap_or(exponent);
        !unsigned.is_empty() && unsigned.bytes().all(|byte| byte.is_ascii_digit())
    });
    (is_exponent && is_plain_decimal(base)).then_some(digits)
}

fn json_string(text: &str) -> Option<String> {
    serde_json::to_string(text).ok()
}

/// A value as JSON, the way Rails writes a `json` default; `None` when a part cannot be read.
fn json_text_of(value: &RubyValue) -> Option<String> {
    match value {
        RubyValue::Text { value } | RubyValue::Symbol { value } => json_string(value),
        RubyValue::Number { value } => plain_number(value),
        RubyValue::Boolean { value } => Some(value.to_string()),
        RubyValue::Nil => Some("null".to_string()),
        RubyValue::List { values } => {
            let written: Option<Vec<String>> = values.iter().map(json_text_of).collect();
            Some(format!("[{}]", written?.join(",")))
        }
        RubyValue::Pairs { pairs } => {
            let written: Option<Vec<String>> = pairs
                .iter()
                .map(|pair| {
                    let key = json_string(&pair.key)?;
                    Some(format!("{key}:{}", json_text_of(&pair.value)?))
                })
                .collect();
            Some(format!("{{{}}}", written?.join(",")))
        }
        RubyValue::Lambda { .. } | RubyValue::Unknown { .. } => None,
    }
}

/// A list as PostgreSQL writes an array (`{a,"b c"}`); `None` when a part cannot be read.
fn array_text_of(value: &RubyValue) -> Option<String> {
    match value {
        RubyValue::List { values } => {
            let written: Option<Vec<String>> = values.iter().map(array_text_of).collect();
            Some(format!("{{{}}}", written?.join(",")))
        }
        RubyValue::Text { value } | RubyValue::Symbol { value } => {
            let needs_quotes = value.is_empty()
                || value.eq_ignore_ascii_case("null")
                || value.contains(|letter| "{}\",\\ \t\n\r\u{b}\u{c}".contains(letter));
            if needs_quotes {
                let escaped = value.replace('\\', "\\\\").replace('"', "\\\"");
                Some(format!("\"{escaped}\""))
            } else {
                Some(value.clone())
            }
        }
        RubyValue::Nil => Some("NULL".to_string()),
        RubyValue::Pairs { .. } => None,
        _ => json_text_of(value),
    }
}

/// The default a value stands for (`None` inside for none), `None` when it cannot be read.
fn default_of(value: &RubyValue, type_name: &str, is_array: bool) -> Option<Option<ColumnDefault>> {
    let default = match value {
        RubyValue::Nil => return Some(None),
        RubyValue::Boolean { value } => ColumnDefault::Boolean { value: *value },
        RubyValue::Number { value } => ColumnDefault::Number {
            value: javascript_number(&plain_number(value)?),
        },
        // Rails writes the default of a decimal as a text (`default: "0.0"`).
        RubyValue::Text { value } | RubyValue::Symbol { value }
            if !is_array && NUMERIC_TYPES.contains(&type_name) && is_plain_decimal(value) =>
        {
            ColumnDefault::Number {
                value: javascript_number(value),
            }
        }
        // Rails does not quote the call of a function for a `uuid` (`postgresql/quoting.rb`).
        RubyValue::Text { value } | RubyValue::Symbol { value }
            if type_name == "uuid" && value.contains("()") =>
        {
            ColumnDefault::Expression {
                value: value.clone(),
            }
        }
        RubyValue::Text { value } | RubyValue::Symbol { value } => ColumnDefault::String {
            value: value.clone(),
        },
        RubyValue::Lambda { text } if text.trim().is_empty() => return None,
        RubyValue::Lambda { text } => ColumnDefault::Expression {
            value: text.clone(),
        },
        RubyValue::List { .. } | RubyValue::Pairs { .. } if type_name == "hstore" && !is_array => {
            let is_empty = matches!(value, RubyValue::Pairs { pairs } if pairs.is_empty());
            if !is_empty {
                return None;
            }
            ColumnDefault::String {
                value: String::new(),
            }
        }
        RubyValue::List { .. } | RubyValue::Pairs { .. } => ColumnDefault::String {
            value: if is_array {
                array_text_of(value)?
            } else {
                json_text_of(value)?
            },
        },
        RubyValue::Unknown { .. } => return None,
    };
    Some(Some(default))
}

/// Whether the text is `nextval(...)`, a sequence that counts the column up.
fn is_nextval_call(text: &str) -> bool {
    text.trim_start()
        .get(..8)
        .is_some_and(|start| start.eq_ignore_ascii_case("nextval("))
}

/// Reads the column into the table, with its index when it asks for one.
pub fn add_rails_column(
    context: &mut RailsContext,
    table_position: usize,
    written: WrittenColumn<'_>,
) {
    let dialect = context.dialect;
    let WrittenColumn { name, line, .. } = written;
    let owner = {
        let table_name = &context.builder.table_mut(table_position).table.name;
        format!("{table_name}.{name}")
    };
    let mut options = RailsOptions::new(written.options, format!("Column {owner}"), line);
    let mut type_name = written.type_name;
    if type_name == "virtual" {
        let builder = &mut context.builder;
        type_name = options.name_of("type", builder).unwrap_or_default();
        let expression = options.name_of("as", builder).unwrap_or_default();
        options.value_of("stored");
        builder.warn(
            line,
            format!(
                "Column {name} is computed from ({expression}); it is imported as a plain column"
            ),
        );
    }
    let is_primary_key = options.boolean_of("primary_key", &mut context.builder) == Some(true)
        || type_name == "primary_key";
    // It counts unless it has a default, `nil` included; SQLite then makes its one counting type
    // of it.
    let is_counting_key =
        is_primary_key && COUNTING_KEY_TYPES.contains(&type_name) && !options.has("default");
    let is_array = options.boolean_of("array", &mut context.builder) == Some(true);
    let has_arrays = dialect == Dialect::Postgresql;
    let found = if is_array && !has_arrays {
        Some(array_stand_in_type(&options, context))
    } else if is_counting_key && dialect == Dialect::Sqlite {
        find_type("primary_key", &mut options, context)
    } else {
        find_type(type_name, &mut options, context)
    };
    let builder = &mut context.builder;
    let Some(mut found) = found else {
        builder.warn(
            line,
            format!("Column {owner} has no type; it was not imported"),
        );
        return;
    };
    let has_unsigned = matches!(dialect, Dialect::Mysql | Dialect::Mariadb);
    let is_written_unsigned = options.boolean_of("unsigned", builder) == Some(true);
    if is_written_unsigned && !has_unsigned {
        let message = format!(
            "unsigned is not kept, as {} has no unsigned numbers",
            dialect.display_name()
        );
        options.warn(&message, builder);
    }
    let (ColumnType::Named { array_dims, .. } | ColumnType::NamedEnum { array_dims, .. }) =
        &mut found.column_type;
    if is_array && has_arrays {
        *array_dims = (*array_dims).max(1);
    }
    let holds_arrays = *array_dims > 0;
    let is_nullable = options.boolean_of("null", builder) != Some(false);
    let written_count = options.boolean_of("auto_increment", builder);
    let mut column = Column {
        id: builder.make_id(),
        name: name.to_string(),
        column_type: found.column_type,
        nullable: is_nullable && !is_primary_key && !found.counts_up,
        primary_key: is_primary_key,
        unique: false,
        auto_increment: written_count.unwrap_or(found.counts_up || is_counting_key),
        identity: None,
        unsigned: found.unsigned || (is_written_unsigned && has_unsigned),
        default: None,
        checks: Vec::new(),
        comment: options
            .name_of("comment", builder)
            .unwrap_or_default()
            .to_string(),
    };
    match options.value_of("default") {
        Some(RubyValue::Lambda { text })
            if dialect == Dialect::Postgresql && is_nextval_call(text) =>
        {
            column.auto_increment = true;
        }
        Some(value) => {
            let type_in_diagram = match &column.column_type {
                ColumnType::Named { name, .. } => name.as_str(),
                ColumnType::NamedEnum { .. } => "",
            };
            match default_of(value, type_in_diagram, holds_arrays) {
                Some(default) => column.default = default,
                None => options.warn_not_understood("default", builder),
            }
        }
        None => {}
    }
    let index = options.switch_of("index", builder);
    options.warn_about_rest(&OPTIONS_WITHOUT_PLACE, builder);
    let imported = builder.table_mut(table_position);
    if let Some(enum_name) = found.enum_name {
        imported.enum_names.insert(column.id.clone(), enum_name);
    }
    imported.table.columns.push(column);
    if let Some(index_options) = index {
        let columns = IndexColumns::Names(vec![name.to_string()]);
        let table_name = &context.builder.table_mut(table_position).table.name;
        let index = WrittenRailsIndex {
            name: generated_index_name(table_name, &columns),
            columns,
            options: index_options,
            line,
        };
        add_rails_index(context, table_position, index);
    }
}
