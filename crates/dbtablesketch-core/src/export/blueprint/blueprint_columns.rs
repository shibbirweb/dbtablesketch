//! A table's columns as a Laravel Blueprint draft defines them (EX-04.2; `blueprint-columns.ts`):
//! the word of the type with its attributes, then the modifiers. Blueprint 2.13 splits a definition
//! at its spaces and each word at its `:`, and writes the rest into PHP almost as it is, so
//! whatever it would change on the way is left out and named in the omissions. A word stands only
//! where it makes the call the Laravel migrations have (`column_types.rs`).

use std::collections::HashSet;

use super::model_names::{free_draft_name, taken_name};
use crate::export::laravel::column_types::{KeptType, LaravelDialect};
use crate::export::laravel::columns::{LaravelColumnContext, ResolvedType, sql_context};
use crate::export::primary_key::primary_key_column_ids;
use crate::export::sql::on_one_line;
use crate::file_format::javascript_number_text;
use crate::model::{Column, ColumnDefault, ColumnType, Dialect, Id, Table, TypeParameter};
use crate::type_catalog::{SqliteAffinity, sqlite_affinity};

/// One key of a model.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DraftEntry {
    /// A column's name, or a word Blueprint knows.
    pub key: String,
    /// The column's definition; `None` is `false`.
    pub definition: Option<String>,
}

/// The keys of a table's model.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DraftColumns {
    /// Its columns, and the `false` of what Blueprint would add.
    pub entries: Vec<DraftEntry>,
    /// What the draft says otherwise than the diagram or not at all, a text each.
    pub omissions: Vec<String>,
}

/// A column's definition.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DraftDefinition {
    /// The type's word and the modifiers.
    pub definition: String,
    /// What it says otherwise than the diagram, a text each.
    pub omissions: Vec<String>,
}

/// The start of a definition.
struct DraftType {
    /// The type's word with its attributes.
    word: String,
    is_unsigned: bool,
    /// Has the modifier `autoIncrement`, which some words mean by themselves.
    has_auto_increment: bool,
    /// The word makes another type than the column's.
    is_nearest: bool,
    /// The values of an enum the database keeps as a text with a check are not in the word.
    loses_values: bool,
}

impl DraftType {
    fn of_word(word: &str) -> Self {
        Self {
            word: word.to_owned(),
            is_unsigned: false,
            has_auto_increment: false,
            is_nearest: false,
            loses_values: false,
        }
    }

    fn word_name(&self) -> &str {
        self.word.split(':').next().unwrap_or_default()
    }
}

/// Keys of a model that Blueprint does not read as columns.
const BLUEPRINT_KEYS: [&str; 6] = [
    "timestamps",
    "timestampstz",
    "softdeletes",
    "softdeletestz",
    "relationships",
    "indexes",
];

/// Whether Blueprint 2.13 has a word for a method of the migrations.
fn has_word(method: &str) -> bool {
    !matches!(method, "tinyText" | "vector" | "tsvector")
}

/// For a type without a word or with params its word cannot take: the nearest that holds its
/// values.
fn nearest_word_of(type_name: &str) -> Option<&'static str> {
    Some(match type_name {
        "bit" => "unsignedBigInteger",
        "boolean" => "boolean",
        "cidr" | "inet4" | "inet6" => "ipAddress",
        "decimal" => "decimal:65,30",
        "float" => "double",
        "interval" | "tinytext" => "string:255",
        "longblob" | "mediumblob" => "binary",
        "money" => "decimal:19,2",
        "tinyblob" => "binary:255",
        "varchar" => "text",
        "xmltype" => "longText",
        _ => return None,
    })
}

/// The same for SQL Server; a type that is not here is a text, if it has no method.
fn sqlserver_nearest_word_of(type_name: &str) -> Option<&'static str> {
    Some(match type_name {
        "datetime2" => "dateTime:1",
        "decimal" => "decimal:38,10",
        "hierarchyid" => "binary:892",
        "image" => "binary",
        "money" => "decimal:19,4",
        "rowversion" => "binary:8",
        "smalldatetime" => "dateTime",
        "smallmoney" => "decimal:10,4",
        _ => return None,
    })
}

/// SQLite reads only the affinity of a type's name, so a word of the same one holds its values.
fn affinity_word(affinity: SqliteAffinity) -> &'static str {
    match affinity {
        SqliteAffinity::Integer => "integer",
        SqliteAffinity::Text => "text",
        SqliteAffinity::Blob => "binary",
        SqliteAffinity::Real => "double",
        SqliteAffinity::Numeric => "decimal",
    }
}

/// A text as a word's value, or `None` when it would come out as another: Blueprint cuts it at a
/// `:`, and a `"` gets a backslash in the PHP.
pub(super) fn draft_value(text: &str) -> Option<String> {
    if text.contains(|letter: char| matches!(letter, '"' | ':') || letter.is_control()) {
        return None;
    }
    let is_plain = !text.is_empty()
        && text
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'.' | b'+' | b'-'));
    Some(if is_plain {
        text.to_owned()
    } else {
        format!("\"{text}\"")
    })
}

/// Whether an enum's or a set's value comes through: the values stand in PHP between double
/// quotes, as JSON writes them.
fn is_kept_value(value: &str) -> bool {
    value.bytes().all(|byte| {
        matches!(byte, b' '..=b'~')
            && !matches!(byte, b'"' | b'\'' | b':' | b',' | b'$' | b'\\' | b'/')
    })
}

fn enum_word(values: &[&str]) -> Option<String> {
    if values.is_empty() || !values.iter().all(|value| is_kept_value(value)) {
        return None;
    }
    let written: Vec<String> = values
        .iter()
        .map(|value| {
            let is_plain = value
                .starts_with(|first: char| first.is_ascii_alphabetic() || first == '_')
                && value
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'));
            if is_plain {
                (*value).to_owned()
            } else {
                format!("\"{value}\"")
            }
        })
        .collect();
    Some(format!("enum:{}", written.join(",")))
}

/// Only an enum's values lose their quotes, and PHP takes "0" for nothing.
fn set_word(values: &[&str]) -> Option<String> {
    let written = values.join(",");
    let is_kept = values.iter().all(|value| is_kept_value(value))
        && !written.contains(' ')
        && !written.is_empty()
        && written != "0";
    is_kept.then(|| format!("set:{written}"))
}

/// The type's word with its attributes, or `None` when none makes the same type.
fn exact_word(resolved: &ResolvedType<'_>) -> Option<String> {
    let kept = resolved.kept.as_ref()?;
    let method = resolved.method.filter(|method| has_word(method.method))?;
    let values = kept.values.as_deref().unwrap_or_default();
    match method.method {
        "enum" => return enum_word(values),
        "set" => return set_word(values),
        _ => {}
    }
    if resolved.is_boolean() {
        return Some("boolean".to_owned());
    }
    let arguments = method.arguments.written(kept)?;
    // PHP takes the attribute "0" for nothing, and no digits of a second are what Laravel writes
    // then.
    if arguments.is_empty() || arguments == ["0"] {
        return Some(method.method.to_owned());
    }
    let attributes: Vec<&str> = arguments
        .iter()
        .map(|argument| {
            argument
                .strip_prefix('\'')
                .and_then(|text| text.strip_suffix('\''))
                .unwrap_or(argument)
        })
        .collect();
    let is_word = |attribute: &&str| {
        !attribute.is_empty()
            && attribute
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
    };
    attributes
        .iter()
        .all(is_word)
        .then(|| format!("{}:{}", method.method, attributes.join(",")))
}

fn is_array(column: &Column) -> bool {
    match &column.column_type {
        ColumnType::NamedEnum { array_dims, .. } | ColumnType::Named { array_dims, .. } => {
            *array_dims > 0
        }
    }
}

/// The values of a column's enum, when it has one.
fn enum_values<'column>(
    column: &'column Column,
    context: &LaravelColumnContext<'column>,
) -> Vec<&'column str> {
    match &column.column_type {
        ColumnType::NamedEnum { .. } => context
            .named_enum
            .map(|named_enum| {
                named_enum
                    .values
                    .iter()
                    .map(|value| value.name.as_str())
                    .collect()
            })
            .unwrap_or_default(),
        ColumnType::Named { values, .. } => values
            .as_ref()
            .map(|values| values.iter().map(String::as_str).collect())
            .unwrap_or_default(),
    }
}

/// The type of a column that does not count. Where the dialect keeps an enum as a text with a
/// check, so does Laravel's `enum`.
fn plain_type(
    column: &Column,
    resolved: &ResolvedType<'_>,
    context: &LaravelColumnContext<'_>,
) -> DraftType {
    let is_checked_text = resolved
        .kept
        .as_ref()
        .is_some_and(|kept| kept.values.is_none())
        && !is_array(column)
        && !enum_values(column, context).is_empty();
    // The SQL for SQL Server has no check of a set, which holds several of its values at once.
    let is_free_set = context.laravel.dialect == Dialect::Sqlserver && is_set(column);
    let checked_word = (is_checked_text && !is_free_set)
        .then(|| enum_word(&enum_values(column, context)))
        .flatten();
    let loses_values = is_checked_text && checked_word.is_none();
    let exact = checked_word.or_else(|| exact_word(resolved));
    let is_nearest = exact.is_none();
    let word = exact.unwrap_or_else(|| nearest_word(column, resolved, context));
    DraftType {
        is_unsigned: resolved.is_unsigned
            && !word.starts_with("decimal")
            && !word.starts_with("boolean"),
        word,
        has_auto_increment: false,
        is_nearest,
        loses_values,
    }
}

fn is_set(column: &Column) -> bool {
    matches!(
        &column.column_type,
        ColumnType::Named { name, .. } if name.eq_ignore_ascii_case("set")
    )
}

fn nearest_word(
    column: &Column,
    resolved: &ResolvedType<'_>,
    context: &LaravelColumnContext<'_>,
) -> String {
    let laravel = context.laravel;
    if is_array(column) {
        return "json".to_owned();
    }
    let values = enum_values(column, context);
    if !values.is_empty() {
        if !is_set(column) {
            return enum_word(&values).unwrap_or_else(|| "string:255".to_owned());
        }
        let longest = values.join(",").encode_utf16().count();
        return if longest > 255 { "text" } else { "string:255" }.to_owned();
    }
    let type_name = resolved.type_name.as_str();
    if laravel.dialect == Dialect::Sqlserver {
        return sqlserver_nearest_word_of(type_name)
            .or(resolved.method.map(|method| method.method))
            .map(str::to_owned)
            .or_else(|| sqlserver_text_word(resolved))
            .unwrap_or_else(|| "text".to_owned());
    }
    // PostgreSQL's `bit` is a text of zeros and ones, MySQL's a number.
    if type_name == "bit" && !laravel.has_unsigned {
        return "text".to_owned();
    }
    if let Some(found) = nearest_word_of(type_name) {
        return found.to_owned();
    }
    if let Some(method) = resolved.method.filter(|method| has_word(method.method)) {
        return method.method.to_owned();
    }
    if laravel.counts_only_as_key {
        return affinity_word(sqlite_affinity(type_name)).to_owned();
    }
    resolved
        .kept
        .as_ref()
        .filter(|_| laravel.has_unsigned)
        .and_then(national_text_word)
        .unwrap_or_else(|| "text".to_owned())
}

/// `string:40` for SQL Server's `varchar(40)`, whose letters a draft does not limit.
fn sqlserver_text_word(resolved: &ResolvedType<'_>) -> Option<String> {
    let length = match resolved.kept.as_ref()?.params.first() {
        None => 1.0,
        Some(TypeParameter::Number(length)) => *length,
        Some(TypeParameter::Text(_)) => return None,
    };
    // `nvarchar` takes half as many letters.
    let is_length = length.fract() == 0.0 && (1.0..=4000.0).contains(&length);
    (is_length && matches!(resolved.type_name.as_str(), "char" | "varchar"))
        .then(|| format!("string:{}", javascript_number_text(length)))
}

/// `string:40` for MySQL's `nvarchar(40)`, whose character set a draft does not name.
fn national_text_word(kept: &KeptType<'_>) -> Option<String> {
    let [TypeParameter::Number(length)] = kept.params else {
        return None;
    };
    let is_length = length.fract() == 0.0 && *length >= 1.0;
    (is_length && kept.name.to_ascii_lowercase().contains("char"))
        .then(|| format!("string:{}", javascript_number_text(*length)))
}

/// The type of a column that counts by itself, or `None` when the draft writes it as any other.
fn counting_type(
    column: &Column,
    primary_key: &[Id],
    resolved: &ResolvedType<'_>,
    laravel: &LaravelDialect,
) -> Option<DraftType> {
    let is_whole_key = matches!(primary_key, [only] if *only == column.id);
    if laravel.counts_only_as_key {
        let counts =
            is_whole_key && column.auto_increment && laravel.sql.key_in_column(column).is_some();
        return counts.then(|| {
            DraftType::of_word(if column.name == "id" {
                "id"
            } else {
                "increments"
            })
        });
    }
    let method = resolved.method?;
    let increments = method.increments?;
    if !(column.auto_increment || method.is_serial) {
        return None;
    }
    if is_whole_key && (resolved.is_unsigned || !laravel.has_unsigned) {
        // Blueprint makes `id()` of `bigIncrements`, whatever the column's name.
        if increments != "bigIncrements" {
            return Some(DraftType::of_word(increments));
        }
        if column.name == "id" {
            return Some(DraftType::of_word("id"));
        }
    }
    // Laravel makes a counting column the key, unless the table names a key of its own, where MySQL
    // has to find it first.
    let place = primary_key.iter().position(|id| *id == column.id)?;
    (place == 0 || laravel.has_identity).then(|| DraftType {
        is_unsigned: resolved.is_unsigned,
        has_auto_increment: true,
        ..DraftType::of_word(method.method)
    })
}

/// Whether Blueprint writes a number as this word's default without quotes.
fn is_number_word(word_name: &str) -> bool {
    word_name == "decimal"
        || word_name == "unsignedBigInteger"
        || matches!(
            word_name,
            "integer" | "tinyInteger" | "smallInteger" | "mediumInteger" | "bigInteger"
        )
}

/// Whether the PHP would have the text as something else, where Blueprint writes it without
/// quotes: a constant, a number with a base of eight, or `null`.
fn is_misread_default(text: &str, word_name: &str) -> bool {
    if text == "null" {
        return true;
    }
    if word_name == "boolean" {
        return !["true", "false", "0", "1"]
            .iter()
            .any(|value| text.eq_ignore_ascii_case(value));
    }
    let number = text.trim_matches(' ');
    let digits = number.strip_prefix(['+', '-']).unwrap_or(number);
    is_number_word(word_name)
        && digits.len() > 1
        && digits.starts_with('0')
        && digits.bytes().all(|byte| byte.is_ascii_digit())
}

/// The default as a modifier, or `None` when a draft cannot say it.
fn default_word(
    value: &ColumnDefault,
    column: &Column,
    resolved: &ResolvedType<'_>,
    written: &DraftType,
    laravel: &LaravelDialect,
) -> Option<String> {
    let word_name = written.word_name();
    if let ColumnDefault::Expression { value } = value {
        // `now()` is another name for it, in SQL Server `getdate()`.
        let other_name = if laravel.dialect == Dialect::Sqlserver {
            "getdate()"
        } else {
            "now()"
        };
        let expression = if value.eq_ignore_ascii_case(other_name) {
            "current_timestamp"
        } else {
            value
        };
        return (!written.is_nearest && resolved.is_current_time(expression, laravel))
            .then(|| "useCurrent".to_owned());
    }
    // The words MySQL makes types of that take no default but an expression.
    let takes_no_default = laravel.has_unsigned
        && matches!(
            word_name,
            "text" | "mediumText" | "longText" | "json" | "binary" | "geometry"
        );
    // An array's default is no JSON.
    if written.is_nearest && (takes_no_default || is_array(column)) {
        return None;
    }
    // Laravel quotes a number, which the types without a number's affinity would keep as a text.
    let is_number_refused =
        || (laravel.is_default_number_raw)(&resolved.type_name) && !is_number_word(word_name);
    let written_value = match value {
        ColumnDefault::String { value } => {
            let is_refused =
                is_misread_default(value, word_name) || (laravel.is_default_text_raw)(value);
            draft_value(value).filter(|_| !is_refused)?
        }
        _ if is_number_refused() => return None,
        ColumnDefault::Number { value } => javascript_number_text(*value),
        ColumnDefault::Boolean { value } if word_name == "boolean" => value.to_string(),
        ColumnDefault::Boolean { value } => u8::from(*value).to_string(),
        ColumnDefault::Null | ColumnDefault::Expression { .. } => return None,
    };
    Some(format!("default:{written_value}"))
}

/// What an omission shows of the diagram, on one line.
pub(super) fn shown(text: &str) -> String {
    on_one_line(text).replace(char::is_control, " ")
}

/// What the type's word says otherwise than the column's type.
fn type_omissions(
    column: &Column,
    name: &str,
    resolved: &ResolvedType<'_>,
    written: &DraftType,
    context: &LaravelColumnContext<'_>,
) -> Vec<String> {
    let laravel = context.laravel;
    let word = written.word.as_str();
    let mut omissions = Vec::new();
    if written.is_nearest {
        let written_column = Column {
            unsigned: resolved.is_unsigned,
            ..column.clone()
        };
        let sql_type = shown(
            &laravel
                .sql
                .column_type(&written_column, &sql_context(context)),
        );
        // SQLite's `boolean` has its word, which only gives it another number's name.
        if sql_type.to_lowercase() != word {
            // A list of values may be long, so an enum is named without it.
            let has_values = resolved
                .kept
                .as_ref()
                .is_some_and(|kept| kept.values.is_some());
            let lost_type = if has_values { "its values" } else { &sql_type };
            let shown_word = if word.starts_with("enum:") {
                "enum"
            } else {
                word
            };
            omissions.push(format!(
                "{name} is written as {shown_word}, since a draft cannot say {lost_type}"
            ));
        }
    }
    if written.loses_values {
        omissions.push(format!(
            "{name} takes any text, since a draft cannot say its values"
        ));
    }
    if resolved.is_unsigned && word.starts_with("decimal") {
        omissions.push(format!(
            "{name} is not unsigned, since Blueprint makes no unsigned decimal"
        ));
    }
    let is_meant_to_count = !laravel.counts_only_as_key
        && resolved.method.is_some_and(|method| {
            method.increments.is_some() && (column.auto_increment || method.is_serial)
        });
    if is_meant_to_count {
        omissions.push(format!(
            "{name} does not count, since Laravel would make it the primary key"
        ));
    }
    omissions
}

/// A column's definition, with what it says otherwise than the diagram.
pub fn column_definition(
    table: &Table,
    column: &Column,
    context: &LaravelColumnContext<'_>,
) -> DraftDefinition {
    let laravel = context.laravel;
    let resolved = ResolvedType::of(column, context);
    let primary_key = primary_key_column_ids(table);
    let is_in_key = primary_key.contains(&column.id);
    let is_whole_key = is_in_key && primary_key.len() == 1;
    let name = shown(&column.name);

    let counting = counting_type(column, &primary_key, &resolved, laravel);
    let is_counting = counting.is_some();
    let written = counting.unwrap_or_else(|| plain_type(column, &resolved, context));
    let mut omissions = if is_counting {
        Vec::new()
    } else {
        type_omissions(column, &name, &resolved, &written, context)
    };
    // Laravel's `identity` starts at 1 and goes on by 1, and is of whole numbers' types only.
    let counter = (laravel.names_primary_keys && column.auto_increment)
        .then(|| laravel.sql.auto_increment(column))
        .flatten();
    if let Some(counter) = counter {
        let has_increments = resolved
            .method
            .is_some_and(|method| method.increments.is_some());
        let change = if is_counting {
            (counter != "IDENTITY(1,1)").then_some("counts from 1 by 1")
        } else {
            (!has_increments).then_some("does not count")
        };
        if let Some(change) = change {
            omissions.push(format!(
                "{name} {change}, since a draft cannot say {counter}"
            ));
        }
    }

    let mut words = vec![written.word.clone()];
    if written.is_unsigned {
        words.push("unsigned".to_owned());
    }
    if written.has_auto_increment {
        words.push("autoIncrement".to_owned());
    }
    if column.nullable && !is_in_key && !is_counting {
        words.push("nullable".to_owned());
    }
    // A counting column takes its values from the counter, not from a default.
    let default = column
        .default
        .as_ref()
        .filter(|value| !is_counting && !matches!(value, ColumnDefault::Null));
    if let Some(value) = default {
        match default_word(value, column, &resolved, &written, laravel) {
            Some(modifier) => words.push(modifier),
            None => omissions.push(format!(
                "{name} has no default, since a draft cannot say {}",
                shown(&laravel.sql.default_value(value))
            )),
        }
    }
    if !column.comment.is_empty() && laravel.sql.has_descriptions() {
        omissions.push(format!(
            "{name} has no comment, since Laravel writes none for SQL Server: {}",
            shown(&column.comment)
        ));
    } else if !column.comment.is_empty() {
        match draft_value(&column.comment) {
            Some(comment) => words.push(format!("comment:{comment}")),
            None => omissions.push(format!(
                "{name} has no comment, since a draft cannot say {}",
                shown(&column.comment)
            )),
        }
    }
    if is_whole_key && !is_counting {
        words.push("primary".to_owned());
    } else if column.unique && !is_whole_key {
        words.push("unique".to_owned());
    }
    DraftDefinition {
        definition: words.join(" "),
        omissions,
    }
}

/// The names of the columns in the draft, in their order and each once: a name PHP, Laravel or
/// Blueprint would read as something else is written otherwise. `has_meta` tells that the model has
/// a `meta` of its own.
pub(super) fn draft_column_names(table: &Table, has_meta: bool) -> Vec<String> {
    let mut taken = HashSet::new();
    table
        .columns
        .iter()
        .map(|column| {
            let mut name = taken_name(&column.name);
            if BLUEPRINT_KEYS.contains(&name.as_str()) || (has_meta && name == "meta") {
                name.push_str("_column");
            }
            free_draft_name(name, "_", &mut taken, str::to_owned)
        })
        .collect()
}

/// The keys of a table's model; `context_of` gives what the column at a place needs.
pub fn draft_columns<'context>(
    table: &Table,
    has_meta: bool,
    laravel: &LaravelDialect,
    context_of: impl Fn(usize) -> LaravelColumnContext<'context>,
) -> DraftColumns {
    let mut omissions = Vec::new();
    let mut entries: Vec<DraftEntry> = Vec::with_capacity(table.columns.len() + 2);
    for (position, (column, key)) in table
        .columns
        .iter()
        .zip(draft_column_names(table, has_meta))
        .enumerate()
    {
        if key != column.name {
            omissions.push(format!(
                "{} is named {key}, since a draft cannot name it so",
                shown(&column.name)
            ));
        }
        let written = column_definition(table, column, &context_of(position));
        omissions.extend(written.omissions);
        entries.push(DraftEntry {
            key,
            definition: Some(written.definition),
        });
    }
    // What each column of `timestamps()` is; SQLite and SQL Server have one type for this and
    // `dateTime`.
    let is_datetime = laravel
        .timestamps
        .iter()
        .any(|(type_name, _)| *type_name == "datetime");
    let is_timestamp = |entry: &DraftEntry, key: &str| {
        entry.key == key
            && entry.definition.as_deref().is_some_and(|definition| {
                definition == "timestamp nullable"
                    || (is_datetime && definition == "dateTime nullable")
            })
    };
    const TIMESTAMP_KEYS: [&str; 2] = ["created_at", "updated_at"];
    let has_timestamps = TIMESTAMP_KEYS
        .iter()
        .all(|key| entries.iter().any(|entry| is_timestamp(entry, key)));
    let left_out = |key: &str| DraftEntry {
        key: key.to_owned(),
        definition: None,
    };
    if has_timestamps {
        entries.retain(|entry| !TIMESTAMP_KEYS.contains(&entry.key.as_str()));
    } else {
        entries.push(left_out("timestamps"));
    }
    if !entries.iter().any(|entry| entry.key == "id") {
        entries.insert(0, left_out("id"));
    }
    DraftColumns { entries, omissions }
}
