//! What only SQL Server writes in a column or a key (DB-15.4; `sqlserver-columns.ts` in the
//! TypeScript core): types named in brackets and types the script makes itself, computed columns
//! without a type, identities, and the options that say how the server stores or protects a column,
//! which a diagram has no place for.

use sqlparser::tokenizer::TokenWithSpan;

use super::SqlFlavor;
use super::column_definition::{
    ReadColumnType, closing_parenthesis_of, javascript_number, plain_type,
    without_outer_parentheses,
};
use super::schema_builder::SqlSchemaBuilder;
use super::token_reader::{
    TokenKind, TokenReader, is_symbol_token, kind_of, split_at_commas, value_of,
};
use crate::model::{Column, ColumnType, Identity, TypeParameter};

/// Words that may follow the start of a type's name and belong to it.
fn type_name_continuations(name: &str) -> &'static [&'static str] {
    match name {
        "double" => &["PRECISION"],
        "character" | "char" | "binary" | "national character" | "national char" => &["VARYING"],
        "national" => &["CHARACTER", "CHAR", "TEXT"],
        _ => &[],
    }
}

/// The synonyms of several words (Microsoft's Data type synonyms), written the short way.
fn type_synonym(name: &str) -> Option<&'static str> {
    Some(match name {
        "character" => "char",
        "character varying" | "char varying" => "varchar",
        "binary varying" => "varbinary",
        "national character" | "national char" => "nchar",
        "national character varying" | "national char varying" => "nvarchar",
        "national text" => "ntext",
        _ => return None,
    })
}

/// Words that end the default of a column, beside those of every dialect.
const WORDS_AFTER_DEFAULT: [&str; 7] = [
    "IDENTITY",
    "ROWGUIDCOL",
    "SPARSE",
    "PERSISTED",
    "MASKED",
    "FOREIGN",
    "WITH",
];

/// Words that end the expression of a computed column; `NOT` and `NULL` may be part of it.
const WORDS_AFTER_COMPUTED: [&str; 7] = [
    "PERSISTED",
    "CONSTRAINT",
    "PRIMARY",
    "UNIQUE",
    "CHECK",
    "FOREIGN",
    "REFERENCES",
];

/// Options of one word that change nothing in a diagram.
const STORAGE_WORDS: [&str; 7] = [
    "ROWGUIDCOL",
    "SPARSE",
    "PERSISTED",
    "FILESTREAM",
    "HIDDEN",
    "MASKED",
    "ENCRYPTED",
];

/// Whether a SQL Server default ends here; `FOR` names its column, but not in `NEXT VALUE FOR`.
pub fn ends_sqlserver_default(reader: &TokenReader<'_, '_>) -> bool {
    reader.flavor == SqlFlavor::SqlServer
        && (reader.is_any_word(&WORDS_AFTER_DEFAULT)
            || (reader.is_word(&["FOR"]) && !reader.follows_word("VALUE")))
}

/// Skips `CLUSTERED` or `NONCLUSTERED [HASH]`: a diagram does not say how a key is stored.
pub fn skip_clustering(reader: &mut TokenReader<'_, '_>) {
    if reader.flavor == SqlFlavor::SqlServer
        && (reader.accept_words(&["CLUSTERED"]) || reader.accept_words(&["NONCLUSTERED"]))
    {
        reader.accept_words(&["HASH"]);
    }
}

/// The type's parameters: `max` in lower case (DB-15.2), numbers, else the text as written.
fn read_type_params(reader: &mut TokenReader<'_, '_>) -> Vec<TypeParameter> {
    split_at_commas(reader.read_parenthesized().unwrap_or_default())
        .into_iter()
        .map(|part| match part {
            [token] if kind_of(&token.token) == TokenKind::Number => {
                TypeParameter::Number(javascript_number(&value_of(&token.token)))
            }
            [token] if value_of(&token.token).eq_ignore_ascii_case("max") => {
                TypeParameter::Text("max".to_string())
            }
            _ => TypeParameter::Text(reader.text_of(part)),
        })
        .collect()
}

/// The parameters as the log shows them, with `separator` between two.
fn params_text(params: &[TypeParameter], separator: &str) -> String {
    let texts: Vec<String> = params
        .iter()
        .map(|param| match param {
            TypeParameter::Number(number) => number.to_string(),
            TypeParameter::Text(text) => text.clone(),
        })
        .collect();
    texts.join(separator)
}

/// Reads a type of one or two names, `[sys].[geography]` or `[dbo].[Phone]`; `None` when none comes.
pub fn read_sqlserver_column_type(
    reader: &mut TokenReader<'_, '_>,
    builder: &mut SqlSchemaBuilder,
    column_label: &str,
) -> Option<ReadColumnType> {
    let line = reader.line();
    let written = reader.read_qualified_name()?;
    let is_system_type = written
        .schema
        .as_deref()
        .is_some_and(|schema| schema.eq_ignore_ascii_case("sys"));
    if !is_system_type && let Some(script_type) = builder.find_script_type(&written) {
        let mut read = plain_type(String::new(), Vec::new());
        read.written.column_type = script_type.column_type.clone();
        read.nullable = Some(script_type.nullable);
        return Some(read);
    }
    let mut name = written.name.to_lowercase();
    while reader.is_any_word(type_name_continuations(&name)) {
        let word = reader.next_value().unwrap_or_default().to_lowercase();
        name = format!("{name} {word}");
    }
    if let Some(short_name) = type_synonym(&name) {
        name = short_name.to_string();
    }
    if name == "sysname" {
        // The server's own name for this type, never null.
        let mut read = plain_type("nvarchar".to_string(), vec![TypeParameter::Number(128.0)]);
        read.nullable = Some(false);
        return Some(read);
    }
    let params = read_type_params(reader);
    if let Some(schema) = &written.schema
        && !is_system_type
        && !reader.flavor.is_default_schema(schema)
    {
        return Some(plain_type(format!("{schema}.{}", written.name), params));
    }
    if name == "xml" && !params.is_empty() {
        builder.warn(
            line,
            format!(
                "Column {column_label}: the XML schema {} is not kept",
                params_text(&params, ", ")
            ),
        );
        return Some(plain_type(name, Vec::new()));
    }
    Some(plain_type(name, params))
}

/// The type an expression is turned into by one `CONVERT(type, ...)` or `CAST(... AS type)`.
fn converted_type(
    reader: &TokenReader<'_, '_>,
    expression: &[TokenWithSpan],
    builder: &mut SqlSchemaBuilder,
    column_label: &str,
) -> Option<ReadColumnType> {
    let (first, call) = expression.split_first()?;
    if !is_symbol_token(&call.first()?.token, "(")
        || closing_parenthesis_of(call) != Some(call.len() - 1)
    {
        return None;
    }
    let inside = &call[1..call.len() - 1];
    let call_name = value_of(&first.token).to_uppercase();
    let mut type_reader = match call_name.as_str() {
        "CONVERT" | "TRY_CONVERT" => reader.reader_for(split_at_commas(inside).first()?),
        "CAST" | "TRY_CAST" => {
            let mut type_reader = reader.reader_for(inside);
            type_reader.read_until(|next| next.is_word(&["AS"]));
            type_reader.next_token();
            type_reader
        }
        _ => return None,
    };
    read_sqlserver_column_type(&mut type_reader, builder, column_label)
}

/// Reads `AS expression` of a computed column. A diagram has no computed columns, so it becomes a
/// plain one with a warning. The script does not write its type; when the expression does not name
/// one either, it is `sql_variant`, which holds a value of almost any type.
pub fn read_sqlserver_computed_type(
    reader: &mut TokenReader<'_, '_>,
    builder: &mut SqlSchemaBuilder,
    column_label: &str,
) -> ReadColumnType {
    let line = reader.line();
    reader.next_token();
    let expression = without_outer_parentheses(
        reader.read_expression(|next| next.is_any_word(&WORDS_AFTER_COMPUTED)),
    );
    let converted = converted_type(reader, expression, builder, column_label);
    let type_note = if converted.is_some() {
        ""
    } else {
        " of type sql_variant, since the script does not write its type"
    };
    builder.warn(
        line,
        format!(
            "Column {column_label} is computed from ({}); it is imported as a plain column{type_note}",
            reader.text_of(expression)
        ),
    );
    let mut read = converted.unwrap_or_else(|| plain_type("sql_variant".to_string(), Vec::new()));
    read.nullable = Some(true);
    read
}

/// Reads a number with its sign, as an identity's seed and increment have it; 1 when none is
/// written.
fn signed_number(tokens: Option<&&[TokenWithSpan]>) -> f64 {
    let text: String = tokens
        .into_iter()
        .flat_map(|tokens| tokens.iter())
        .map(|token| value_of(&token.token))
        .collect();
    text.parse().unwrap_or(1.0)
}

/// Skips where and how the server stores a key: `WITH (...)`, `WITH FILLFACTOR = 80`,
/// `ON [PRIMARY]`.
fn skip_storage(reader: &mut TokenReader<'_, '_>) -> bool {
    if reader.is_any_word(&["CLUSTERED", "NONCLUSTERED"]) {
        skip_clustering(reader);
        return true;
    }
    if reader.accept_words(&["WITH"]) {
        if reader.accept_words(&["FILLFACTOR"]) {
            reader.accept_symbol("=");
        }
        reader.skip_one();
        return true;
    }
    if reader.accept_words(&["ON"]) {
        reader.read_name();
        reader.read_parenthesized();
        return true;
    }
    false
}

/// Takes an identity (`IDENTITY(seed, increment)`, 1 and 1 when not written) or an option a diagram
/// does not keep; false when the next words are neither.
pub fn accept_sqlserver_column_option(
    reader: &mut TokenReader<'_, '_>,
    column: &mut Column,
) -> bool {
    if reader.flavor != SqlFlavor::SqlServer {
        return false;
    }
    if reader.accept_words(&["IDENTITY"]) {
        let parts = split_at_commas(reader.read_parenthesized().unwrap_or_default());
        column.identity = Some(Identity {
            seed: signed_number(parts.first()),
            increment: signed_number(parts.get(1)),
        });
        column.auto_increment = true;
        column.nullable = false;
        return true;
    }
    if reader.accept_words(&["NOT", "FOR", "REPLICATION"]) {
        return true;
    }
    if reader.accept_words(&["GENERATED", "ALWAYS", "AS"]) {
        // `ROW START` or `ROW END`: the period of a versioned table.
        reader.next_token();
        reader.next_token();
        return true;
    }
    if reader.is_any_word(&STORAGE_WORDS) {
        reader.next_token();
        return true;
    }
    skip_storage(reader)
}

/// The type as the log shows it: `nvarchar(50)`.
pub fn written_type_text(column_type: &ColumnType) -> String {
    match column_type {
        ColumnType::Named { name, params, .. } if !params.is_empty() => {
            format!("{name}({})", params_text(params, ","))
        }
        ColumnType::Named { name, .. } => name.clone(),
        ColumnType::NamedEnum { .. } => String::new(),
    }
}
