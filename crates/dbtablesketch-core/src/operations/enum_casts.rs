//! The cast at the end of a default (`'pending'::order_status`) follows its enum's new name, and
//! goes when the enum becomes values on the column (`enum-casts.ts` in the TypeScript core). Only
//! that cast is read, as databases write it; a cast deeper in the expression is a person's text
//! and is kept.

use super::OperationContext;
use crate::export::sql::{PostgreSqlDialect, SqlDialect};
use crate::model::{ColumnDefault, ColumnType, Enum, Id, Schema};

/// The schema `PostgreSQL` gives objects without one.
const DEFAULT_SCHEMA_NAME: &str = "public";

/// An enum's name with its schema's, none in the default schema.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct EnumTypeName {
    pub schema_name: Option<String>,
    pub name: String,
}

impl EnumTypeName {
    pub(crate) fn of(named_enum: &Enum, schemas: &[Schema]) -> Self {
        let schema_name = named_enum
            .schema_id
            .as_ref()
            .and_then(|schema_id| schemas.iter().find(|candidate| candidate.id == *schema_id))
            .map(|namespace| namespace.name.clone());
        Self {
            schema_name,
            name: named_enum.name.clone(),
        }
    }
}

/// The cast that ends an expression: `start` up to the type's name, the names, and the `end`
/// after them (`[]` and blanks).
struct CastAtEnd<'text> {
    start: &'text str,
    schema_name: Option<String>,
    name: String,
    end: &'text str,
}

fn without_leading_blanks(text: &str) -> &str {
    text.trim_start_matches([' ', '\t', '\r', '\n'])
}

/// The name at the start of `text` and the text after it. A quoted name is read as it is, a bare
/// one in lower case.
fn read_name(text: &str) -> Option<(String, &str)> {
    if let Some(quoted) = text.strip_prefix('"') {
        let mut name = String::new();
        let mut rest = quoted;
        loop {
            let (part, after_quote) = rest.split_once('"')?;
            name.push_str(part);
            let Some(after_pair) = after_quote.strip_prefix('"') else {
                return (!name.is_empty()).then_some((name, after_quote));
            };
            name.push('"');
            rest = after_pair;
        }
    }
    let is_name_start =
        |letter: char| letter.is_ascii_alphabetic() || letter == '_' || !letter.is_ascii();
    if !text.starts_with(is_name_start) {
        return None;
    }
    let length = text
        .find(|letter: char| !(is_name_start(letter) || letter.is_ascii_digit() || letter == '$'))
        .unwrap_or(text.len());
    let (name, rest) = text.split_at(length);
    Some((name.to_ascii_lowercase(), rest))
}

/// Whether the text is only array brackets (`[]`, `[3]`) and blanks.
fn is_array_suffix(text: &str) -> bool {
    let mut rest = without_leading_blanks(text);
    while let Some(after_bracket) = rest.strip_prefix('[') {
        let after_size = after_bracket.trim_start_matches(|letter: char| letter.is_ascii_digit());
        let Some(after_array) = after_size.strip_prefix(']') else {
            return false;
        };
        rest = without_leading_blanks(after_array);
    }
    rest.is_empty()
}

/// The cast when everything after `position`, just past a `::`, is a type's name.
fn read_cast(expression: &str, position: usize) -> Option<CastAtEnd<'_>> {
    let written_type = without_leading_blanks(&expression[position..]);
    let start = &expression[..expression.len() - written_type.len()];
    let (first_name, after_first) = read_name(written_type)?;
    let (schema_name, name, end) = match without_leading_blanks(after_first).strip_prefix('.') {
        Some(after_dot) => {
            let (name, end) = read_name(without_leading_blanks(after_dot))?;
            (Some(first_name), name, end)
        }
        None => (None, first_name, after_first),
    };
    is_array_suffix(end).then_some(CastAtEnd {
        start,
        schema_name,
        name,
        end,
    })
}

fn cast_at_end(expression: &str) -> Option<CastAtEnd<'_>> {
    expression
        .rmatch_indices("::")
        .find_map(|(position, colons)| read_cast(expression, position + colons.len()))
}

/// The cast at the expression's end when it names this enum (`castToEnum`).
fn cast_to_enum<'text>(
    expression: &'text str,
    enum_name: &EnumTypeName,
) -> Option<CastAtEnd<'text>> {
    let schema_name = enum_name
        .schema_name
        .as_deref()
        .unwrap_or(DEFAULT_SCHEMA_NAME);
    cast_at_end(expression).filter(|cast| {
        cast.name == enum_name.name
            && cast
                .schema_name
                .as_deref()
                .is_none_or(|written| written == schema_name)
    })
}

/// The schema to write before the new name.
fn new_schema_name<'name>(
    is_schema_written: bool,
    before: &EnumTypeName,
    after: &'name EnumTypeName,
) -> Option<&'name str> {
    let new_schema = after.schema_name.as_deref();
    match (is_schema_written, before.schema_name.is_none()) {
        // A bare name was the whole name of an enum without a schema, so it takes the new schema.
        (false, true) | (true, false) => new_schema,
        // An enum with a schema was found on the search path and stays bare.
        (false, false) => None,
        (true, true) => new_schema.or(Some(DEFAULT_SCHEMA_NAME)),
    }
}

/// The expression with the enum's new name in the cast at its end, or none when it has no such
/// cast or the name is the same (`defaultWithRenamedEnum`).
fn default_with_renamed_enum(
    expression: &str,
    before: &EnumTypeName,
    after: &EnumTypeName,
) -> Option<String> {
    if before == after {
        return None;
    }
    let cast = cast_to_enum(expression, before)?;
    let prefix = new_schema_name(cast.schema_name.is_some(), before, after)
        .map_or(String::new(), |schema_name| {
            format!("{}.", PostgreSqlDialect.quote_name(schema_name))
        });
    let name = PostgreSqlDialect.quote_name(&after.name);
    Some(format!("{}{prefix}{name}{}", cast.start, cast.end))
}

/// The column's default after its enum's new name, or none when it stays as it is
/// (`columnDefaultWithRenamedEnum`).
pub(crate) fn column_default_with_renamed_enum(
    column_default: Option<&ColumnDefault>,
    before: &EnumTypeName,
    after: &EnumTypeName,
) -> Option<ColumnDefault> {
    let Some(ColumnDefault::Expression { value }) = column_default else {
        return None;
    };
    default_with_renamed_enum(value, before, after).map(|value| ColumnDefault::Expression { value })
}

/// Writes the enum's new name in the defaults of the columns that use it
/// (`renameEnumInDefaults`).
pub(crate) fn rename_enum_in_defaults(
    context: &mut OperationContext<'_>,
    enum_id: &Id,
    before: &EnumTypeName,
    after: &EnumTypeName,
) {
    let mut new_defaults = Vec::new();
    for (table_position, table) in context.document.schema.tables.iter().enumerate() {
        for (column_position, column) in table.columns.iter().enumerate() {
            if !matches!(&column.column_type, ColumnType::NamedEnum { enum_id: used, .. } if used == enum_id)
            {
                continue;
            }
            let new_default =
                column_default_with_renamed_enum(column.default.as_ref(), before, after);
            if new_default.is_some() {
                new_defaults.push((table_position, column_position, new_default));
                context.change.touch([table.id.as_str()]);
            }
        }
    }
    for (table_position, column_position, new_default) in new_defaults {
        context.recorder.replace(
            context.document,
            move |document| {
                &mut document.schema.tables[table_position].columns[column_position].default
            },
            new_default,
        );
    }
}

/// What becomes of a default whose enum goes (`defaultWithoutEnum`).
#[derive(Debug, Clone, PartialEq)]
pub(crate) enum DefaultWithoutEnum {
    /// It has no cast to the enum.
    Unchanged,
    /// It was a text with only the enum's cast, and becomes the plain text.
    Text(ColumnDefault),
    /// Another expression, an array's too, that ends with the cast: it is kept.
    KeepsCast,
}

/// The text when `start`, up to the type's name, is one text in single quotes and the `::` of its
/// cast.
fn only_text(start: &str) -> Option<String> {
    const BLANKS: [char; 4] = [' ', '\t', '\r', '\n'];
    let quoted = start
        .trim_end_matches(BLANKS)
        .strip_suffix("::")?
        .trim_matches(BLANKS);
    let text = quoted.strip_prefix('\'')?.strip_suffix('\'')?;
    let without_pairs = text.replace("''", "");
    (!without_pairs.contains('\'')).then(|| text.replace("''", "'"))
}

/// A default whose enum goes: a text with only the enum's cast becomes the plain text.
pub(crate) fn default_without_enum(
    column_default: Option<&ColumnDefault>,
    enum_name: &EnumTypeName,
) -> DefaultWithoutEnum {
    let Some(ColumnDefault::Expression { value }) = column_default else {
        return DefaultWithoutEnum::Unchanged;
    };
    let Some(cast) = cast_to_enum(value, enum_name) else {
        return DefaultWithoutEnum::Unchanged;
    };
    if cast.end.contains('[') {
        return DefaultWithoutEnum::KeepsCast;
    }
    only_text(cast.start).map_or(DefaultWithoutEnum::KeepsCast, |value| {
        DefaultWithoutEnum::Text(ColumnDefault::String { value })
    })
}
