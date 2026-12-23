//! Indexes and foreign keys of a Rails `schema.rb` (IM-10.4; `rails-keys.ts` in the TypeScript
//! core), whichever call makes them. They go into the builder SQL imports with, so a foreign key to
//! a table outside the file can still link to one on the canvas (IM-13).

use super::rails_options::RailsOptions;
use super::rails_tables::RailsContext;
use super::ruby_calls::RubyPair;
use crate::import::sql::schema_builder::{WrittenForeignKey, WrittenIndex, WrittenIndexPart};
use crate::import::sql::token_reader::QualifiedName;
use crate::model::{Dialect, IndexKind, ReferentialAction, SortOrder};

/// The longest index name Rails writes, in bytes; a longer one gets a hash
/// (`max_index_name_size`).
const LONGEST_INDEX_NAME: usize = 62;

/// The table's name as Rails has it: in PostgreSQL `auth.users` is a table of the schema `auth`.
pub fn table_name_of(written: &str, dialect: Dialect) -> QualifiedName {
    let parts = match written.split_once('.') {
        Some((schema, name)) if dialect == Dialect::Postgresql && !schema.is_empty() => {
            (Some(schema.to_string()), name)
        }
        _ => (None, written),
    };
    QualifiedName {
        schema: parts.0,
        name: parts.1.to_string(),
    }
}

/// The name Rails gives an index without one; `None` when it would be a hash
/// (`generate_index_name`).
fn generated_index_name(table_name: &str, column_names: &[String]) -> Option<String> {
    let name = format!("index_{table_name}_on_{}", column_names.join("_and_"));
    (name.len() <= LONGEST_INDEX_NAME).then_some(name)
}

/// An index as a call asks for it.
#[derive(Debug)]
pub struct WrittenRailsIndex<'pairs> {
    pub column_names: Vec<String>,
    /// The name without a `name:`; `None` for the one Rails makes of the columns.
    pub name: Option<String>,
    pub options: &'pairs [RubyPair],
    pub line: u64,
}

/// Adds the index to the table.
pub fn add_rails_index(
    context: &mut RailsContext,
    table_position: usize,
    written: WrittenRailsIndex<'_>,
) {
    let builder = &mut context.builder;
    let line = written.line;
    let table_name = builder.table_mut(table_position).table.name.clone();
    let mut options = RailsOptions::new(written.options, format!("Index on {table_name}"), line);
    let is_unique = options.boolean_of("unique", builder) == Some(true);
    let name = options
        .name_of("name", builder)
        .map(str::to_string)
        .or(written.name)
        .or_else(|| generated_index_name(&table_name, &written.column_names));
    let index = WrittenIndex {
        name,
        kind: if is_unique {
            IndexKind::Unique
        } else {
            IndexKind::Index
        },
        method: options.name_of("using", builder).map(str::to_lowercase),
        parts: column_parts(written.column_names),
        comment: options
            .name_of("comment", builder)
            .unwrap_or_default()
            .to_string(),
    };
    builder.add_index(table_position, index, line);
    options.warn_about_rest(&["if_exists", "if_not_exists", "algorithm"], builder);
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

/// The actions Rails has (`action_sql` in `abstract/schema_creation.rb`).
const REFERENTIAL_ACTIONS: [(&str, ReferentialAction); 3] = [
    ("nullify", ReferentialAction::SetNull),
    ("cascade", ReferentialAction::Cascade),
    ("restrict", ReferentialAction::Restrict),
];

fn action_of(
    options: &mut RailsOptions<'_>,
    key: &'static str,
    context: &mut RailsContext,
) -> Option<ReferentialAction> {
    let written = options.name_of(key, &mut context.builder)?;
    let action = REFERENTIAL_ACTIONS
        .iter()
        .find(|(name, _)| *name == written)
        .map(|(_, action)| *action);
    if action.is_none() {
        options.warn_not_understood(key, &mut context.builder);
    }
    action
}

/// A foreign key as a call asks for it.
#[derive(Debug)]
pub struct WrittenRailsForeignKey<'pairs> {
    pub from_columns: Vec<String>,
    pub to_table: String,
    pub options: &'pairs [RubyPair],
    pub line: u64,
}

/// Keeps the foreign key until every table is read.
pub fn add_rails_foreign_key(
    context: &mut RailsContext,
    table_position: usize,
    written: WrittenRailsForeignKey<'_>,
) {
    let table_name = &context.builder.table_mut(table_position).table.name;
    let owner = format!("Foreign key on {table_name}");
    let mut options = RailsOptions::new(written.options, owner, written.line);
    let foreign_key = WrittenForeignKey {
        line: written.line,
        name: options
            .name_of("name", &mut context.builder)
            .map(str::to_string),
        from_columns: written.from_columns,
        to_table: table_name_of(&written.to_table, context.dialect),
        to_columns: options.names_of("primary_key", &mut context.builder),
        on_delete: action_of(&mut options, "on_delete", context),
        on_update: action_of(&mut options, "on_update", context),
    };
    context
        .builder
        .table_mut(table_position)
        .foreign_keys
        .push(foreign_key);
    options.warn_about_rest(
        &[
            "to_table",
            "column",
            "deferrable",
            "validate",
            "if_exists",
            "if_not_exists",
        ],
        &mut context.builder,
    );
}
