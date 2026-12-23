//! Indexes of a Rails `schema.rb` (IM-10.5; `rails-indexes.ts` in the TypeScript core), whichever
//! call makes them: `t.index`, `add_index`, `t.unique_constraint` and the `index:` of a column or a
//! reference. What a diagram has no place for (a condition, an operator class) is left out with a
//! line in the import log (IM-10.6). What Rails does with each option is in
//! `abstract/schema_statements.rb` (`add_index_options`, 8.1).

use super::rails_options::{RailsOptions, name_of, names_of, value_in};
use super::rails_sql::read_sql_text;
use super::rails_tables::RailsContext;
use super::ruby_calls::{RubyCall, RubyPair, RubyValue};
use crate::import::sql::column_definition::javascript_number;
use crate::import::sql::schema_builder::{SqlSchemaBuilder, WrittenIndex, WrittenIndexPart};
use crate::import::sql::table_constraint::read_index_parts;
use crate::model::{Dialect, IndexKind, SortOrder};

/// The longest index name Rails writes, in bytes; a longer one gets a hash
/// (`max_index_name_size`).
const LONGEST_INDEX_NAME: usize = 62;

/// What an index is on.
#[derive(Debug)]
pub enum IndexColumns {
    /// The names of the columns.
    Names(Vec<String>),
    /// One expression as SQL.
    Expression(String),
}

/// An index as a call asks for it.
#[derive(Debug)]
pub struct WrittenRailsIndex<'pairs> {
    pub columns: IndexColumns,
    /// The name without a `name:`; `None` when Rails makes one with a hash.
    pub name: Option<String>,
    pub options: &'pairs [RubyPair],
    pub line: u64,
}

/// The name Rails gives an index without one; `None` when it would be a hash
/// (`generate_index_name`).
pub fn generated_index_name(table_name: &str, columns: &IndexColumns) -> Option<String> {
    let names = match columns {
        IndexColumns::Names(names) => names.join("_and_"),
        IndexColumns::Expression(expression) => expression
            .split(|letter| !is_word_letter(letter))
            .filter(|word| !word.is_empty())
            .collect::<Vec<&str>>()
            .join("_"),
    };
    let name = format!("index_{table_name}_on_{names}");
    (name.len() <= LONGEST_INDEX_NAME).then_some(name)
}

/// What Ruby's `\w` takes.
fn is_word_letter(letter: char) -> bool {
    letter.is_ascii_alphanumeric() || letter == '_'
}

/// What `read` makes of an option with one value for every column or a value by column
/// (`options_for_index_columns`); `None` for a column without one. A value that cannot be read, or
/// one for a column the index does not have, is one line in the log.
fn read_by_column<Read>(
    options: &mut RailsOptions<'_>,
    key: &'static str,
    column_names: &[String],
    builder: &mut SqlSchemaBuilder,
    read: fn(&RubyValue) -> Option<Read>,
) -> Vec<Option<Read>> {
    let written = options.value_of(key);
    let pairs = match written {
        Some(RubyValue::Pairs { pairs }) => Some(pairs),
        _ => None,
    };
    let mut is_understood =
        pairs.is_none_or(|pairs| pairs.iter().all(|pair| column_names.contains(&pair.key)));
    let found = column_names
        .iter()
        .map(|column_name| {
            let value = pairs.map_or(written, |pairs| value_in(pairs, column_name))?;
            if *value == RubyValue::Nil {
                return None;
            }
            let read_value = read(value);
            is_understood &= read_value.is_some();
            read_value
        })
        .collect();
    if !is_understood {
        options.warn_not_understood(key, builder);
    }
    found
}

/// `:desc` or `"DESC NULLS LAST"`, with the place of the nulls; `None` when it is no order.
fn order_of(value: &RubyValue) -> Option<(SortOrder, &'static str)> {
    let written = name_of(value)?.to_uppercase();
    let words: Vec<&str> = written
        .split([' ', '\t', '\r', '\n'])
        .filter(|word| !word.is_empty())
        .collect();
    let (order, nulls) = match words.as_slice() {
        ["DESC", nulls @ ..] => (SortOrder::Desc, nulls),
        ["ASC", nulls @ ..] => (SortOrder::Asc, nulls),
        nulls => (SortOrder::Asc, nulls),
    };
    match nulls {
        [] => Some((order, "")),
        ["NULLS", "FIRST"] => Some((order, "NULLS FIRST")),
        ["NULLS", "LAST"] => Some((order, "NULLS LAST")),
        _ => None,
    }
}

fn length_of(value: &RubyValue) -> Option<f64> {
    let RubyValue::Number { value } = value else {
        return None;
    };
    let digits = value.replace('_', "");
    let is_length = !digits.starts_with('0')
        && !digits.is_empty()
        && digits.bytes().all(|byte| byte.is_ascii_digit());
    is_length.then(|| javascript_number(&digits))
}

fn is_mysql(dialect: Dialect) -> bool {
    matches!(dialect, Dialect::Mysql | Dialect::Mariadb)
}

/// The columns with their `order:` and, in MySQL, their `length:`.
fn column_parts_with_options(
    options: &mut RailsOptions<'_>,
    column_names: Vec<String>,
    context: &mut RailsContext,
) -> Vec<WrittenIndexPart> {
    let dialect = context.dialect;
    let builder = &mut context.builder;
    let orders = read_by_column(options, "order", &column_names, builder, order_of);
    for (order, column_name) in orders.iter().zip(&column_names) {
        if let Some((_, nulls)) = order
            && !nulls.is_empty()
        {
            options.warn(&format!("{nulls} of {column_name} is not kept"), builder);
        }
    }
    let lengths = read_by_column(options, "length", &column_names, builder, length_of);
    let has_lengths = is_mysql(dialect);
    if !has_lengths && lengths.iter().any(Option::is_some) {
        let message = format!(
            "length is not kept, as {} indexes whole values",
            dialect.display_name()
        );
        options.warn(&message, builder);
    }
    column_names
        .into_iter()
        .zip(orders)
        .zip(lengths)
        .map(|((column_name, order), length)| WrittenIndexPart::Column {
            column_name,
            order: order.map_or(SortOrder::Asc, |(order, _)| order),
            length: length.filter(|_| has_lengths),
        })
        .collect()
}

/// The columns as the parts of an index, in rising order.
pub fn column_parts(column_names: Vec<String>) -> Vec<WrittenIndexPart> {
    column_names
        .into_iter()
        .map(|column_name| WrittenIndexPart::Column {
            column_name,
            order: SortOrder::Asc,
            length: None,
        })
        .collect()
}

/// `type: :fulltext`, which is MySQL's; its adapter has these two.
fn mysql_index_type(options: &mut RailsOptions<'_>, context: &mut RailsContext) -> Option<String> {
    let written = options
        .name_of("type", &mut context.builder)?
        .to_lowercase();
    if is_mysql(context.dialect) && matches!(written.as_str(), "fulltext" | "spatial") {
        return Some(written);
    }
    options.warn_not_understood("type", &mut context.builder);
    None
}

/// Adds the index to the table; false when its expression is no SQL.
pub fn add_rails_index(
    context: &mut RailsContext,
    table_position: usize,
    written: WrittenRailsIndex<'_>,
) -> bool {
    let line = written.line;
    let table_name = context.builder.table_mut(table_position).table.name.clone();
    let mut options = RailsOptions::new(written.options, format!("Index on {table_name}"), line);
    let parts = match written.columns {
        IndexColumns::Names(names) => column_parts_with_options(&mut options, names, context),
        IndexColumns::Expression(expression) => {
            let parts = read_sql_text(&expression, context.flavor, |reader| {
                let tokens = reader.rest();
                Some(read_index_parts(reader, tokens))
            });
            let Some(parts) = parts else {
                return false;
            };
            parts
        }
    };
    let builder = &mut context.builder;
    let name = options
        .name_of("name", builder)
        .map(str::to_string)
        .or(written.name);
    let mut is_unique = options.boolean_of("unique", builder) == Some(true);
    if let Some(condition) = options
        .value_of("where")
        .filter(|condition| **condition != RubyValue::Nil)
    {
        // The words of the SQL import, and its choice: a unique key would refuse rows the
        // database takes.
        let named = match &name {
            Some(name) => format!("Index {name}"),
            None => format!("Index on {table_name}"),
        };
        let condition = name_of(condition).unwrap_or("its condition holds");
        let message = if is_unique {
            format!(
                "{named} is unique only for rows where {condition}; it was imported as a plain index"
            )
        } else {
            format!("{named} only covers rows where {condition}; it was imported for every row")
        };
        builder.warn(line, message);
        is_unique = false;
    }
    options.warn_about_not_kept(&["opclass", "include", "nulls_not_distinct"], builder);
    if options.boolean_of("enabled", builder) == Some(false) {
        options.warn("it is disabled, which is not kept", builder);
    }
    let method = options.name_of("using", builder).map(str::to_lowercase);
    let method = mysql_index_type(&mut options, context).or(method);
    let builder = &mut context.builder;
    let index = WrittenIndex {
        name,
        kind: if is_unique {
            IndexKind::Unique
        } else {
            IndexKind::Index
        },
        method,
        parts,
        comment: options
            .name_of("comment", builder)
            .unwrap_or_default()
            .to_string(),
    };
    builder.add_index_as_written(table_position, index, line);
    options.warn_about_rest(
        &["if_exists", "if_not_exists", "algorithm", "deferrable"],
        builder,
    );
    true
}

/// `t.index ["a", "b"]`, or a text that is an expression (`expression_column_name?`).
pub fn read_index(context: &mut RailsContext, table_position: usize, call: &RubyCall) -> bool {
    let [written] = call.arguments.as_slice() else {
        return false;
    };
    let columns = match written {
        RubyValue::Text { value } if value.contains(|letter| !is_word_letter(letter)) => {
            IndexColumns::Expression(value.clone())
        }
        _ => match names_of(written) {
            Some(names) => IndexColumns::Names(names),
            None => return false,
        },
    };
    let table_name = &context.builder.table_mut(table_position).table.name;
    let index = WrittenRailsIndex {
        name: generated_index_name(table_name, &columns),
        columns,
        options: &call.options,
        line: call.line,
    };
    add_rails_index(context, table_position, index)
}

/// `t.unique_constraint ["a", "b"]`; without a `name:` Rails names it by a hash.
pub fn read_unique_constraint(
    context: &mut RailsContext,
    table_position: usize,
    call: &RubyCall,
) -> bool {
    let [written] = call.arguments.as_slice() else {
        return false;
    };
    let Some(names) = names_of(written) else {
        return false;
    };
    let mut options = call.options.clone();
    options.push(RubyPair {
        key: "unique".to_string(),
        value: RubyValue::Boolean { value: true },
    });
    let index = WrittenRailsIndex {
        columns: IndexColumns::Names(names),
        name: None,
        options: &options,
        line: call.line,
    };
    add_rails_index(context, table_position, index)
}
