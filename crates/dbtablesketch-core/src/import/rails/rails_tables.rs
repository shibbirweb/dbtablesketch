//! The calls of a Rails `schema.rb` (IM-10.2 to IM-10.6; `rails-tables.ts` in the TypeScript core):
//! `create_table` with its key and the calls of its block, and the calls that add to a table, an
//! enum or a schema. Each call has one reader, found by its name; a call without one is skipped
//! with its whole block and listed in the import log (D4). What Rails does with each is in
//! `abstract/schema_definitions.rb` and `abstract/schema_statements.rb` of its 8.1 adapters.

use super::rails_columns::{WrittenColumn, add_rails_column};
use super::rails_indexes::{
    IndexColumns, WrittenRailsIndex, add_rails_index, column_parts, generated_index_name,
    read_index, read_unique_constraint,
};
use super::rails_keys::{
    WrittenRailsForeignKey, add_rails_foreign_key, read_check_constraint, read_foreign_key,
    table_name_of,
};
use super::rails_options::{RailsOptions, name_of, names_of, value_in};
use super::rails_plurals::plural_of;
use super::rails_types::rails_type;
use super::ruby_calls::{RubyCall, RubyPair, RubyValue, read_ruby_calls};
use crate::import::ParsedImport;
use crate::import::sql::schema_builder::{SqlSchemaBuilder, WrittenIndex};
use crate::import::sql::{SqlFlavor, flavor_of_dialect};
use crate::model::{Dialect, IndexKind};
use crate::protocol::CoreFailure;

/// How much of a skipped call's first argument the log shows.
const LONGEST_SHOWN_ARGUMENT: usize = 60;

/// What the calls are read into.
#[derive(Debug)]
pub struct RailsContext {
    pub builder: SqlSchemaBuilder,
    /// The dialect of the types; never SQL Server.
    pub dialect: Dialect,
    /// The rules a type written as SQL is read with.
    pub flavor: SqlFlavor,
}

/// Reads a call of the schema, or gives false when its arguments are not the ones it takes.
type SchemaReader = fn(&mut RailsContext, &RubyCall) -> bool;
/// Reads a call of the block of the table at a position, or gives false likewise.
type TableReader = fn(&mut RailsContext, usize, &RubyCall) -> bool;

/// The readers of the calls of the schema itself, by name.
const SCHEMA_READERS: [(&str, SchemaReader); 8] = [
    ("create_table", read_create_table),
    ("create_enum", read_create_enum),
    ("create_schema", read_create_schema),
    ("create_view", read_create_view),
    ("add_index", |context, call| {
        read_on_table(context, call, "An index", read_index)
    }),
    ("add_foreign_key", |context, call| {
        read_on_table(context, call, "A foreign key", read_foreign_key)
    }),
    ("add_check_constraint", |context, call| {
        read_on_table(context, call, "A check", read_check_constraint)
    }),
    ("add_unique_constraint", |context, call| {
        read_on_table(context, call, "A unique constraint", read_unique_constraint)
    }),
];

/// The readers of the calls in a table's block, by name; the names of the types come after them.
const TABLE_READERS: [(&str, TableReader); 10] = [
    ("column", read_column),
    ("primary_key", read_primary_key),
    ("timestamps", read_timestamps),
    ("references", read_references),
    ("belongs_to", read_references),
    ("enum", read_columns_of_type),
    ("index", read_index),
    ("foreign_key", read_foreign_key),
    ("check_constraint", read_check_constraint),
    ("unique_constraint", read_unique_constraint),
];

fn find_reader<Reader: Copy>(readers: &[(&str, Reader)], name: &str) -> Option<Reader> {
    readers
        .iter()
        .find(|(reader_name, _)| *reader_name == name)
        .map(|(_, reader)| *reader)
}

fn table_reader(name: &str) -> Option<TableReader> {
    find_reader(&TABLE_READERS, name).or_else(|| {
        (name == "virtual" || rails_type(name).is_some())
            .then_some(read_columns_of_type as TableReader)
    })
}

fn boolean_pair(key: &str, value: bool) -> RubyPair {
    RubyPair {
        key: key.to_string(),
        value: RubyValue::Boolean { value },
    }
}

fn pairs_of(pairs: &[RubyPair], keys: &[&str]) -> Vec<RubyPair> {
    let is_wanted = |pair: &&RubyPair| keys.contains(&pair.key.as_str());
    pairs.iter().filter(is_wanted).cloned().collect()
}

fn pairs_without(pairs: &[RubyPair], keys: &[&str]) -> Vec<RubyPair> {
    let is_wanted = |pair: &&RubyPair| !keys.contains(&pair.key.as_str());
    pairs.iter().filter(is_wanted).cloned().collect()
}

/// The names a call lists as its arguments; `None` when it has none or one is no name.
fn listed_names(call: &RubyCall) -> Option<Vec<&str>> {
    let names: Vec<&str> = call.arguments.iter().map(name_of).collect::<Option<_>>()?;
    (!names.is_empty()).then_some(names)
}

/// `t.string "name", "title"`: a column of the type for every name.
fn read_columns_of_type(
    context: &mut RailsContext,
    table_position: usize,
    call: &RubyCall,
) -> bool {
    let Some(names) = listed_names(call) else {
        return false;
    };
    for name in names {
        let column = WrittenColumn {
            name,
            type_name: &call.name,
            options: &call.options,
            line: call.line,
        };
        add_rails_column(context, table_position, column);
    }
    true
}

/// `t.column "name", :string`.
fn read_column(context: &mut RailsContext, table_position: usize, call: &RubyCall) -> bool {
    let name = call.arguments.first().and_then(name_of);
    let type_name = call.arguments.get(1).and_then(name_of);
    let (Some(name), Some(type_name)) = (name, type_name) else {
        return false;
    };
    let column = WrittenColumn {
        name,
        type_name,
        options: &call.options,
        line: call.line,
    };
    add_rails_column(context, table_position, column);
    true
}

/// The key's column; PostgreSQL's `uuid` key gets a default (`postgresql/schema_definitions.rb`).
fn add_key_column(
    context: &mut RailsContext,
    table_position: usize,
    name: &str,
    type_name: &str,
    mut options: Vec<RubyPair>,
    line: u64,
) {
    options.push(boolean_pair("primary_key", true));
    let has_default = value_in(&options, "default").is_some();
    if context.dialect == Dialect::Postgresql && type_name == "uuid" && !has_default {
        options.push(RubyPair {
            key: "default".to_string(),
            value: RubyValue::Lambda {
                text: "gen_random_uuid()".to_string(),
            },
        });
    }
    let column = WrittenColumn {
        name,
        type_name,
        options: &options,
        line,
    };
    add_rails_column(context, table_position, column);
}

/// `t.primary_key "code", :string`.
fn read_primary_key(context: &mut RailsContext, table_position: usize, call: &RubyCall) -> bool {
    let name = call.arguments.first().and_then(name_of);
    let type_name = call.arguments.get(1).map_or(Some("primary_key"), name_of);
    let (Some(name), Some(type_name)) = (name, type_name) else {
        return false;
    };
    let options = call.options.clone();
    add_key_column(context, table_position, name, type_name, options, call.line);
    true
}

/// `t.timestamps`: both not null unless it says otherwise.
fn read_timestamps(context: &mut RailsContext, table_position: usize, call: &RubyCall) -> bool {
    let mut options = call.options.clone();
    if matches!(value_in(&options, "null"), None | Some(RubyValue::Nil)) {
        options.push(boolean_pair("null", false));
    }
    for name in ["created_at", "updated_at"] {
        let column = WrittenColumn {
            name,
            type_name: "datetime",
            options: &options,
            line: call.line,
        };
        add_rails_column(context, table_position, column);
    }
    true
}

/// `t.references "user"` and `t.belongs_to` (`ReferenceDefinition`).
fn read_references(context: &mut RailsContext, table_position: usize, call: &RubyCall) -> bool {
    let Some(names) = listed_names(call) else {
        return false;
    };
    for name in names {
        add_reference(context, table_position, name, call);
    }
    true
}

fn add_reference(context: &mut RailsContext, table_position: usize, name: &str, call: &RubyCall) {
    let line = call.line;
    let table_name = context.builder.table_mut(table_position).table.name.clone();
    let owner = format!("Reference {table_name}.{name}");
    let mut options = RailsOptions::new(&call.options, owner, line);
    let column_options = pairs_without(
        &call.options,
        &["polymorphic", "index", "foreign_key", "type"],
    );
    let polymorphic = options.switch_of("polymorphic", &mut context.builder);
    let id_column = format!("{name}_id");
    let mut column_names = vec![id_column.clone()];
    if let Some(type_options) = polymorphic {
        let type_column = format!("{name}_type");
        let mut type_options = type_options.to_vec();
        type_options.extend(pairs_of(&column_options, &["null", "first", "after"]));
        let column = WrittenColumn {
            name: &type_column,
            type_name: "string",
            options: &type_options,
            line,
        };
        add_rails_column(context, table_position, column);
        column_names.insert(0, type_column);
        options.warn(
            "it is polymorphic, so it can point to any table and no relationship was made",
            &mut context.builder,
        );
    }
    // SQLite's keys are `integer` (`sqlite3/schema_definitions.rb`).
    let is_sqlite = context.dialect == Dialect::Sqlite;
    let key_type = if is_sqlite { "integer" } else { "bigint" };
    let column = WrittenColumn {
        name: &id_column,
        type_name: options
            .name_of("type", &mut context.builder)
            .unwrap_or(key_type),
        options: &column_options,
        line,
    };
    add_rails_column(context, table_position, column);
    let index = if options.has("index") {
        options.switch_of("index", &mut context.builder)
    } else {
        Some(&[][..])
    };
    if let Some(index_options) = index {
        let columns = IndexColumns::Names(column_names);
        let index = WrittenRailsIndex {
            name: match polymorphic {
                Some(_) => Some(format!("index_{table_name}_on_{name}")),
                None => generated_index_name(&table_name, &columns),
            },
            columns,
            options: index_options,
            line,
        };
        add_rails_index(context, table_position, index);
    }
    let foreign_key = options.switch_of("foreign_key", &mut context.builder);
    let (Some(foreign_key), None) = (foreign_key, polymorphic) else {
        return;
    };
    let to_table = match value_in(foreign_key, "to_table") {
        Some(written) => name_of(written).map(str::to_string),
        None => Some(plural_of(name)),
    };
    let Some(to_table) = to_table else {
        options.warn_not_understood("foreign_key", &mut context.builder);
        return;
    };
    let foreign_key = WrittenRailsForeignKey {
        from_columns: vec![id_column],
        to_table,
        options: foreign_key,
        line,
    };
    add_rails_foreign_key(context, table_position, foreign_key);
}

/// Options of a table's own call that are for its key (`valid_primary_key_options`).
const KEY_OPTIONS: [&str; 5] = [
    "limit",
    "default",
    "precision",
    "unsigned",
    "auto_increment",
];
/// Options of a table that a diagram has no place for, the ones of its key among them.
const TABLE_OPTIONS_WITHOUT_PLACE: [&str; 11] = [
    "limit",
    "default",
    "precision",
    "unsigned",
    "auto_increment",
    "force",
    "if_not_exists",
    "temporary",
    "options",
    "charset",
    "collation",
];

/// `create_table "users", id: :uuid do |t|`.
fn read_create_table(context: &mut RailsContext, call: &RubyCall) -> bool {
    let line = call.line;
    // A table made `as:` a query has the query's columns, which are not in the file.
    let is_query = value_in(&call.options, "as").is_some();
    let Some(written_name) = call.arguments.first().and_then(name_of) else {
        return false;
    };
    if is_query {
        return false;
    }
    let table_name = table_name_of(written_name, context.dialect);
    let table_position = context.builder.add_table(&table_name, line);
    let mut options = RailsOptions::new(&call.options, format!("Table {}", table_name.name), line);
    let comment = options.name_of("comment", &mut context.builder);
    context.builder.table_mut(table_position).table.comment =
        comment.unwrap_or_default().to_string();
    let key_names = options.names_of("primary_key", &mut context.builder);
    let id = options.value_of("id");
    let has_key = !matches!(
        id,
        Some(RubyValue::Nil | RubyValue::Boolean { value: false })
    );
    let is_key_list = matches!(
        value_in(&call.options, "primary_key"),
        Some(RubyValue::List { .. })
    );
    let key_names = key_names.unwrap_or_else(|| vec!["id".to_string()]);
    if has_key && !is_key_list {
        let (type_name, id_options) = match id {
            Some(RubyValue::Pairs { pairs }) => (
                value_in(pairs, "type").and_then(name_of),
                pairs_without(pairs, &["type"]),
            ),
            Some(id) => (name_of(id), Vec::new()),
            None => (None, Vec::new()),
        };
        let is_understood = matches!(
            id,
            None | Some(RubyValue::Boolean { .. } | RubyValue::Pairs { .. })
        );
        if type_name.is_none() && !is_understood {
            options.warn_not_understood("id", &mut context.builder);
        }
        let mut key_options = pairs_of(&call.options, &KEY_OPTIONS);
        key_options.extend(id_options);
        add_key_column(
            context,
            table_position,
            &key_names[0],
            type_name.unwrap_or("primary_key"),
            key_options,
            line,
        );
    }
    options.warn_about_rest(&TABLE_OPTIONS_WITHOUT_PLACE, &mut context.builder);
    if let Some(block) = &call.block {
        for inner in &block.calls {
            let is_on_table = inner.receiver.is_some() && inner.receiver == block.parameter;
            let reader = is_on_table.then(|| table_reader(&inner.name)).flatten();
            if !reader.is_some_and(|reader| reader(context, table_position, inner)) {
                let statement = format!("{} in {}", call_text(inner), table_name.name);
                context.builder.skip(inner.line, statement);
            }
        }
    }
    if has_key && is_key_list {
        let key = WrittenIndex {
            name: None,
            kind: IndexKind::Primary,
            method: None,
            parts: column_parts(key_names),
            comment: String::new(),
        };
        context.builder.add_index(table_position, key, line);
    }
    true
}

/// `add_index "users", ["name"]`: the call of a block whose table is its first argument.
fn read_on_table(
    context: &mut RailsContext,
    call: &RubyCall,
    what: &str,
    reader: TableReader,
) -> bool {
    let Some((written_table, rest)) = call.arguments.split_first() else {
        return false;
    };
    let Some(name) = name_of(written_table) else {
        return false;
    };
    let table_name = table_name_of(name, context.dialect);
    if context.builder.is_skipped_view(&table_name) {
        return false;
    }
    let found = context.builder.require_table(&table_name, call.line, what);
    let Some(table_position) = found else {
        return true;
    };
    let call_on_table = RubyCall {
        arguments: rest.to_vec(),
        ..call.clone()
    };
    reader(context, table_position, &call_on_table)
}

/// `create_enum "status", ["draft", "sent"]`.
fn read_create_enum(context: &mut RailsContext, call: &RubyCall) -> bool {
    let name = call.arguments.first().and_then(name_of);
    let values = call.arguments.get(1).and_then(names_of);
    let (Some(name), Some(values)) = (name, values) else {
        return false;
    };
    let enum_name = table_name_of(name, context.dialect);
    context.builder.add_enum(&enum_name, values);
    true
}

fn read_create_schema(context: &mut RailsContext, call: &RubyCall) -> bool {
    let Some(name) = call.arguments.first().and_then(name_of) else {
        return false;
    };
    context.builder.add_schema(name);
    true
}

/// A view is skipped and its name kept, so an index on a materialized one is skipped too.
fn read_create_view(context: &mut RailsContext, call: &RubyCall) -> bool {
    let Some(name) = call.arguments.first().and_then(name_of) else {
        return false;
    };
    let view_name = table_name_of(name, context.dialect);
    context
        .builder
        .skip_view(&view_name, call.line, call_text(call));
    true
}

/// The text with each run of blanks as one space, and none around it.
fn on_one_line(text: &str) -> String {
    text.split([' ', '\t', '\r'])
        .filter(|word| !word.is_empty())
        .collect::<Vec<&str>>()
        .join(" ")
}

/// A call as the import log shows it: its name and its first argument, such as `t.index ["a"]`. A
/// text of several lines, such as a heredoc of SQL, is left out.
fn call_text(call: &RubyCall) -> String {
    let called = match &call.receiver {
        Some(receiver) => format!("{receiver}.{}", call.name),
        None => call.name.clone(),
    };
    let Some(first) = call.arguments.first() else {
        return called;
    };
    let text = match (first, names_of(first)) {
        (_, None) => return called,
        (_, Some(names)) if names.iter().any(|name| name.contains('\n')) => return called,
        (RubyValue::List { .. }, Some(names)) => {
            let listed: Vec<String> = names
                .iter()
                .map(|name| format!("\"{}\"", on_one_line(name)))
                .collect();
            format!("[{}]", listed.join(", "))
        }
        (RubyValue::Symbol { value }, _) => format!(":{}", on_one_line(value)),
        (_, Some(names)) => format!("\"{}\"", on_one_line(&names[0])),
    };
    match text.char_indices().nth(LONGEST_SHOWN_ARGUMENT) {
        Some((end, _)) => format!("{called} {}...", &text[..end]),
        None => format!("{called} {text}"),
    }
}

/// The calls inside `ActiveRecord::Schema[8.1].define`, which is around everything else, or the
/// call itself when it is another one.
fn calls_of_schema(call: RubyCall) -> Vec<RubyCall> {
    let is_schema =
        call.name == "define" && call.receiver.as_deref() == Some("ActiveRecord::Schema");
    match call.block {
        Some(block) if is_schema => block.calls,
        block => vec![RubyCall { block, ..call }],
    }
}

/// The calls inside the schema, the enums first, as a column can stand before its enum; fails with
/// `parse_error` where the Ruby cannot be followed.
pub fn read_schema_calls(text: &str) -> Result<Vec<RubyCall>, CoreFailure> {
    let written = read_ruby_calls(text)?;
    let mut calls: Vec<RubyCall> = written.into_iter().flat_map(calls_of_schema).collect();
    calls.sort_by_key(|call| call.name != "create_enum");
    Ok(calls)
}

/// Reads the calls one after another into the dialect's types.
#[derive(Debug)]
pub struct RailsSchemaReading {
    context: RailsContext,
}

impl RailsSchemaReading {
    /// SQL Server, which IM-10 leaves out, gets PostgreSQL's types.
    pub fn new(diagram_dialect: Dialect) -> Self {
        let dialect = match diagram_dialect {
            Dialect::Sqlserver => Dialect::Postgresql,
            dialect => dialect,
        };
        let flavor = flavor_of_dialect(dialect).unwrap_or(SqlFlavor::PostgreSql);
        Self {
            context: RailsContext {
                builder: SqlSchemaBuilder::new(flavor),
                dialect,
                flavor,
            },
        }
    }

    /// Reads one call; one nobody reads is skipped and listed.
    pub fn read(&mut self, call: &RubyCall) {
        let reader = match call.receiver {
            None => find_reader(&SCHEMA_READERS, &call.name),
            Some(_) => None,
        };
        if !reader.is_some_and(|reader| reader(&mut self.context, call)) {
            self.context.builder.skip(call.line, call_text(call));
        }
    }

    /// What the calls came to.
    pub fn finish(self) -> ParsedImport {
        let built = self.context.builder.build();
        ParsedImport {
            format: "rails".to_string(),
            dialect: self.context.dialect,
            schema: built.schema,
            layout: built.layout,
            warnings: built.warnings,
            skipped: built.skipped,
            outside_foreign_keys: built.outside_foreign_keys,
        }
    }
}

/// The whole `schema.rb` in the dialect's types; fails with `parse_error` where the Ruby cannot be
/// followed.
pub fn read_rails_schema(
    text: &str,
    diagram_dialect: Dialect,
) -> Result<ParsedImport, CoreFailure> {
    let mut reading = RailsSchemaReading::new(diagram_dialect);
    for call in &read_schema_calls(text)? {
        reading.read(call);
    }
    Ok(reading.finish())
}
