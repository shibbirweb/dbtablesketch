//! Reads one column definition of `CREATE TABLE` or `ALTER TABLE ... ADD COLUMN` (IM-05.1;
//! `column-definition.ts` in the TypeScript core): the type with its params, arrays and enum
//! values, then nullability, the default with its kind, inline keys, `AUTO_INCREMENT`, identity
//! and serial columns, comments, checks and references.

use sqlparser::tokenizer::TokenWithSpan;

use super::SqlFlavor;
use super::schema_builder::{SqlSchemaBuilder, WrittenColumnType, WrittenForeignKey};
use super::sqlserver_columns::{
    accept_sqlserver_column_option, ends_sqlserver_default, read_sqlserver_column_type,
    read_sqlserver_computed_type,
};
use super::token_reader::{
    QualifiedName, TokenKind, TokenReader, is_symbol_token, kind_of, quote_of, split_at_commas,
    value_of,
};
use crate::model::{Check, Column, ColumnDefault, ColumnType, ReferentialAction, TypeParameter};
use crate::postgresql_names::quote_postgresql_type_name;

/// Words that may follow a type's first word and belong to its name.
fn type_name_continuations(first_word: &str) -> &'static [&'static str] {
    match first_word {
        "double" => &["PRECISION"],
        "character" | "char" | "nchar" | "bit" => &["VARYING"],
        "national" => &["CHARACTER", "CHAR", "VARCHAR"],
        "long" => &["VARCHAR", "VARBINARY"],
        _ => &[],
    }
}

/// Spellings that mean the same type, written the short way (06-data-model.md, Type catalog).
fn type_alias(spelled: &str) -> Option<&'static str> {
    Some(match spelled {
        "character varying"
        | "char varying"
        | "national character varying"
        | "national char varying"
        | "national varchar"
        | "nchar varying" => "varchar",
        "national character" | "national char" | "character" => "char",
        "bit varying" => "varbit",
        "timestamp without time zone" => "timestamp",
        "timestamp with time zone" => "timestamptz",
        "time without time zone" => "time",
        "time with time zone" => "timetz",
        _ => return None,
    })
}

/// PostgreSQL serial types: an integer type that counts up by itself.
fn serial_base_type(name: &str) -> Option<&'static str> {
    Some(match name {
        "smallserial" | "serial2" => "smallint",
        "serial" | "serial4" => "integer",
        "bigserial" | "serial8" => "bigint",
        _ => return None,
    })
}

/// The number types, whose quoted defaults are numbers.
pub const NUMERIC_TYPES: [&str; 19] = [
    "tinyint",
    "smallint",
    "mediumint",
    "int",
    "integer",
    "bigint",
    "int2",
    "int4",
    "int8",
    "decimal",
    "dec",
    "numeric",
    "fixed",
    "float",
    "float4",
    "float8",
    "double",
    "double precision",
    "real",
];

const REFERENTIAL_ACTIONS: [(&[&str], ReferentialAction); 5] = [
    (&["CASCADE"], ReferentialAction::Cascade),
    (&["RESTRICT"], ReferentialAction::Restrict),
    (&["SET", "NULL"], ReferentialAction::SetNull),
    (&["SET", "DEFAULT"], ReferentialAction::SetDefault),
    (&["NO", "ACTION"], ReferentialAction::NoAction),
];

/// Keywords that end a `DEFAULT` expression in a column definition.
pub const COLUMN_OPTION_WORDS: [&str; 23] = [
    "NOT",
    "NULL",
    "PRIMARY",
    "UNIQUE",
    "KEY",
    "AUTO_INCREMENT",
    "AUTOINCREMENT",
    "COMMENT",
    "COLLATE",
    "CHARACTER",
    "CHARSET",
    "REFERENCES",
    "CHECK",
    "CONSTRAINT",
    "GENERATED",
    "ON",
    "VISIBLE",
    "INVISIBLE",
    "COLUMN_FORMAT",
    "STORAGE",
    "SRID",
    "DEFAULT",
    "AS",
];

/// Words that start a SQLite column constraint, so the type's words end before them.
const SQLITE_COLUMN_CONSTRAINT_WORDS: [&str; 11] = [
    "CONSTRAINT",
    "PRIMARY",
    "NOT",
    "NULL",
    "UNIQUE",
    "CHECK",
    "DEFAULT",
    "COLLATE",
    "REFERENCES",
    "GENERATED",
    "AS",
];

/// A column's type as read, with what the column takes from it.
#[derive(Debug, Clone, PartialEq)]
pub struct ReadColumnType {
    /// The type and the enum name to look up.
    pub written: WrittenColumnType,
    /// A serial type: counts up by itself.
    pub is_serial: bool,
    /// `UNSIGNED`, or a MySQL serial.
    pub unsigned: bool,
    /// Whether the type itself says if the column takes null, as a type of SQL Server's can.
    pub nullable: Option<bool>,
}

/// A type that is never a serial, an array or an enum, as every one of SQLite and SQL Server.
pub fn plain_type(name: String, params: Vec<TypeParameter>) -> ReadColumnType {
    ReadColumnType {
        written: WrittenColumnType {
            column_type: ColumnType::Named {
                name,
                params,
                array_dims: 0,
                values: None,
            },
            enum_name: None,
        },
        is_serial: false,
        unsigned: false,
        nullable: None,
    }
}

/// Reads the type of a SQLite column: any run of words, then optional parameters. SQLite reads
/// the name by its affinity only, so it is kept as written, `unsigned` included.
fn read_sqlite_column_type(reader: &mut TokenReader<'_, '_>) -> Option<ReadColumnType> {
    let mut words = Vec::new();
    while reader.is_name() && !reader.is_any_word(&SQLITE_COLUMN_CONSTRAINT_WORDS) {
        words.push(reader.next_value()?.to_lowercase());
    }
    if words.is_empty() {
        return None;
    }
    let params = split_at_commas(reader.read_parenthesized().unwrap_or_default())
        .into_iter()
        .map(|part| match part {
            [token] if kind_of(&token.token) == TokenKind::Number => {
                TypeParameter::Number(javascript_number(&value_of(&token.token)))
            }
            _ => TypeParameter::Text(reader.text_of(part)),
        })
        .collect();
    Some(plain_type(words.join(" "), params))
}

/// A part of a type's name as the diagram keeps it, right after the name is read: one in quotes
/// that `PostgreSQL` would read as another without them keeps them (#461). `distance` is how many
/// tokens back the part is.
fn kept_type_name_part(reader: &TokenReader<'_, '_>, part: &str, distance: usize) -> String {
    if reader.flavor == SqlFlavor::PostgreSql && reader.is_quoted_before(distance) {
        quote_postgresql_type_name(part)
    } else {
        part.to_string()
    }
}

/// Reads the type of a column; `None` when the definition has none.
pub fn read_column_type(reader: &mut TokenReader<'_, '_>) -> Option<ReadColumnType> {
    if reader.flavor == SqlFlavor::Sqlite {
        return read_sqlite_column_type(reader);
    }
    let mut name_parts = reader.read_name_parts();
    let written_name = name_parts.pop()?;
    let schema = name_parts.pop();
    let kept_name = kept_type_name_part(reader, &written_name, 1);
    let kept_schema = schema
        .as_deref()
        .map(|schema| kept_type_name_part(reader, schema, 3));
    // A name that keeps its quotes is no alias, no `serial` and no first word of a longer name.
    let mut words = vec![if kept_name == written_name {
        written_name.to_lowercase()
    } else {
        kept_name.clone()
    }];
    let continuations = type_name_continuations(&words[0]);
    while reader.is_any_word(continuations)
        || (words[0] == "national" && reader.is_any_word(&["VARYING"]))
    {
        if let Some(word) = reader.next_value() {
            words.push(word.to_lowercase());
        }
    }
    let mut params = Vec::new();
    let mut values: Option<Vec<String>> = None;
    if let Some(inside) = reader.read_parenthesized() {
        for part in split_at_commas(inside) {
            let token = &part[0].token;
            if kind_of(token) == TokenKind::Number && part.len() == 1 {
                params.push(TypeParameter::Number(javascript_number(&value_of(token))));
            } else if kind_of(token) == TokenKind::String
                || (kind_of(token) == TokenKind::Quoted && quote_of(token) == "\"")
            {
                values
                    .get_or_insert_with(Vec::new)
                    .push(value_of(token).into_owned());
            } else {
                params.push(TypeParameter::Text(reader.text_of(part)));
            }
        }
    }
    if words[0] == "time" || words[0] == "timestamp" {
        for zone in [["WITH", "TIME", "ZONE"], ["WITHOUT", "TIME", "ZONE"]] {
            if reader.accept_words(&zone) {
                words.extend(zone.iter().map(|word| word.to_lowercase()));
            }
        }
    }
    let mut array_dimensions = 0;
    while reader.is_symbol("[") || reader.is_word(&["ARRAY"]) {
        // `text[]`, `int[3][3]` and the standard `int ARRAY[3]` are arrays.
        if reader.accept_words(&["ARRAY"]) {
            if reader.is_symbol("[") {
                reader.skip_one();
            }
        } else {
            reader.skip_one();
        }
        array_dimensions += 1;
    }
    let mut unsigned = false;
    while reader.is_any_word(&["UNSIGNED", "SIGNED", "ZEROFILL"]) {
        let word = reader.next_value().unwrap_or_default();
        unsigned = unsigned || word.eq_ignore_ascii_case("UNSIGNED");
    }
    let spelled = words.join(" ");
    let mut name = type_alias(&spelled).map_or(spelled, str::to_string);
    let is_mysql = reader.flavor == SqlFlavor::MySql;
    let is_serial = serial_base_type(&name).is_some() || (is_mysql && name == "serial");
    if is_serial {
        name = if is_mysql {
            "bigint".to_string()
        } else {
            serial_base_type(&name).unwrap_or("integer").to_string()
        };
        unsigned = unsigned || is_mysql;
    }
    let is_enum_or_set = values.is_some() && (name == "enum" || name == "set");
    let shown_name = match (&schema, kept_schema) {
        (Some(schema), Some(kept_schema)) if !reader.flavor.is_default_schema(schema) => {
            format!("{kept_schema}.{kept_name}")
        }
        _ => name,
    };
    let enum_name = (words.len() == 1 && params.is_empty()).then(|| QualifiedName {
        schema: schema.clone(),
        name: written_name.clone(),
    });
    Some(ReadColumnType {
        written: WrittenColumnType {
            column_type: ColumnType::Named {
                name: shown_name,
                params: if is_enum_or_set { Vec::new() } else { params },
                array_dims: array_dimensions,
                values: if is_enum_or_set { values } else { None },
            },
            enum_name,
        },
        is_serial,
        unsigned,
        nullable: None,
    })
}

/// A number as JavaScript's `Number(text)` reads a number token.
pub fn javascript_number(text: &str) -> f64 {
    text.parse::<f64>().unwrap_or(f64::NAN)
}

/// Reads `ON DELETE ...` and `ON UPDATE ...` after `REFERENCES`, in either order.
fn read_referential_actions(
    reader: &mut TokenReader<'_, '_>,
) -> (Option<ReferentialAction>, Option<ReferentialAction>) {
    let mut on_delete = None;
    let mut on_update = None;
    while !reader.is_at_end() {
        if reader.accept_words(&["MATCH"]) {
            reader.next_token();
            continue;
        }
        if reader.is_word(&["ON", "DELETE"]) || reader.is_word(&["ON", "UPDATE"]) {
            reader.next_token();
            let event = reader.next_value().unwrap_or_default().to_uppercase();
            let action = REFERENTIAL_ACTIONS
                .iter()
                .find(|(words, _)| reader.accept_words(words))
                .map(|(_, action)| *action);
            if event == "DELETE" {
                on_delete = action;
            } else {
                on_update = action;
            }
            continue;
        }
        if reader.accept_words(&["NOT", "DEFERRABLE"]) || reader.accept_words(&["DEFERRABLE"]) {
            continue;
        }
        if reader.accept_words(&["INITIALLY"]) {
            reader.next_token();
            continue;
        }
        break;
    }
    (on_delete, on_update)
}

/// Reads `REFERENCES table [(columns)] [MATCH ...] [ON DELETE ...] [ON UPDATE ...]`.
pub fn read_references(
    reader: &mut TokenReader<'_, '_>,
    from_columns: Vec<String>,
    name: Option<String>,
    line: u64,
) -> Option<WrittenForeignKey> {
    let to_table = reader.read_qualified_name()?;
    let to_columns = reader.read_parenthesized().map(|column_tokens| {
        split_at_commas(column_tokens)
            .into_iter()
            .map(|part| reader.reader_for(part).read_name().unwrap_or_default())
            .collect()
    });
    let (on_delete, on_update) = read_referential_actions(reader);
    Some(WrittenForeignKey {
        line,
        name,
        from_columns,
        to_table,
        to_columns,
        on_delete,
        on_update,
    })
}

/// A default as read: its value, and whether it makes the column count up (`nextval(...)`).
#[derive(Debug, Clone, PartialEq)]
pub struct ReadDefault {
    /// The default, `None` for none.
    pub value: Option<ColumnDefault>,
    /// Whether the column counts up.
    pub counts_up: bool,
}

/// Reads a default expression and works out its kind (06-data-model.md, Default).
pub fn read_default(reader: &mut TokenReader<'_, '_>, type_name: &str) -> ReadDefault {
    // The first token is always the value (`DEFAULT NULL`); words after `::` belong to the cast.
    let tokens = reader.read_expression(|next| {
        (next.is_any_word(&COLUMN_OPTION_WORDS) && !next.follows_symbol("::"))
            || ends_sqlserver_default(next)
    });
    default_from(tokens, reader, type_name)
}

/// The default the tokens write.
pub fn default_from(
    written: &[TokenWithSpan],
    reader: &TokenReader<'_, '_>,
    type_name: &str,
) -> ReadDefault {
    let tokens = without_outer_parentheses(written);
    let cast_at = tokens
        .iter()
        .position(|token| is_symbol_token(&token.token, "::"));
    let base = cast_at.map_or(tokens, |cast_at| &tokens[..cast_at]);
    let Some(first) = base.first() else {
        return ReadDefault {
            value: None,
            counts_up: false,
        };
    };
    if kind_of(&first.token) == TokenKind::Word
        && value_of(&first.token).eq_ignore_ascii_case("nextval")
    {
        return ReadDefault {
            value: None,
            counts_up: true,
        };
    }
    if base.len() == 1
        && let Some(literal) = literal_default(&first.token, reader, type_name)
    {
        return ReadDefault {
            value: Some(literal),
            counts_up: false,
        };
    }
    if base.len() == 2 && (is_symbol_token(&first.token, "-") || is_symbol_token(&first.token, "+"))
    {
        let number = &base[1].token;
        if kind_of(number) == TokenKind::Number && !value_of(number).starts_with("0x") {
            let sign = if is_symbol_token(&first.token, "-") {
                "-"
            } else {
                "+"
            };
            return ReadDefault {
                value: Some(ColumnDefault::Number {
                    value: javascript_number(&format!("{sign}{}", value_of(number))),
                }),
                counts_up: false,
            };
        }
    }
    ReadDefault {
        value: Some(ColumnDefault::Expression {
            value: reader.text_of(tokens),
        }),
        counts_up: false,
    }
}

/// Whether the text is `-?\d+(\.\d+)?`.
pub fn is_plain_decimal(text: &str) -> bool {
    let digits = text.strip_prefix('-').unwrap_or(text);
    let (whole, fraction) = match digits.split_once('.') {
        Some((whole, fraction)) => (whole, Some(fraction)),
        None => (digits, None),
    };
    let is_digits = |part: &str| !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit());
    is_digits(whole) && fraction.is_none_or(is_digits)
}

fn literal_default(
    token: &sqlparser::tokenizer::Token,
    reader: &TokenReader<'_, '_>,
    type_name: &str,
) -> Option<ColumnDefault> {
    let kind = kind_of(token);
    let is_string = (kind == TokenKind::String && !["b", "x", "$"].contains(&quote_of(token)))
        || (kind == TokenKind::Quoted
            && quote_of(token) == "\""
            && reader.flavor.reads_double_quoted_strings());
    let value = value_of(token);
    if is_string {
        // MySQL dumps quote numeric defaults (`DEFAULT '0'`); on a number column they are
        // numbers.
        if NUMERIC_TYPES.contains(&type_name) && is_plain_decimal(&value) {
            return Some(ColumnDefault::Number {
                value: javascript_number(&value),
            });
        }
        return Some(ColumnDefault::String {
            value: value.into_owned(),
        });
    }
    if kind == TokenKind::Number && !value.to_lowercase().starts_with("0x") {
        return Some(ColumnDefault::Number {
            value: javascript_number(&value),
        });
    }
    if kind == TokenKind::Word {
        if value.eq_ignore_ascii_case("NULL") {
            return Some(ColumnDefault::Null);
        }
        if value.eq_ignore_ascii_case("TRUE") || value.eq_ignore_ascii_case("FALSE") {
            return Some(ColumnDefault::Boolean {
                value: value.eq_ignore_ascii_case("TRUE"),
            });
        }
    }
    None
}

/// The tokens without parentheses around all of them: `((length > 0))` is `length > 0`.
pub fn without_outer_parentheses(tokens: &[TokenWithSpan]) -> &[TokenWithSpan] {
    let mut inner = tokens;
    while inner.len() >= 2
        && is_symbol_token(&inner[0].token, "(")
        && closing_parenthesis_of(inner) == Some(inner.len() - 1)
    {
        inner = &inner[1..inner.len() - 1];
    }
    inner
}

/// Where the first parenthesis of the tokens closes.
pub fn closing_parenthesis_of(tokens: &[TokenWithSpan]) -> Option<usize> {
    let mut depth = 0_i64;
    for (index, token) in tokens.iter().enumerate() {
        if is_symbol_token(&token.token, "(") {
            depth += 1;
        } else if is_symbol_token(&token.token, ")") {
            depth -= 1;
            if depth == 0 {
                return Some(index);
            }
        }
    }
    None
}

/// Reads the column options after the type; the column is changed in place.
fn read_column_options(
    reader: &mut TokenReader<'_, '_>,
    column: &mut Column,
    type_name: &str,
    table_position: usize,
    builder: &mut SqlSchemaBuilder,
) {
    let mut constraint_name: Option<String> = None;
    let owner = format!(
        "Column {}.{}",
        builder.table_mut(table_position).table.name,
        column.name
    );
    while !reader.is_at_end() {
        let line = reader.line();
        if reader.accept_words(&["CONSTRAINT"]) {
            constraint_name = reader.read_name();
            continue;
        }
        if reader.flavor == SqlFlavor::SqlServer
            && reader.is_word(&["FOREIGN", "KEY", "REFERENCES"])
        {
            // The words before REFERENCES may be left out, so the name of the constraint stays.
            reader.accept_words(&["FOREIGN", "KEY"]);
            continue;
        }
        if accept_sqlserver_column_option(reader, column) {
            // Taken: an identity, or an option with nothing to keep.
        } else if reader.accept_words(&["NOT", "NULL"]) {
            column.nullable = false;
        } else if reader.accept_words(&["NULL"]) {
            column.nullable = true;
        } else if reader.accept_words(&["DEFAULT"]) {
            let read = read_default(reader, type_name);
            column.default = read.value;
            column.auto_increment = column.auto_increment || read.counts_up;
        } else if reader.accept_words(&["PRIMARY", "KEY"]) || reader.accept_words(&["KEY"]) {
            column.primary_key = true;
            column.nullable = false;
            if reader.flavor == SqlFlavor::Sqlite && reader.is_any_word(&["ASC", "DESC"]) {
                reader.next_token();
            }
        } else if reader.accept_words(&["UNIQUE"]) {
            reader.accept_words(&["KEY"]);
            column.unique = true;
        } else if reader.accept_words(&["AUTO_INCREMENT"])
            || reader.accept_words(&["AUTOINCREMENT"])
        {
            column.auto_increment = true;
        } else if reader.accept_words(&["COMMENT"]) {
            column.comment = reader.read_string().unwrap_or_default();
        } else if reader.accept_words(&["COLLATE"])
            || reader.accept_words(&["CHARSET"])
            || reader.accept_words(&["CHARACTER", "SET"])
        {
            reader.next_token();
        } else if reader.accept_words(&["REFERENCES"]) {
            if let Some(foreign_key) = read_references(
                reader,
                vec![column.name.clone()],
                constraint_name.clone(),
                line,
            ) {
                builder
                    .table_mut(table_position)
                    .foreign_keys
                    .push(foreign_key);
            }
        } else if reader.accept_words(&["CHECK"]) {
            reader.accept_words(&["NOT", "FOR", "REPLICATION"]);
            let expression = reader
                .read_parenthesized()
                .map(|expression| reader.text_of(without_outer_parentheses(expression)));
            if let Some(expression) = expression.filter(|expression| !expression.is_empty()) {
                column.checks.push(Check {
                    id: builder.make_id(),
                    name: constraint_name.clone(),
                    expression,
                });
            }
            skip_check_options(reader);
        } else if reader.accept_words(&["GENERATED"]) {
            read_generated(reader, column, builder, line);
        } else if reader.is_word(&["AS"])
            && reader
                .peek(1)
                .is_some_and(|token| is_symbol_token(&token.token, "("))
        {
            reader.next_token();
            warn_computed(reader, column, builder, line);
        } else if accept_conflict_clause(reader, builder, &owner) {
            // Taken and warned about.
        } else if reader.is_word(&["ON", "UPDATE"]) {
            reader.next_token();
            reader.next_token();
            let expression = reader.read_until(|next| next.is_any_word(&COLUMN_OPTION_WORDS));
            builder.warn(
                line,
                format!(
                    "{owner}: ON UPDATE {} is not kept",
                    reader.text_of(expression)
                ),
            );
        } else if reader.is_any_word(&["VISIBLE", "INVISIBLE", "ENFORCED"]) {
            reader.next_token();
        } else if reader.is_any_word(&["COLUMN_FORMAT", "STORAGE", "SRID", "COMPRESSION"]) {
            reader.next_token();
            reader.next_token();
        } else {
            let unknown = reader.read_until(|next| next.is_any_word(&COLUMN_OPTION_WORDS));
            let skipped = if unknown.is_empty() {
                reader
                    .next_token()
                    .map(std::slice::from_ref)
                    .unwrap_or_default()
            } else {
                unknown
            };
            builder.warn(
                line,
                format!(
                    "{owner}: {} was not understood and is left out",
                    reader.text_of(skipped)
                ),
            );
        }
        constraint_name = None;
    }
}

/// Takes SQLite's `ON CONFLICT <action>` after a constraint and warns that `owner`, a table or
/// `Column table.column`, does not keep it; false when none comes next.
pub fn accept_conflict_clause(
    reader: &mut TokenReader<'_, '_>,
    builder: &mut SqlSchemaBuilder,
    owner: &str,
) -> bool {
    let line = reader.line();
    if reader.flavor != SqlFlavor::Sqlite || !reader.accept_words(&["ON", "CONFLICT"]) {
        return false;
    }
    let action = reader.next_value().unwrap_or_default().to_uppercase();
    builder.warn(line, format!("{owner}: ON CONFLICT {action} is not kept"));
    true
}

/// `GENERATED { ALWAYS | BY DEFAULT } AS IDENTITY [(...)]` or a computed column.
fn read_generated(
    reader: &mut TokenReader<'_, '_>,
    column: &mut Column,
    builder: &mut SqlSchemaBuilder,
    line: u64,
) {
    if !reader.accept_words(&["ALWAYS"]) {
        reader.accept_words(&["BY", "DEFAULT"]);
    }
    if reader.accept_words(&["AS", "IDENTITY"]) {
        reader.read_parenthesized();
        column.auto_increment = true;
        column.nullable = false;
        return;
    }
    if reader.accept_words(&["AS"]) {
        warn_computed(reader, column, builder, line);
    }
}

fn warn_computed(
    reader: &mut TokenReader<'_, '_>,
    column: &Column,
    builder: &mut SqlSchemaBuilder,
    line: u64,
) {
    let expression = reader.read_parenthesized().unwrap_or_default();
    if reader.is_any_word(&["STORED", "VIRTUAL", "PERSISTENT"]) {
        reader.next_token();
    }
    builder.warn(
        line,
        format!(
            "Column {} is computed from ({}); it is imported as a plain column",
            column.name,
            reader.text_of(expression)
        ),
    );
}

/// `CHECK (...) [NOT] ENFORCED`, `NO INHERIT`, `NOT VALID`: options with nothing to keep.
pub fn skip_check_options(reader: &mut TokenReader<'_, '_>) {
    while reader.accept_words(&["NOT", "ENFORCED"])
        || reader.accept_words(&["ENFORCED"])
        || reader.accept_words(&["NO", "INHERIT"])
        || reader.accept_words(&["NOT", "VALID"])
    {}
}

/// Reads what a column holds; SQL Server writes an expression for a computed one, and no type.
fn read_type_of_column(
    reader: &mut TokenReader<'_, '_>,
    column_name: &str,
    table_position: usize,
    builder: &mut SqlSchemaBuilder,
) -> Option<ReadColumnType> {
    if reader.flavor != SqlFlavor::SqlServer {
        return read_column_type(reader);
    }
    let table_name = &builder.table_mut(table_position).table.name;
    let column_label = format!("{table_name}.{column_name}");
    if reader.is_word(&["AS"]) {
        Some(read_sqlserver_computed_type(reader, builder, &column_label))
    } else {
        read_sqlserver_column_type(reader, builder, &column_label)
    }
}

/// Reads a whole column definition into the table; false when it is not one.
pub fn read_column_definition(
    reader: &mut TokenReader<'_, '_>,
    table_position: usize,
    builder: &mut SqlSchemaBuilder,
) -> bool {
    let name_line = reader.line();
    let Some(name) = reader.read_name() else {
        return false;
    };
    let read_type = match read_type_of_column(reader, &name, table_position, builder) {
        Some(read_type) => read_type,
        None => {
            let table_name = builder.table_mut(table_position).table.name.clone();
            if reader.flavor != SqlFlavor::Sqlite {
                builder.warn(
                    reader.line(),
                    format!("Column {table_name}.{name} has no type; it was not imported"),
                );
                return false;
            }
            // SQLite gives a column without a type blob affinity.
            builder.warn(
                name_line,
                format!(
                    "Column {table_name}.{name} has no type; it was imported as blob, which SQLite treats the same"
                ),
            );
            plain_type("blob".to_string(), Vec::new())
        }
    };
    let is_mysql = reader.flavor == SqlFlavor::MySql;
    let type_name = match &read_type.written.column_type {
        ColumnType::Named { name, .. } => name.clone(),
        ColumnType::NamedEnum { .. } => String::new(),
    };
    let mut column = Column {
        id: builder.make_id(),
        name,
        column_type: read_type.written.column_type,
        nullable: read_type.nullable.unwrap_or(!read_type.is_serial),
        primary_key: false,
        unique: read_type.is_serial && is_mysql,
        auto_increment: read_type.is_serial,
        identity: None,
        unsigned: read_type.unsigned,
        default: None,
        checks: Vec::new(),
        comment: String::new(),
    };
    read_column_options(reader, &mut column, &type_name, table_position, builder);
    let imported = builder.table_mut(table_position);
    if let Some(enum_name) = read_type.written.enum_name {
        imported.enum_names.insert(column.id.clone(), enum_name);
    }
    imported.table.columns.push(column);
    true
}
