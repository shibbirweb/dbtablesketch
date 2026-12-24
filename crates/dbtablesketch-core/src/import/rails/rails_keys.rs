//! Foreign keys and checks of a Rails `schema.rb` (IM-10.4, IM-10.5; `rails-keys.ts` in the
//! TypeScript core), whichever call makes them. They go into the builder SQL imports with, so a foreign key to
//! a table outside the file can still link to one on the canvas (IM-13).

use super::rails_options::{RailsOptions, name_of, names_of, value_in};
use super::rails_singulars::singular_of;
use super::rails_sql::read_sql_text;
use super::rails_tables::RailsContext;
use super::ruby_calls::{RubyCall, RubyPair, RubyValue};
use crate::import::sql::column_definition::without_outer_parentheses;
use crate::import::sql::schema_builder::WrittenForeignKey;
use crate::import::sql::token_reader::QualifiedName;
use crate::model::{Check, Dialect, ReferentialAction};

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

/// The columns of a foreign key: the ones of `column:`, or the singular of the table's name without
/// its schema and the key's name (`foreign_key_options`); `None` when they cannot be read.
fn foreign_key_columns(to_table: &str, options: &[RubyPair]) -> Option<Vec<String>> {
    if let Some(column) = value_in(options, "column").filter(|column| **column != RubyValue::Nil) {
        return names_of(column);
    }
    let key_names = match value_in(options, "primary_key") {
        Some(primary_key @ RubyValue::List { .. }) => names_of(primary_key)?,
        _ => vec!["id".to_string()],
    };
    let bare_name = to_table
        .rsplit_once('.')
        .map_or(to_table, |(_, bare_name)| bare_name);
    let singular = singular_of(bare_name);
    let columns = key_names.iter().map(|key| format!("{singular}_{key}"));
    Some(columns.collect())
}

/// `t.foreign_key "users", column: "author_id"`.
pub fn read_foreign_key(
    context: &mut RailsContext,
    table_position: usize,
    call: &RubyCall,
) -> bool {
    let [written] = call.arguments.as_slice() else {
        return false;
    };
    let Some(to_table) = name_of(written) else {
        return false;
    };
    let Some(from_columns) = foreign_key_columns(to_table, &call.options) else {
        return false;
    };
    let foreign_key = WrittenRailsForeignKey {
        from_columns,
        to_table: to_table.to_string(),
        options: &call.options,
        line: call.line,
    };
    add_rails_foreign_key(context, table_position, foreign_key);
    true
}

/// `t.check_constraint "price > 0", name: "price_check"`; without a name Rails makes a hash.
pub fn read_check_constraint(
    context: &mut RailsContext,
    table_position: usize,
    call: &RubyCall,
) -> bool {
    let [written] = call.arguments.as_slice() else {
        return false;
    };
    let written = name_of(written).unwrap_or_default().trim();
    if written.is_empty() {
        return false;
    }
    let builder = &mut context.builder;
    let table_name = &builder.table_mut(table_position).table.name;
    let mut options = RailsOptions::new(&call.options, format!("Check on {table_name}"), call.line);
    let expression = read_sql_text(written, context.flavor, |reader| {
        Some(reader.text_of(without_outer_parentheses(reader.tokens)))
    });
    let check = Check {
        id: builder.make_id(),
        name: options.name_of("name", builder).map(str::to_string),
        expression: expression
            .filter(|expression| !expression.is_empty())
            .unwrap_or_else(|| written.to_string()),
    };
    builder.table_mut(table_position).table.checks.push(check);
    options.warn_about_rest(&["validate", "if_exists", "if_not_exists"], builder);
    true
}
