//! Reads table-level keys and indexes of `CREATE TABLE` and `ALTER TABLE ... ADD` (IM-05.1,
//! IM-05.2; `table-constraint.ts` in the TypeScript core): primary keys, unique keys, plain,
//! full-text and spatial indexes, foreign keys and checks, with an optional `CONSTRAINT name` in
//! front.

use sqlparser::tokenizer::TokenWithSpan;

use super::SqlFlavor;
use super::column_definition::{
    accept_conflict_clause, default_from, javascript_number, read_references, skip_check_options,
    without_outer_parentheses,
};
use super::schema_builder::{
    SqlSchemaBuilder, WrittenIndex, WrittenIndexPart, find_column_position,
};
use super::sqlserver_columns::{ends_sqlserver_default, skip_clustering};
use super::token_reader::{
    TokenKind, TokenReader, has_value, is_symbol_token, is_word_token, kind_of, split_at_commas,
    value_of,
};
use crate::model::{Check, ColumnType, IndexKind, SortOrder, Table};

/// Words that start a table-level key, index or check rather than a column, in each dialect.
/// MySQL reserves all of its words; PostgreSQL has no `KEY`, `INDEX`, `FULLTEXT` or `SPATIAL`
/// keys, so there they are plain column names that pg_dump writes unquoted. SQLite has only the
/// words every dialect has. SQL Server's `DEFAULT ... FOR column` is one only when a table is
/// altered.
fn table_constraint_words(flavor: SqlFlavor) -> &'static [&'static str] {
    match flavor {
        SqlFlavor::MySql => &[
            "CONSTRAINT",
            "PRIMARY",
            "UNIQUE",
            "KEY",
            "INDEX",
            "FULLTEXT",
            "SPATIAL",
            "FOREIGN",
            "CHECK",
            "LIKE",
        ],
        SqlFlavor::PostgreSql => &[
            "CONSTRAINT",
            "PRIMARY",
            "UNIQUE",
            "FOREIGN",
            "CHECK",
            "EXCLUDE",
            "LIKE",
        ],
        SqlFlavor::Sqlite => &["CONSTRAINT", "PRIMARY", "UNIQUE", "FOREIGN", "CHECK"],
        SqlFlavor::SqlServer => &[
            "CONSTRAINT",
            "PRIMARY",
            "UNIQUE",
            "FOREIGN",
            "CHECK",
            "INDEX",
            "DEFAULT",
            "PERIOD",
        ],
    }
}

/// Whether the next tokens start a table-level key, index or check rather than a column.
pub fn starts_table_constraint(reader: &TokenReader<'_, '_>) -> bool {
    if !reader.is_any_word(table_constraint_words(reader.flavor)) {
        return false;
    }
    // PostgreSQL does not reserve EXCLUDE either: `exclude boolean` is a column.
    if reader.is_word(&["EXCLUDE"]) {
        return reader.is_word(&["EXCLUDE", "USING"])
            || reader
                .peek(1)
                .is_some_and(|token| is_symbol_token(&token.token, "("));
    }
    // Nor does SQL Server reserve PERIOD, which names the columns of a versioned table.
    if reader.is_word(&["PERIOD"]) {
        return reader.is_word(&["PERIOD", "FOR"]);
    }
    true
}

/// Reads `USING method` (both dialects write it before or after the parts).
fn read_method(reader: &mut TokenReader<'_, '_>) -> Option<String> {
    if reader.accept_words(&["USING"]) {
        return reader.next_value().map(|method| method.to_lowercase());
    }
    None
}

/// Whether the text is `[1-9][0-9]*`.
fn is_positive_whole_number(text: &str) -> bool {
    text.bytes()
        .next()
        .is_some_and(|first| (b'1'..=b'9').contains(&first))
        && text.bytes().all(|byte| byte.is_ascii_digit())
}

/// Reads the parts of an index: columns (with a MySQL prefix length) or expressions.
pub fn read_index_parts(
    reader: &TokenReader<'_, '_>,
    inside: &[TokenWithSpan],
) -> Vec<WrittenIndexPart> {
    split_at_commas(inside)
        .into_iter()
        .map(|part| {
            let mut part_reader = reader.reader_for(part);
            let order_at = part.iter().position(|token| {
                kind_of(&token.token) == TokenKind::Word
                    && (has_value(&token.token, "ASC") || has_value(&token.token, "DESC"))
            });
            let order = match order_at {
                Some(order_at) if has_value(&part[order_at].token, "DESC") => SortOrder::Desc,
                _ => SortOrder::Asc,
            };
            // `name(10)`: a MySQL prefix length, still the column.
            let has_prefix_length = part.len() >= 4
                && is_symbol_token(&part[1].token, "(")
                && kind_of(&part[2].token) == TokenKind::Number
                && is_symbol_token(&part[3].token, ")");
            let is_plain_column = part_reader.is_name()
                && (part.len() == 1
                    || kind_of(&part[1].token) == TokenKind::Word
                    || has_prefix_length);
            if is_plain_column {
                let column_name = part_reader.read_name().unwrap_or_default();
                let prefix_length = part
                    .get(2)
                    .map(|token| value_of(&token.token).into_owned())
                    .unwrap_or_default();
                let length = (has_prefix_length && is_positive_whole_number(&prefix_length))
                    .then(|| javascript_number(&prefix_length));
                return WrittenIndexPart::Column {
                    column_name,
                    order,
                    length,
                };
            }
            let expression_tokens = order_at.map_or(part, |order_at| &part[..order_at]);
            let mut expression = reader.text_of(expression_tokens);
            if expression.starts_with('(') && expression.ends_with(')') && expression.len() >= 2 {
                expression = expression[1..expression.len() - 1].trim().to_string();
            }
            WrittenIndexPart::Expression { expression, order }
        })
        .collect()
}

/// Whether the condition only leaves out the rows with a null in the index's own columns. A unique
/// index of SQL Server says with it what a unique key says in the other databases (DB-15.7).
fn leaves_out_only_nulls(
    reader: &TokenReader<'_, '_>,
    condition: &[TokenWithSpan],
    parts: &[WrittenIndexPart],
    table: &Table,
) -> bool {
    let mut condition_reader = reader.reader_for(without_outer_parentheses(condition));
    let mut without_nulls: Vec<Option<usize>> = Vec::new();
    loop {
        let name = condition_reader.read_name().unwrap_or_default();
        without_nulls.push(find_column_position(table, &name));
        if !condition_reader.accept_words(&["IS", "NOT", "NULL"]) {
            return false;
        }
        if !condition_reader.accept_words(&["AND"]) {
            break;
        }
    }
    let columns: Vec<Option<usize>> = parts
        .iter()
        .map(|part| match part {
            WrittenIndexPart::Column { column_name, .. } => {
                find_column_position(table, column_name)
            }
            WrittenIndexPart::Expression { .. } => None,
        })
        .collect();
    condition_reader.is_at_end()
        && without_nulls
            .iter()
            .all(|column| column.is_some() && columns.contains(column))
        && columns.iter().all(|column| {
            column.is_some_and(|position| {
                without_nulls.contains(column) || !table.columns[position].nullable
            })
        })
}

/// Reads the condition of an index on some of the rows, after its `WHERE`, and gives the kind the
/// index has without it. A condition that is not kept has a warning, and the index is no longer
/// unique then: a unique key would refuse rows the database takes; a plain index only promises less.
pub fn read_index_condition(
    reader: &mut TokenReader<'_, '_>,
    builder: &mut SqlSchemaBuilder,
    table_position: usize,
    name: Option<&str>,
    kind: IndexKind,
    parts: &[WrittenIndexPart],
    line: u64,
) -> IndexKind {
    // SQL Server writes the index's storage after the condition.
    let condition = if reader.flavor == SqlFlavor::SqlServer {
        reader.read_until(|next| next.is_any_word(&["WITH", "ON"]))
    } else {
        reader.rest()
    };
    let is_unique = kind == IndexKind::Unique;
    let table = &builder.table_mut(table_position).table;
    if is_unique
        && reader.flavor == SqlFlavor::SqlServer
        && leaves_out_only_nulls(reader, condition, parts, table)
    {
        return IndexKind::Unique;
    }
    let named = name.map_or_else(|| format!("on {}", table.name), str::to_owned);
    let condition = reader.text_of(condition);
    builder.warn(
        line,
        if is_unique {
            format!(
                "Index {named} is unique only for rows where {condition}; it was imported as a plain index"
            )
        } else {
            format!(
                "Index {named} only covers rows where {condition}; it was imported for every row"
            )
        },
    );
    IndexKind::Index
}

/// Reads the `INCLUDE (columns)` of an index in PostgreSQL and SQL Server. They are only stored
/// beside the index's own columns, so the index comes in without them and the log names them.
pub fn read_included_columns(
    reader: &mut TokenReader<'_, '_>,
    builder: &mut SqlSchemaBuilder,
    table_position: usize,
    name: Option<&str>,
    line: u64,
) {
    let column_names: Vec<String> =
        split_at_commas(reader.read_parenthesized().unwrap_or_default())
            .into_iter()
            .filter_map(|part| reader.reader_for(part).read_name())
            .collect();
    let table_name = &builder.table_mut(table_position).table.name;
    let named = name.map_or_else(|| format!("on {table_name}"), str::to_owned);
    builder.warn(
        line,
        format!(
            "Index {named}: INCLUDE ({}) is not kept",
            column_names.join(", ")
        ),
    );
}

/// SQL Server's `DEFAULT value FOR column` in `ALTER TABLE ... ADD`.
fn read_default_for_column(
    reader: &mut TokenReader<'_, '_>,
    table_position: usize,
    builder: &mut SqlSchemaBuilder,
) {
    let line = reader.line();
    let written = reader.read_expression(ends_sqlserver_default);
    reader.accept_words(&["FOR"]);
    let column_name = reader.read_name().unwrap_or_default();
    let table = &mut builder.table_mut(table_position).table;
    if let Some(position) = find_column_position(table, &column_name) {
        let column = &mut table.columns[position];
        let type_name = match &column.column_type {
            ColumnType::Named { name, .. } => name.as_str(),
            ColumnType::NamedEnum { .. } => "",
        };
        column.default = default_from(written, reader, type_name).value;
        return;
    }
    let message = format!(
        "Default on {} names column {column_name}, which does not exist; it was not imported",
        table.name
    );
    builder.warn(line, message);
}

/// Reads index options after the parts: `COMMENT`, `WITH (...)`, `INCLUDE (...)` and the like.
fn read_index_options(
    reader: &mut TokenReader<'_, '_>,
    index: &mut WrittenIndex,
    table_position: usize,
    builder: &mut SqlSchemaBuilder,
) {
    let table_name = builder.table_mut(table_position).table.name.clone();
    while !reader.is_at_end() {
        if accept_conflict_clause(reader, builder, &table_name) {
            continue;
        }
        let line = reader.line();
        if reader.flavor == SqlFlavor::SqlServer && reader.accept_words(&["WHERE"]) {
            index.kind = read_index_condition(
                reader,
                builder,
                table_position,
                index.name.as_deref(),
                index.kind,
                &index.parts,
                line,
            );
        } else if reader.is_word(&["USING"]) {
            if let Some(method) = read_method(reader) {
                index.method = Some(method);
            }
        } else if reader.accept_words(&["INCLUDE"]) {
            read_included_columns(reader, builder, table_position, index.name.as_deref(), line);
        } else if reader.accept_words(&["COMMENT"]) {
            index.comment = reader.read_string().unwrap_or_default();
        } else if reader.is_word(&["KEY_BLOCK_SIZE"]) || reader.is_word(&["WITH", "PARSER"]) {
            reader.next_token();
            reader.accept_symbol("=");
            reader.next_token();
        } else {
            reader.skip_one();
        }
    }
}

/// SQLite's `PRIMARY KEY (id AUTOINCREMENT)`: the column counts by itself.
fn read_autoincrement_part(
    reader: &TokenReader<'_, '_>,
    parts: &[TokenWithSpan],
    table_position: usize,
    builder: &mut SqlSchemaBuilder,
) {
    if !parts
        .iter()
        .any(|token| is_word_token(&token.token, "AUTOINCREMENT"))
    {
        return;
    }
    let Some(column_name) = reader.reader_for(parts).read_name() else {
        return;
    };
    let table = &mut builder.table_mut(table_position).table;
    if let Some(position) = find_column_position(table, &column_name) {
        table.columns[position].auto_increment = true;
    }
}

/// Reads one table-level definition; false when it is not a key, index or check.
pub fn read_table_constraint(
    reader: &mut TokenReader<'_, '_>,
    table_position: usize,
    builder: &mut SqlSchemaBuilder,
) -> bool {
    if !starts_table_constraint(reader) {
        return false;
    }
    let line = reader.line();
    let table_name = builder.table_mut(table_position).table.name.clone();
    let mut constraint_name = None;
    if reader.accept_words(&["CONSTRAINT"]) {
        constraint_name =
            if reader.is_any_word(&["PRIMARY", "UNIQUE", "FOREIGN", "CHECK", "EXCLUDE"]) {
                None
            } else {
                reader.read_name()
            };
    }
    if reader.accept_words(&["FOREIGN", "KEY"]) {
        // MySQL allows an index name between FOREIGN KEY and the columns.
        if reader.is_name() {
            reader.read_name();
        }
        let columns = reader.read_parenthesized().unwrap_or_default();
        let from_columns = split_at_commas(columns)
            .into_iter()
            .map(|part| reader.reader_for(part).read_name().unwrap_or_default())
            .collect();
        if !reader.accept_words(&["REFERENCES"]) {
            builder.warn(
                line,
                format!("Foreign key on {table_name} has no REFERENCES; it was not imported"),
            );
            return true;
        }
        if let Some(foreign_key) = read_references(reader, from_columns, constraint_name, line) {
            builder
                .table_mut(table_position)
                .foreign_keys
                .push(foreign_key);
        }
        return true;
    }
    if reader.flavor == SqlFlavor::SqlServer && reader.accept_words(&["DEFAULT"]) {
        read_default_for_column(reader, table_position, builder);
        return true;
    }
    if reader.accept_words(&["CHECK"]) {
        reader.accept_words(&["NOT", "FOR", "REPLICATION"]);
        let expression = reader
            .read_parenthesized()
            .map(|expression| reader.text_of(without_outer_parentheses(expression)));
        if let Some(expression) = expression.filter(|expression| !expression.is_empty()) {
            let check = Check {
                id: builder.make_id(),
                name: constraint_name,
                expression,
            };
            builder.table_mut(table_position).table.checks.push(check);
        }
        skip_check_options(reader);
        accept_conflict_clause(reader, builder, &table_name);
        return true;
    }
    if reader.is_any_word(&["EXCLUDE", "LIKE", "PERIOD"]) {
        let rest = reader.rest();
        builder.warn(
            line,
            format!(
                "{} on {table_name} is not supported and was left out",
                reader.text_of(rest)
            ),
        );
        return true;
    }
    let mut index = WrittenIndex {
        name: constraint_name,
        kind: IndexKind::Index,
        method: None,
        parts: Vec::new(),
        comment: String::new(),
    };
    if reader.accept_words(&["PRIMARY", "KEY"]) {
        index.kind = IndexKind::Primary;
    } else if reader.accept_words(&["UNIQUE"]) {
        index.kind = IndexKind::Unique;
        if !reader.accept_words(&["KEY"]) {
            reader.accept_words(&["INDEX"]);
        }
        reader.accept_words(&["NULLS", "NOT", "DISTINCT"]);
    } else if reader.is_any_word(&["FULLTEXT", "SPATIAL"]) {
        index.method = reader.next_value().map(|method| method.to_lowercase());
        if !reader.accept_words(&["KEY"]) {
            reader.accept_words(&["INDEX"]);
        }
    } else {
        reader.next_token();
    }
    skip_clustering(reader);
    if reader.is_name()
        && !reader.is_word(&["USING"])
        && let Some(name) = reader.read_name()
    {
        index.name = Some(name);
    }
    if reader.flavor == SqlFlavor::SqlServer {
        // `INDEX name UNIQUE NONCLUSTERED (columns)`
        if reader.accept_words(&["UNIQUE"]) {
            index.kind = IndexKind::Unique;
        }
        skip_clustering(reader);
    }
    if let Some(method) = read_method(reader) {
        index.method = Some(method);
    }
    let Some(parts) = reader.read_parenthesized() else {
        builder.warn(
            line,
            format!("A key on {table_name} lists no columns; it was not imported"),
        );
        return true;
    };
    index.parts = read_index_parts(reader, parts);
    read_index_options(reader, &mut index, table_position, builder);
    let is_primary = index.kind == IndexKind::Primary;
    builder.add_index(table_position, index, line);
    if is_primary && reader.flavor == SqlFlavor::Sqlite {
        read_autoincrement_part(reader, parts, table_position, builder);
    }
    true
}
